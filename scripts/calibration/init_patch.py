#!/usr/bin/env python3
"""Neutral / INIT Stimulus Patch Generator for Behringer DeepMind 12 & ABDEep.

Generates a mathematically pure, unmodulated patch:
- DCO 1: Pure 8' Sawtooth, 0 PWM, 0 Pitch Mod
- DCO 2: Muted (Level = 0)
- Noise: Muted (Level = 0)
- VCF: 4-Pole 24 dB/oct, 0 Resonance, 0 Env Depth, 0 Key Tracking, 0 LFO Mod, 0 Bass Boost, HPF open
- VCA: Attack 0, Decay 0, Sustain 100% (255), Clean release 20
- Envelopes 2 & 3: Neutral (0 Depth)
- Mod Matrix: All 8 slots cleared (depth = 128 / 0.0 bipolar)
- Control Sequencer: Disabled
- Arpeggiator: Disabled
- FX: All 4 slots bypassed, FX Mode = Bypass
"""

from __future__ import annotations

UNPACKED_PATCH_SIZE = 242


def create_init_patch(cutoff: int = 255, name: str = "INIT SAW TEST") -> bytearray:
    """Creates a 242-byte unpacked INIT Sawtooth patch."""
    patch = bytearray(UNPACKED_PATCH_SIZE)

    # 1. LFO 1 & 2 defaults
    patch[0] = 128  # lfo1_rate
    patch[1] = 0    # lfo1_delay
    patch[2] = 0    # lfo1_shape (Sine/Tri)
    patch[7] = 128  # lfo2_rate
    patch[8] = 0    # lfo2_delay
    patch[9] = 0    # lfo2_shape

    # 2. DCO 1 & 2
    patch[14] = 1   # osc1_range (8')
    patch[15] = 1   # osc2_range (8')
    patch[18] = 0   # osc1_square_enable (OFF)
    patch[19] = 1   # osc1_saw_enable (ON)
    patch[20] = 0   # osc_sync_enable (OFF)
    patch[21] = 0   # osc1_pitch_mod
    patch[23] = 0   # osc1_lfo_aftertouch
    patch[24] = 0   # osc1_lfo_modwheel
    patch[25] = 0   # osc1_pwm_amount
    patch[26] = 0   # osc2_level (MUTED)
    patch[27] = 128 # osc2_pitch (Center 0)
    patch[28] = 0   # osc2_tone_mod
    patch[29] = 0   # osc2_pitch_mod
    patch[30] = 0   # osc2_aftertouch_pitch
    patch[31] = 0   # osc2_modwheel_pitch

    # 3. Noise & Pitch Bend
    patch[33] = 0   # noise_level (MUTED)
    patch[34] = 0   # global_portamento (OFF)
    patch[35] = 0   # porta_mode
    patch[36] = 2   # pitch_bend_up (2 semitones)
    patch[37] = 2   # pitch_bend_down (2 semitones)

    # 4. VCF (Roland IR3109 Filter)
    patch[39] = max(0, min(255, cutoff)) # vcf_cutoff
    patch[40] = 0   # hpf_cutoff (20 Hz / flat open)
    patch[41] = 0   # vcf_resonance (0)
    patch[42] = 0   # vcf_env_depth (0.0 = 0% depth, unipolar on DeepMind 12)
    patch[43] = 0   # vcf_env_vel (0)
    patch[44] = 0   # vcf_pitch_bend (0)
    patch[45] = 0   # vcf_lfo_depth (0)
    patch[46] = 0   # vcf_lfo_select
    patch[47] = 0   # vcf_aftertouch_lfo (0)
    patch[48] = 0   # vcf_modwheel_lfo (0)
    patch[49] = 0   # vcf_key_tracking (0 - NO key tracking bias!)
    patch[50] = 1   # vcf_env_polarity (1 = Normal)
    patch[51] = 0   # vcf_pole_mode (0 = 4-Pole 24 dB/oct)
    patch[52] = 0   # hpf_boost_enable (0 = Bass Boost OFF)

    # 5. Envelopes
    # Env 1 (VCA Amp)
    patch[53] = 0   # env1_attack (instant)
    patch[54] = 0   # env1_decay (0)
    patch[55] = 255 # env1_sustain (100% full hold)
    patch[56] = 20  # env1_release (~20ms clean release)
    patch[57] = 0   # env1_trigger_mode (Key)
    patch[58] = 0   # env1_attack_curve
    patch[59] = 0   # env1_decay_curve
    patch[60] = 128 # env1_sustain_curve (flat)
    patch[61] = 0   # env1_release_curve

    # Env 2 (VCF Filter)
    patch[62] = 0   # env2_attack
    patch[63] = 0   # env2_decay
    patch[64] = 0   # env2_sustain
    patch[65] = 20  # env2_release
    patch[66] = 0   # env2_trigger_mode
    patch[67] = 0
    patch[68] = 0
    patch[69] = 128
    patch[70] = 0

    # Env 3 (Mod Env)
    patch[71] = 0
    patch[72] = 0
    patch[73] = 0
    patch[74] = 20
    patch[75] = 0
    patch[76] = 0
    patch[77] = 0
    patch[78] = 128
    patch[79] = 0

    # 6. VCA & Voice Engine
    patch[80] = 255 # vca_level (100%)
    patch[81] = 255 # vca_env_depth (100%)
    patch[82] = 0   # vca_vel_sens (0)
    patch[83] = 128 # vca_pan_spread (center)
    patch[84] = 0   # note_priority (lowest)
    patch[85] = 0   # voice_mode (Poly)
    patch[86] = 0   # trigger_mode
    patch[87] = 0   # unison_detune (0)
    patch[88] = 0   # voice_drift (0)
    patch[89] = 0   # param_drift (0)
    patch[90] = 0   # drift_rate (0)
    patch[91] = 128 # porta_osc_bal (center)
    patch[92] = 0   # osc_key_reset (0)

    # 7. Mod Matrix (All 8 slots disabled)
    for slot in range(8):
        base = 93 + slot * 3
        patch[base] = 0      # src = None
        patch[base + 1] = 0  # dest = None
        patch[base + 2] = 128 # depth = 128 (bipolar 0.0)

    # 8. Control Sequencer & Arpeggiator (Disabled)
    patch[117] = 0  # seq_enable (OFF)
    patch[155] = 0  # arp_enable (OFF)

    # 9. FX Processors (All 4 bypassed)
    patch[165] = 0  # fx_routing
    patch[166] = 0  # fx1_type (Bypass)
    patch[179] = 0  # fx2_type (Bypass)
    patch[192] = 0  # fx3_type (Bypass)
    patch[205] = 0  # fx4_type (Bypass)
    patch[218] = 0  # fx1_gain
    patch[219] = 0  # fx2_gain
    patch[220] = 0  # fx3_gain
    patch[221] = 0  # fx4_gain
    patch[222] = 2  # fx_mode (2 = Bypass, hardware analog bypass around FX DSP)

    # 10. Patch Name (bytes 223..238 = 16 ASCII chars)
    name_bytes = name.encode("ascii", errors="replace")[:16].ljust(16, b" ")
    patch[223:239] = name_bytes

    # 11. Voice structure & category metadata (bytes 239..241)
    # Hardware DeepMind 12 firmware mutes DCO voice generators if byte 240 is 0.
    patch[239] = 0
    patch[240] = 5    # Voice Structure / Category (5 = nominal analog polyphonic synth voice)
    patch[241] = 128  # Tail default

    return patch


def create_stripped_patch(base_patch: bytes | bytearray, cutoff: int = 128) -> bytearray:
    """Strips effects, filter modulations, matrix routings and second oscillator from base patch.

    Isolates pure DCO1 Sawtooth + IR3109 Filter with zero modulation or FX interference.
    """
    stripped = bytearray(base_patch)
    stripped[222] = 2   # FX Bypass (NRPN 222: 0=Insert, 1=Send, 2=Bypass)
    stripped[49] = 0    # Key Tracking = 0
    stripped[42] = 0    # VCF Env Depth = 0 (unipolar 0.0, no envelope modulation)
    stripped[45] = 0    # VCF LFO Depth = 0
    stripped[47] = 0    # VCF AT Depth = 0
    stripped[48] = 0    # VCF MW Depth = 0
    stripped[41] = 0    # VCF Resonance = 0
    stripped[40] = 0    # HPF = 0 (flat 20 Hz bypass)
    stripped[52] = 0    # HPF Bass Boost = 0 (OFF)
    stripped[26] = 0    # OSC2 Level = 0 (muted)
    stripped[28] = 0    # OSC2 Tone Mod = 0
    stripped[33] = 0    # Noise Level = 0 (muted unless explicitly enabled by test)
    stripped[18] = 0    # OSC1 Pulse = 0 (OFF unless explicitly enabled)
    stripped[19] = 1    # OSC1 Saw = 1 (ON default)
    stripped[25] = 0    # OSC1 PWM = 0
    stripped[53] = 0    # VCA Attack = 0 (instant)
    stripped[54] = 0    # VCA Decay = 0
    stripped[55] = 255  # VCA Sustain = 255
    stripped[57] = 0    # Env1 Trigger Mode = 0 (Key)
    stripped[66] = 0    # Env2 Trigger Mode = 0 (Key)
    stripped[83] = 0    # VCA Pan Spread = 0 (centered)
    stripped[85] = 0    # Voice Mode = 0 (Poly 12, prevents inherited Unison hard-panning)
    stripped[87] = 0    # Unison Detune = 0
    stripped[117] = 0   # Control Seq = 0 (disabled)
    stripped[155] = 0   # Arp Enable = 0 (disabled)

    # Clear mod matrix (all 8 slots)
    for s in range(8):
        base = 93 + s * 3
        stripped[base] = 0
        stripped[base + 1] = 0
        stripped[base + 2] = 128

    stripped[39] = max(0, min(255, cutoff))
    return stripped


if __name__ == "__main__":
    import os
    patch = create_init_patch(cutoff=255)
    out_dir = os.path.join(os.path.dirname(__file__), "..", "..", "scratch", "live")
    os.makedirs(out_dir, exist_ok=True)
    bin_path = os.path.join(out_dir, "init_saw_patch.bin")
    with open(bin_path, "wb") as f:
        f.write(patch)
    print(f"[OK] Wrote {len(patch)} bytes INIT patch to {bin_path}")
