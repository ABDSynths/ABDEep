#!/usr/bin/env python3
"""Hardware Acquisition Freeze Campaign for DeepMind 12.

Records empirical ground truth across critical acoustic dimensions before hardware disconnect:
1. HPF exact cutoff verification (frequency response against noise/saw at 0, 40, 80, 120, 160, 200, 255).
2. VCF Floor measurement via resonance peak in self-oscillation (cutoff 0, 10, 20, 30, 40) in 2-pole and 4-pole modes.
3. Mod Matrix Destinations 21..35 empirical probe with ModWheel (Env Rates, Curves, Stages).
4. Diverse Presets (basses, leads, pads, plucks) with sustained notes, velocity steps (30, 70, 120) and Aftertouch sweeps.
5. Init Saw Variations (clean, detuned, PWM, drift, sub).
"""

from __future__ import annotations
import os
import sys
import time
import json

# Ensure project root is in sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

import soundfile as sf
import numpy as np

import scripts.calibration.deepmind_device as dm
from scripts.calibration.init_patch import create_init_patch
from scripts.calibration.factory_presets_ab_suite import strip_fx_from_patch

SESSION_DIR = "scratch/live/hardware_freeze_session"
AUDIO_DIR = os.path.join(SESSION_DIR, "audio")
METADATA_DIR = os.path.join(SESSION_DIR, "metadata")
PATCHES_DIR = os.path.join(SESSION_DIR, "patches")

for d in [SESSION_DIR, AUDIO_DIR, METADATA_DIR, PATCHES_DIR]:
    os.makedirs(d, exist_ok=True)

manifest = {
    "session_date": "2026-11-11",
    "device": "Behringer DeepMind 12D",
    "interface": "Presonus AudioBox USB (44100 Hz)",
    "takes": []
}

def record_take(dev: dm.DeepMindDevice, take_id: str, patch_bytes: bytearray,
                note: int = 60, velocity: int = 100, hold_sec: float = 3.0, tail_sec: float = 0.5,
                controller_sweep: str | None = None, category: str = "general",
                description: str = ""):
    print(f"\n[RECORDING] {take_id}: {description} (note={note}, vel={velocity}, hold={hold_sec}s)...")
    
    # Save raw patch (242 bytes) and sysex
    patch_bin_path = os.path.join(PATCHES_DIR, f"{take_id}.bin")
    patch_syx_path = os.path.join(PATCHES_DIR, f"{take_id}.syx")
    with open(patch_bin_path, "wb") as f:
        f.write(patch_bytes)
    with open(patch_syx_path, "wb") as f:
        f.write(dm.pack_deepmind_sysex(patch_bytes))

    # Send edit buffer
    dev.send_edit_buffer(patch_bytes)
    time.sleep(0.08)

    dev.reset_controllers()

    # Pre-allocate audio capture
    sample_rate = 44100
    pre_roll_sec = 0.05
    total_sec = pre_roll_sec + hold_sec + tail_sec
    total_samples = int(total_sec * sample_rate)

    if dev.audio_device_index is None:
        dev._find_audio_device(dev.audio_device_match)

    rec_data = dm.sd.rec(
        frames=total_samples,
        samplerate=sample_rate,
        channels=2,
        device=dev.audio_device_index,
        dtype="float32",
    )

    time.sleep(pre_roll_sec)
    dev.send_note_on(note=note, velocity=velocity)

    if controller_sweep == "aftertouch":
        # Ramp aftertouch 0 -> 127 over hold_sec
        steps = 20
        step_dt = hold_sec / steps
        for s in range(steps):
            at_val = int((s / (steps - 1)) * 127)
            dev.send_aftertouch(at_val)
            time.sleep(step_dt)
    elif controller_sweep == "modwheel":
        # Ramp modwheel 0 -> 127 over hold_sec
        steps = 20
        step_dt = hold_sec / steps
        for s in range(steps):
            mw_val = int((s / (steps - 1)) * 127)
            dev.send_cc(1, mw_val)
            time.sleep(step_dt)
    else:
        time.sleep(hold_sec)

    dev.send_note_off(note=note)
    dev.reset_controllers()
    time.sleep(tail_sec)
    dm.sd.wait()

    wav_path = os.path.join(AUDIO_DIR, f"{take_id}.wav")
    sf.write(wav_path, rec_data, sample_rate, subtype="PCM_24")

    # Compute quick spectral peak & RMS
    mono = rec_data[:, 0]
    peak_db = 20.0 * np.log10(max(float(np.max(np.abs(mono))), 1e-9))
    rms_db = 20.0 * np.log10(max(float(np.sqrt(np.mean(mono**2))), 1e-9))

    take_meta = {
        "take_id": take_id,
        "wav_file": os.path.relpath(wav_path, SESSION_DIR),
        "patch_bin": os.path.relpath(patch_bin_path, SESSION_DIR),
        "patch_syx": os.path.relpath(patch_syx_path, SESSION_DIR),
        "category": category,
        "description": description,
        "note": note,
        "velocity": velocity,
        "hold_sec": hold_sec,
        "tail_sec": tail_sec,
        "controller_sweep": controller_sweep,
        "peak_dbfs": round(peak_db, 2),
        "rms_dbfs": round(rms_db, 2)
    }
    manifest["takes"].append(take_meta)
    print(f"  -> Saved {wav_path} (Peak: {peak_db:.1f} dBFS, RMS: {rms_db:.1f} dBFS)")


def main():
    dev = dm.DeepMindDevice()
    if not dev.is_connected():
        print("[FATAL] DeepMind 12 hardware not connected!")
        sys.exit(1)

    print("=====================================================================")
    print("  DEEPMIND 12 HARDWARE GROUND-TRUTH FREEZE RECORDING CAMPAIGN")
    print("=====================================================================")

    # -------------------------------------------------------------------------
    # SUITE 1: HPF Exact Cutoff Curve (Noise & Saw carrier at HPF=0, 40, 80, 120, 160, 200, 255)
    # -------------------------------------------------------------------------
    print("\n--- SUITE 1: HPF Real Cutoff Verification ---")
    hpf_values = [0, 40, 80, 120, 160, 200, 255]
    for h in hpf_values:
        p = create_init_patch(cutoff=255, name=f"HPF_{h:03d}")
        p = strip_fx_from_patch(p)
        # Enable Noise to measure transfer function flatly
        p[33] = 180  # Noise level
        p[40] = h    # byte 40: HPF Cutoff
        p[52] = 0    # HPF Boost off
        record_take(dev, f"hpf_noise_hpf_{h:03d}", p, note=60, velocity=100, hold_sec=2.5, tail_sec=0.3,
                    category="hpf_verification", description=f"White Noise through HPF cutoff raw={h}")

    # Also test HPF with Sawtooth to evaluate fundamental attenuation at C2 (note 36 = 65.4 Hz)
    for h in [0, 80, 160, 255]:
        p = create_init_patch(cutoff=255, name=f"HPF_Saw_{h:03d}")
        p = strip_fx_from_patch(p)
        p[40] = h
        p[52] = 0
        record_take(dev, f"hpf_saw_c2_hpf_{h:03d}", p, note=36, velocity=100, hold_sec=2.5, tail_sec=0.3,
                    category="hpf_verification", description=f"Saw C2 (65.4 Hz) through HPF raw={h}")

    # -------------------------------------------------------------------------
    # SUITE 2: VCF Floor via Resonance Peak in Self-Oscillation (2-Pole & 4-Pole)
    # -------------------------------------------------------------------------
    print("\n--- SUITE 2: VCF Floor via Self-Oscillation Resonance Peak ---")
    # OSC1 off, OSC2 off, Noise off -> pure self-oscillation
    for pole_mode, pole_name in [(0, "4pole"), (1, "2pole")]:
        for c in [0, 10, 20, 30, 40, 60]:
            p = create_init_patch(cutoff=c, name=f"ResFloor_{c:03d}")
            p = strip_fx_from_patch(p)
            p[18] = 0  # OSC1 saw off
            p[19] = 0  # OSC1 sq off
            p[26] = 0  # OSC2 off
            p[33] = 0  # Noise off
            p[39] = c  # VCF Cutoff floor
            p[41] = 235  # Resonance high (self-oscillating)
            p[51] = pole_mode  # 0=4-Pole (24dB), 1=2-Pole (12dB)
            p[42] = 0  # Key tracking 0
            # Flat VCA sustain
            p[53] = 10; p[54] = 0; p[55] = 255; p[56] = 20
            record_take(dev, f"vcf_floor_{pole_name}_cut_{c:03d}", p, note=60, velocity=100, hold_sec=2.5, tail_sec=0.3,
                        category="vcf_floor", description=f"Pure self-oscillation resonance peak ({pole_name}, cutoff raw={c})")

    # -------------------------------------------------------------------------
    # SUITE 3: Mod Matrix Dest 21..35 with ModWheel (Envelopes rates/curves)
    # -------------------------------------------------------------------------
    print("\n--- SUITE 3: Mod Matrix Destinations 21..35 Empirical HW Probe ---")
    dest_probes = [
        (21, "All_Env_Rates"),
        (22, "All_Attack"),
        (23, "All_Decay"),
        (24, "All_Sustain"),
        (25, "All_Release"),
        (26, "Env1_Rates"),
        (27, "Env2_Rates"),
        (28, "Env3_Rates"),
        (29, "Env1_Curves"),
        (32, "Env1_Attack"),
        (33, "Env1_Decay"),
        (34, "Env1_Sustain"),
        (35, "Env1_Release"),
    ]
    for dest_idx, dest_label in dest_probes:
        p = create_init_patch(cutoff=160, name=f"Dest_{dest_idx}_{dest_label}")
        p = strip_fx_from_patch(p)
        # Env1: Attack 20, Decay 80, Sus 100, Rel 40
        p[53] = 20; p[54] = 80; p[55] = 100; p[56] = 40
        # Slot 1: Src 2 (ModWheel), Dest dest_idx, Depth 255 (+1.0)
        p[93] = 2
        p[94] = dest_idx
        p[95] = 255
        record_take(dev, f"mod_dest_{dest_idx:03d}_{dest_label}", p, note=60, velocity=100, hold_sec=3.0, tail_sec=0.8,
                    controller_sweep="modwheel", category="mod_dest_sweep",
                    description=f"ModMatrix slot 1: ModWheel (0->127) to dest {dest_idx} ({dest_label}) with depth +1.0")

    # -------------------------------------------------------------------------
    # SUITE 4: Presets of Diverse Nature with Velocity & Aftertouch sweeps
    # -------------------------------------------------------------------------
    print("\n--- SUITE 4: Realistic Diverse Patches with Note Dynamics ---")
    # 1. Warm Analog Pad (slow attack, dual osc, chorus feel, filter modulation)
    p_pad = create_init_patch(cutoff=110, name="Warm Pad Ref")
    p_pad = strip_fx_from_patch(p_pad, zero_drift=False)
    p_pad[18] = 0; p_pad[19] = 1; p_pad[21] = 45 # OSC1 PWM
    p_pad[26] = 180; p_pad[27] = 128; p_pad[28] = 7 # OSC2 on, detuned
    p_pad[41] = 60 # mild resonance
    p_pad[43] = 160; p_pad[44] = 1 # VCF Env positive
    p_pad[53] = 70; p_pad[54] = 100; p_pad[55] = 200; p_pad[56] = 80 # VCA slow
    p_pad[62] = 80; p_pad[63] = 110; p_pad[64] = 140; p_pad[65] = 90 # VCF Env
    p_pad[86] = 40 # voice drift
    # Record at low vel, high vel, and with aftertouch sweep
    record_take(dev, "patch_warm_pad_vel_040", p_pad, note=60, velocity=40, hold_sec=4.0, tail_sec=1.5,
                category="musical_patches", description="Warm Pad at Velocity 40")
    record_take(dev, "patch_warm_pad_vel_120", p_pad, note=60, velocity=120, hold_sec=4.0, tail_sec=1.5,
                category="musical_patches", description="Warm Pad at Velocity 120")
    record_take(dev, "patch_warm_pad_aftertouch", p_pad, note=60, velocity=90, hold_sec=4.5, tail_sec=1.5,
                controller_sweep="aftertouch", category="musical_patches", description="Warm Pad with Aftertouch Sweep (0->127)")

    # 2. Punchy Bass (fast attack, resonant filter, velocity to VCF env)
    p_bass = create_init_patch(cutoff=50, name="Punch Bass Ref")
    p_bass = strip_fx_from_patch(p_bass)
    p_bass[14] = 0 # 16' pitch
    p_bass[18] = 1 # Saw
    p_bass[26] = 150; p_bass[27] = 128 # OSC2 sub
    p_bass[41] = 130 # Resonant
    p_bass[43] = 210 # Deep Env
    p_bass[44] = 1   # Normal polarity
    p_bass[47] = 180 # Env Velocity Sensitivity HIGH!
    p_bass[53] = 5; p_bass[54] = 75; p_bass[55] = 30; p_bass[56] = 20 # Fast VCA
    p_bass[62] = 2; p_bass[63] = 60; p_bass[64] = 0;  p_bass[65] = 15 # Percussive VCF
    record_take(dev, "patch_punch_bass_vel_035", p_bass, note=36, velocity=35, hold_sec=1.8, tail_sec=0.5,
                category="musical_patches", description="Punch Bass at Velocity 35 (low env opening)")
    record_take(dev, "patch_punch_bass_vel_080", p_bass, note=36, velocity=80, hold_sec=1.8, tail_sec=0.5,
                category="musical_patches", description="Punch Bass at Velocity 80 (medium env opening)")
    record_take(dev, "patch_punch_bass_vel_127", p_bass, note=36, velocity=127, hold_sec=1.8, tail_sec=0.5,
                category="musical_patches", description="Punch Bass at Velocity 127 (maximum punch & brightness)")

    # 3. Bright Pluck (OSC1 + OSC2 Sync / ToneMod, short snappy release)
    p_pluck = create_init_patch(cutoff=90, name="Bright Pluck")
    p_pluck = strip_fx_from_patch(p_pluck)
    p_pluck[18] = 1 # Saw
    p_pluck[26] = 200; p_pluck[27] = 135 # OSC2 detuned + ToneMod
    p_pluck[29] = 1 # Sync on
    p_pluck[30] = 100 # Tone Mod depth
    p_pluck[41] = 40
    p_pluck[43] = 175
    p_pluck[53] = 0; p_pluck[54] = 85; p_pluck[55] = 20; p_pluck[56] = 40
    p_pluck[62] = 0; p_pluck[63] = 70; p_pluck[64] = 0; p_pluck[65] = 35
    record_take(dev, "patch_bright_pluck_vel_050", p_pluck, note=72, velocity=50, hold_sec=1.5, tail_sec=0.8,
                category="musical_patches", description="Bright Pluck at Velocity 50 (High C6)")
    record_take(dev, "patch_bright_pluck_vel_115", p_pluck, note=72, velocity=115, hold_sec=1.5, tail_sec=0.8,
                category="musical_patches", description="Bright Pluck at Velocity 115 (High C6)")

    # -------------------------------------------------------------------------
    # SUITE 5: Init Saw & PWM Variations
    # -------------------------------------------------------------------------
    print("\n--- SUITE 5: Init Saw & PWM Variations ---")
    # Clean Saw
    p_saw = create_init_patch(cutoff=255, name="Clean Saw")
    p_saw = strip_fx_from_patch(p_saw)
    p_saw[18] = 1 # Saw
    p_saw[53] = 10; p_saw[54] = 0; p_saw[55] = 255; p_saw[56] = 20
    record_take(dev, "init_saw_clean_c3", p_saw, note=48, velocity=100, hold_sec=2.5, tail_sec=0.3,
                category="init_variations", description="Clean Single Saw C3")
    record_take(dev, "init_saw_clean_c4", p_saw, note=60, velocity=100, hold_sec=2.5, tail_sec=0.3,
                category="init_variations", description="Clean Single Saw C4")

    # Square with PWM
    p_pwm = create_init_patch(cutoff=255, name="Square PWM")
    p_pwm = strip_fx_from_patch(p_pwm)
    p_pwm[18] = 0; p_pwm[19] = 1; p_pwm[20] = 50 # 20% Pulse width
    p_pwm[53] = 10; p_pwm[54] = 0; p_pwm[55] = 255; p_pwm[56] = 20
    record_take(dev, "init_pulse_20pct_c4", p_pwm, note=60, velocity=100, hold_sec=2.5, tail_sec=0.3,
                category="init_variations", description="Pulse Wave 20% width at C4")

    # Dual Saw with Detune (+15 cents)
    p_dual = create_init_patch(cutoff=255, name="Dual Saw Detuned")
    p_dual = strip_fx_from_patch(p_dual)
    p_dual[18] = 1; p_dual[26] = 255; p_dual[27] = 128; p_dual[28] = 12 # Detune OSC2
    p_dual[53] = 10; p_dual[54] = 0; p_dual[55] = 255; p_dual[56] = 20
    record_take(dev, "init_dual_saw_detuned_c4", p_dual, note=60, velocity=100, hold_sec=2.5, tail_sec=0.3,
                category="init_variations", description="Dual Saw with 12 steps OSC2 detune at C4")

    dev.close()

    # Save manifest
    manifest_path = os.path.join(SESSION_DIR, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    print("\n=====================================================================")
    print(f"  RECORDING CAMPAIGN COMPLETE! Total takes: {len(manifest['takes'])}")
    print(f"  Manifest written to: {manifest_path}")
    print("=====================================================================")

if __name__ == "__main__":
    main()
