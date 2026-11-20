#!/usr/bin/env python3
"""Barrido fino Fase 8 para T3 (vcf_env_vel) y T4 (vcf_env_polarity=0).

Mide en ~20s:
  - T4: cutoff=140, polarity=0 (Inverted), env_depth in [0, 64, 128, 192, 255]
  - T3: cutoff=60, env_depth=200, vcf_env_vel=255, vel in [15, 30, 48, 64, 96, 127]

Uso: python scripts/calibration/phase8_t4_vel_sweep.py
"""

from __future__ import annotations

import os
import sys
import time

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from scripts.calibration.deepmind_device import DeepMindDevice
from scripts.calibration.phase8_hw_audit import (
    base_clean_patch,
    centroid_hz,
    record_pair,
    rms_db,
)


def run() -> int:
    stamp = time.strftime("%Y%m%d_%H%M%S")
    session = os.path.join(REPO_ROOT, "scratch", "live", f"phase8_t3t4_{stamp}")
    dirs = tuple(os.path.join(session, d) for d in ("patches", "wav_hw", "wav_sw"))
    for d in dirs:
        os.makedirs(d, exist_ok=True)

    dev = DeepMindDevice()
    if not dev.is_connected():
        print("[ERROR] DeepMind 12 no conectado.")
        return 1
    dev._find_audio_device("AudioBox")
    orig = dev.fetch_edit_buffer()

    try:
        print("\n[T4 Sweep] vcf_env_polarity=0 (Inverted), cutoff=140, env_depth=[0,64,128,192,255]:")
        for depth in (0, 64, 128, 192, 255):
            p = base_clean_patch(140, f"T4_D{depth:03d}")
            p[42], p[50] = depth, 0
            p[62], p[63], p[64], p[65] = 0, 140, 0, 20
            hw, sw = record_pair(dev, dirs, f"T4_inv_d{depth:03d}", p, 48, 100, 1.4)
            rah, rlh = rms_db(hw, 0.05, 0.25), rms_db(hw, 1.05, 1.35)
            ras, rls = rms_db(sw, 0.05, 0.25), rms_db(sw, 1.05, 1.35)
            cah, cas = centroid_hz(hw, 0.05, 0.25), centroid_hz(sw, 0.05, 0.25)
            print(f"  depth={depth:3d}: HW atk={rah:6.2f}dB (late {rlh:6.2f}dB, {cah:5.0f}Hz) | "
                  f"SW atk={ras:6.2f}dB (late {rls:6.2f}dB, {cas:5.0f}Hz)")

        print("\n[T3 Sweep] vcf_env_vel=255, cutoff=60, env_depth=200, vel=[15,30,48,64,96,127]:")
        for vel in (15, 30, 48, 64, 96, 127):
            p = base_clean_patch(60, f"T3_V{vel:03d}")
            p[42], p[43] = 200, 255
            p[62], p[63], p[64], p[65] = 0, 120, 0, 20
            hw, sw = record_pair(dev, dirs, f"T3_vel_{vel:03d}", p, 48, vel, 1.1)
            rah = rms_db(hw, 0.05, 0.25)
            ras = rms_db(sw, 0.05, 0.25)
            cah, cas = centroid_hz(hw, 0.05, 0.25), centroid_hz(sw, 0.05, 0.25)
            print(f"  vel={vel:3d}: HW {rah:6.2f}dB ({cah:5.0f}Hz) | SW {ras:6.2f}dB ({cas:5.0f}Hz)")
    finally:
        if orig is not None:
            dev.send_edit_buffer(orig)
        dev.close()

    print(f"\n[OK] Tomas guardadas en: {session}")
    return 0


if __name__ == "__main__":
    sys.exit(run())
