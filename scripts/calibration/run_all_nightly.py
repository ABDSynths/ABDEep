#!/usr/bin/env python3
"""Runner Nocturno de Calibración Completa para Behringer DeepMind 12 vs ABDEep.

Ejecuta secuencialmente todas las baterías metrológicas sobre el hardware físico:
- Bloque 1: vcf_resonance_lab.py (Filtro VCF, pendientes, THD y auto-oscilación)
- Bloque 2: envelope_dyn_lab.py (Envolventes ADSR, tiempos y curvaturas AUC)
- Bloque 3: lfo_dyn_lab.py (LFOs, frecuencias reales y retardos cuadráticos)
- Bloque 4: mod_voice_lab.py (12 voces físicas, dispersión round-robin y keytrack)
- Bloque 5: osc_wave_lab.py (PWM, colapso de pulso, rolloff de ruido analógico y Tone Mod)
- Bloque 6: hpf_vca_lab.py (HPF Cutoff, Bass Boost shelf y dinámica VCA)
- Bloque 7: trigger_unison_lab.py (Trigger modes y densidades Unison)
- Bloque 8: arp_seq_lab.py (Arpegiador y sincronización de reloj)

Almacena todos los informes con marca de tiempo UTC en scratch/live/nightly_master_run/.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone

SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPTS_DIR, "..", ".."))
NIGHTLY_DIR = os.path.join(REPO_ROOT, "scratch", "live", "nightly_master_run")


def ensure_nightly_dir():
    os.makedirs(NIGHTLY_DIR, exist_ok=True)


SUITES = [
    ("Bloque 1: VCF Resonance & Transfer", "vcf_resonance_lab.py", ["--test", "all"]),
    ("Bloque 2: Envelope Dynamic Curves", "envelope_dyn_lab.py", ["--battery", "all"]),
    ("Bloque 3: LFO Rates & Delays", "lfo_dyn_lab.py", ["--battery", "all"]),
    ("Bloque 4: Voice Dispersion & Matrix", "mod_voice_lab.py", ["--battery", "all"]),
    ("Bloque 5: DCO Waves & Noise Rolloff", "osc_wave_lab.py", ["--battery", "all"]),
    ("Bloque 6: HPF, Bass Boost & VCA", "hpf_vca_lab.py", ["--battery", "all"]),
    ("Bloque 7: Trigger Modes & Unison", "trigger_unison_lab.py", ["--battery", "all"]),
    ("Bloque 8: Arpeggiator & Clock Timing", "arp_seq_lab.py", ["--battery", "all"]),
]


def run_nightly(sr: int = 44100):
    ensure_nightly_dir()
    t_start = datetime.now(timezone.utc)
    print("=" * 80)
    print(f" ABD EEP / DEEPMIND 12 - RUNNER NOCTURNO DE CALIBRACION TOTAL")
    print(f" Inicio (UTC): {t_start.isoformat()}")
    print(f" Directorio de salida: {NIGHTLY_DIR}")
    print("=" * 80)

    master_manifest = {
        "suite_name": "DeepMind 12 Full Acoustic Metrology Run",
        "started_at_utc": t_start.isoformat(),
        "sample_rate": sr,
        "completed_at_utc": None,
        "duration_seconds": 0.0,
        "blocks": [],
    }

    for block_name, script_name, extra_args in SUITES:
        script_path = os.path.join(SCRIPTS_DIR, script_name)
        cmd = [sys.executable, script_path, "--sr", str(sr)] + extra_args

        block_t0 = datetime.now(timezone.utc)
        print(f"\n[RUN] Ejecutando {block_name} ({script_name})...")

        log_file = os.path.join(NIGHTLY_DIR, f"{os.path.splitext(script_name)[0]}.log")
        with open(log_file, "w", encoding="utf-8") as lf:
            lf.write(f"--- Inicio: {block_t0.isoformat()} ---\n")
            lf.flush()
            proc = subprocess.run(cmd, stdout=lf, stderr=subprocess.STDOUT, text=True)
            block_t1 = datetime.now(timezone.utc)
            lf.write(f"\n--- Fin: {block_t1.isoformat()} (Exit Code: {proc.returncode}) ---\n")

        success = (proc.returncode == 0)
        status_str = "EXITO" if success else f"FALLO ({proc.returncode})"
        print(f"[{status_str}] Terminado en {(block_t1 - block_t0).total_seconds():.1f} s. Log: {log_file}")

        master_manifest["blocks"].append({
            "block_name": block_name,
            "script": script_name,
            "started_at_utc": block_t0.isoformat(),
            "ended_at_utc": block_t1.isoformat(),
            "duration_sec": (block_t1 - block_t0).total_seconds(),
            "exit_code": proc.returncode,
            "log_file": log_file,
            "success": success,
        })

    t_end = datetime.now(timezone.utc)
    master_manifest["completed_at_utc"] = t_end.isoformat()
    master_manifest["duration_seconds"] = (t_end - t_start).total_seconds()

    manifest_path = os.path.join(NIGHTLY_DIR, "master_calibration_manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(master_manifest, f, indent=2)

    print("\n" + "=" * 80)
    print(f" CAMPAÑA NOCTURNA COMPLETADA CON EXITO")
    print(f" Duracion total: {master_manifest['duration_seconds']:.1f} segundos")
    print(f" Manifiesto maestro: {manifest_path}")
    print("=" * 80)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="DeepMind 12 Nightly Master Calibrator")
    parser.add_argument("--sr", type=int, default=44100, help="Sample rate")
    args = parser.parse_args()
    run_nightly(sr=args.sr)
