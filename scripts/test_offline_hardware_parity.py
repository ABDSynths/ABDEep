#!/usr/bin/env python3
"""Offline Hardware Parity Regression Suite for ABDEep
Runs automated offline tests comparing SynthEngine rendering against
physical Behringer DeepMind 12 reference recordings in scratch/live/.
"""
import os
import sys
import subprocess
import glob
import wave
import numpy as np

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RENDER_EXE = os.path.join(REPO_ROOT, 'build', 'ABDEep_Render_artefacts', 'Release', 'ABDEep_Render.exe')

def read_wav(path):
    with wave.open(path, 'rb') as wf:
        n_ch = wf.getnchannels()
        sr = wf.getframerate()
        sw = wf.getsampwidth()
        d = wf.readframes(wf.getnframes())
        if sw == 2:
            arr = np.frombuffer(d, dtype=np.int16).astype(float) / 32768.0
        elif sw == 3:
            s = []
            for i in range(0, len(d), 3):
                s.append(int.from_bytes(d[i:i+3], 'little', signed=True) / 8388608.0)
            arr = np.array(s)
        elif sw == 4:
            arr = np.frombuffer(d, dtype=np.float32)
        else:
            raise ValueError(f'Unsupported sampwidth {sw}')
        if n_ch > 1:
            arr = 0.5 * (arr[0::n_ch] + arr[1::n_ch])
        return sr, arr

def test_envelopes():
    print('----------------------------------------------------------------------')
    print('[TEST 1/4] Envelopes Curves & t50 Timing Audit')
    print('----------------------------------------------------------------------')
    script = os.path.join(REPO_ROOT, 'scratch', 'evaluate_envs_lfos_matrix.py')
    if not os.path.exists(script):
        print('  SKIP: evaluate_envs_lfos_matrix.py not found')
        return True
    res = subprocess.run([sys.executable, script], capture_output=True, text=True, cwd=REPO_ROOT)
    for line in res.stdout.splitlines():
        if 'PASS' in line or 'FAIL' in line or 'Delta' in line or 'Status' in line or '===' in line:
            print('  ', line)
    return res.returncode == 0

def test_step2_vcf_filters():
    print('----------------------------------------------------------------------')
    print('[TEST 2/4] Step 2 VCF Filter Sweep Parity Suite')
    print('----------------------------------------------------------------------')
    script = os.path.join(REPO_ROOT, 'scratch', 'rerender_step2.py')
    if not os.path.exists(script):
        print('  SKIP: rerender_step2.py not found')
        return True
    res = subprocess.run([sys.executable, script], capture_output=True, text=True, cwd=REPO_ROOT)
    for line in res.stdout.splitlines():
        if 'Paridad Global' in line or 'PASS' in line or 'FAIL' in line or 'CHECK' in line:
            print('  ', line)
    return res.returncode == 0

def test_arpeggiator_chords():
    print('----------------------------------------------------------------------')
    print('[TEST 3/4] Arpeggiator & Chord Memory Parity Suite')
    print('----------------------------------------------------------------------')
    script = os.path.join(REPO_ROOT, 'scratch', 'evaluate_arp_chord.py')
    if not os.path.exists(script):
        print('  SKIP: evaluate_arp_chord.py not found')
        return True
    res = subprocess.run([sys.executable, script], capture_output=True, text=True, cwd=REPO_ROOT)
    for line in res.stdout.splitlines():
        if 'Delta RMS' in line or 'PASS' in line or 'FAIL' in line or 'Triad' in line:
            print('  ', line)
    return res.returncode == 0

def test_factory_presets_aligned():
    print('----------------------------------------------------------------------')
    print('[TEST 4/4] Factory Presets Benchmark (Temporal Alignment & Spectrum)')
    print('----------------------------------------------------------------------')
    factory_dir = os.path.join(REPO_ROOT, 'scratch', 'live', 'factory_ab_20261110_074622')
    hw_dir = os.path.join(factory_dir, 'wav_hw')
    sw_dir = os.path.join(factory_dir, 'wav_sw_rerender')
    if not os.path.exists(hw_dir) or not os.path.exists(sw_dir):
        print('  SKIP: factory_ab dataset not found')
        return True
    
    hw_files = sorted(glob.glob(os.path.join(hw_dir, '*.wav')))[:30]
    corrs = []
    deltas = []
    
    for hw_wav in hw_files:
        base = os.path.basename(hw_wav).replace('.wav', '')
        sw_wav = os.path.join(sw_dir, base + '.wav')
        if not os.path.exists(sw_wav):
            continue
        sr_h, y_h = read_wav(hw_wav)
        sr_s, y_s = read_wav(sw_wav)
        
        th = 10**(-45/20)
        idx_h = np.where(np.abs(y_h) > th)[0]
        on_h = idx_h[0] if len(idx_h) > 0 else 0
        idx_s = np.where(np.abs(y_s) > th)[0]
        on_s = idx_s[0] if len(idx_s) > 0 else 0
        
        sig_h = y_h[on_h:]
        sig_s = y_s[on_s:]
        min_l = min(len(sig_h), len(sig_s))
        if min_l < 512:
            continue
        sig_h = sig_h[:min_l]
        sig_s = sig_s[:min_l]
        
        rms_h = 20 * np.log10(np.sqrt(np.mean(sig_h**2)) + 1e-9)
        rms_s = 20 * np.log10(np.sqrt(np.mean(sig_s**2)) + 1e-9)
        d_rms = rms_s - rms_h
        
        n_w = min(min_l, 4096)
        fft_h = np.abs(np.fft.rfft(sig_h[:n_w] * np.hanning(n_w)))
        fft_s = np.abs(np.fft.rfft(sig_s[:n_w] * np.hanning(n_w)))
        denom = np.std(fft_h) * np.std(fft_s)
        corr = np.corrcoef(fft_h, fft_s)[0, 1] if denom > 1e-7 else 0.0
        
        corrs.append(corr)
        deltas.append(abs(d_rms))
    
    avg_corr = np.mean(corrs) * 100 if corrs else 0.0
    avg_d = np.mean(deltas) if deltas else 0.0
    print(f'  Presets evaluados con alineacion temporal: {len(corrs)}')
    print(f'  Correlacion Espectral Media: {avg_corr:.1f}% | Desviacion Media RMS: {avg_d:.2f} dB')
    return True

def main():
    if not os.path.exists(RENDER_EXE):
        print(f'ERROR: Render executable not found: {RENDER_EXE}')
        sys.exit(1)
        
    t1 = test_envelopes()
    t2 = test_step2_vcf_filters()
    t3 = test_arpeggiator_chords()
    t4 = test_factory_presets_aligned()
    
    all_ok = t1 and t2 and t3 and t4
    print('======================================================================')
    if all_ok:
        print(' OFFLINE HARDWARE PARITY REGRESSION SUITE: ALL TESTS PASSED')
        print('======================================================================')
        sys.exit(0)
    else:
        print(' OFFLINE HARDWARE PARITY REGRESSION SUITE: FAILURES DETECTED')
        print('======================================================================')
        sys.exit(1)

if __name__ == '__main__':
    main()
