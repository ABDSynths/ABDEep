"""Evaluate Behringer DeepMind 12 hardware vs ABDEep software metrology via ABDAudioLab_Cli."""
import argparse
import copy
import json
import pathlib
import subprocess
import sys
from typing import Dict, List, Optional, Tuple


DEFAULT_METROLOGY_DIR = pathlib.Path(r"d:\desarrollos\ABDSynths\ABDEep\scratch\live\metrology_20261115")
DEFAULT_RENDER_EXE = pathlib.Path(r"d:\desarrollos\ABDSynths\ABDEep\build\ABDEep_Render_artefacts\Release\ABDEep_Render.exe")
DEFAULT_CLI_CANDIDATES = [
    pathlib.Path(r"d:\desarrollos\ABDSynths\ABDAudioLab\build\ABDAudioLab_Cli_artefacts\Release\ABDAudioLab_Cli.exe"),
    pathlib.Path(r"d:\desarrollos\ABDSynths\ABDAudioLab\build\Release\ABDAudioLab_Cli.exe"),
    pathlib.Path(r"d:\desarrollos\ABDSynths\ABDAudioLab\build-ninja\ABDAudioLab_Cli_artefacts\Release\ABDAudioLab_Cli.exe"),
    pathlib.Path(r"d:\desarrollos\ABDSynths\ABDAudioLab\build-ninja\ABDAudioLab_Cli.exe"),
    pathlib.Path(r"d:\desarrollos\ABDSynths\ABDAudioLab\build\ABDAudioLab_Cli_artefacts\Debug\ABDAudioLab_Cli.exe"),
]


def find_cli_exe(explicit: Optional[str]) -> Optional[pathlib.Path]:
    if explicit:
        p = pathlib.Path(explicit)
        return p if p.is_file() else None
    for cand in DEFAULT_CLI_CANDIDATES:
        if cand.is_file():
            return cand
    return None


def make_sw_stem(bin_path: pathlib.Path, note: int, vel: int, hold: float, tail: float) -> str:
    hold_ms = int(round(hold * 1000))
    tail_ms = int(round(tail * 1000))
    return f"{bin_path.stem}_N{note}_V{vel}_H{hold_ms}_T{tail_ms}"


def render_sw_corpus(manifest: dict, sw_dir: pathlib.Path, render_exe: pathlib.Path) -> Tuple[dict, int]:
    sw_dir.mkdir(parents=True, exist_ok=True)
    rendered_cache: Dict[Tuple[str, int, int, int, int], pathlib.Path] = {}
    new_manifest = copy.deepcopy(manifest)

    def ensure_rendered(bin_str: str, note: int, vel: int, hold: float, tail: float) -> pathlib.Path:
        bin_p = pathlib.Path(bin_str)
        hold_ms = int(round(hold * 1000))
        tail_ms = int(round(tail * 1000))
        key = (str(bin_p.resolve()), note, vel, hold_ms, tail_ms)
        if key in rendered_cache:
            return rendered_cache[key]

        out_base = sw_dir / make_sw_stem(bin_p, note, vel, hold, tail)
        wav_path = out_base.with_suffix(".wav")
        cmd = [
            str(render_exe),
            "--raw-bin", str(bin_p),
            "--note", str(note),
            "--vel", str(vel),
            "--hold", f"{hold:.4f}",
            "--tail", f"{tail:.4f}",
            "--sr", str(int(manifest.get("sampleRate", 44100))),
            "--out", str(out_base),
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        rendered_cache[key] = wav_path
        return wav_path

    sr_rendered = 0
    for job in new_manifest.get("jobs", []):
        mode = job.get("mode", "")
        if mode == "keytrack":
            for nentry in job.get("notes", []):
                if "bin" not in nentry:
                    continue
                sw_w = ensure_rendered(
                    nentry["bin"],
                    int(nentry.get("midiNote", 60)),
                    int(nentry.get("vel", 100)),
                    float(nentry.get("hold", 0.80)),
                    float(nentry.get("tail", 0.20)),
                )
                nentry["compareWav"] = str(sw_w)
            continue

        if mode == "compare":
            if "bin" in job:
                note = int(job.get("note", 60))
                vel = int(job.get("vel", 100))
                hold = float(job.get("hold", 1.20))
                tail = float(job.get("tail", 0.50))
                sw_w = ensure_rendered(job["bin"], note, vel, hold, tail)
                job["wav"] = str(sw_w)
                sr_rendered += 1
            continue

        if "bin" in job:
            note = int(job.get("note", 60))
            vel = int(job.get("vel", 100))
            hold = float(job.get("hold", 1.20))
            tail = float(job.get("tail", 0.50))
            sw_w = ensure_rendered(job["bin"], note, vel, hold, tail)
            job["compareWav"] = str(sw_w)
            sr_rendered += 1

        if "refBin" in job:
            note = int(job.get("note", 60))
            vel = int(job.get("vel", 100))
            hold = float(job.get("hold", 1.20))
            tail = float(job.get("tail", 0.50))
            sw_ref_w = ensure_rendered(job["refBin"], note, vel, hold, tail)
            job["compareRefWav"] = str(sw_ref_w)

    return new_manifest, len(rendered_cache)


def attach_existing_sw(manifest: dict, sw_dir: pathlib.Path) -> Tuple[dict, int]:
    """Attach compareWav/compareRefWav if matching WAVs already exist in sw_dir."""
    new_manifest = copy.deepcopy(manifest)
    attached = 0

    def find_existing(bin_str: str, note: int, vel: int, hold: float, tail: float, job_id: Optional[str] = None) -> Optional[pathlib.Path]:
        bin_p = pathlib.Path(bin_str)
        cand1 = (sw_dir / make_sw_stem(bin_p, note, vel, hold, tail)).with_suffix(".wav")
        if cand1.is_file():
            return cand1
        if job_id:
            cand2 = (sw_dir / job_id).with_suffix(".wav")
            if cand2.is_file():
                return cand2
        cand3 = (sw_dir / f"{bin_p.stem}_N{note}").with_suffix(".wav")
        if cand3.is_file():
            return cand3
        cand4 = (sw_dir / bin_p.stem).with_suffix(".wav")
        if cand4.is_file():
            return cand4
        return None

    for job in new_manifest.get("jobs", []):
        mode = job.get("mode", "")
        if mode == "keytrack":
            for nentry in job.get("notes", []):
                if "bin" in nentry:
                    p = find_existing(
                        nentry["bin"],
                        int(nentry.get("midiNote", 60)),
                        int(nentry.get("vel", 100)),
                        float(nentry.get("hold", 0.80)),
                        float(nentry.get("tail", 0.20)),
                    )
                    if p:
                        nentry["compareWav"] = str(p)
            continue

        if mode == "compare":
            if "bin" in job:
                p = find_existing(
                    job["bin"],
                    int(job.get("note", 60)),
                    int(job.get("vel", 100)),
                    float(job.get("hold", 1.20)),
                    float(job.get("tail", 0.50)),
                    job_id=job.get("id"),
                )
                if p:
                    job["wav"] = str(p)
                    attached += 1
            continue

        if "bin" in job:
            p = find_existing(
                job["bin"],
                int(job.get("note", 60)),
                int(job.get("vel", 100)),
                float(job.get("hold", 1.20)),
                float(job.get("tail", 0.50)),
                job_id=job.get("id"),
            )
            if p:
                job["compareWav"] = str(p)
                attached += 1

        if "refBin" in job:
            p_ref = find_existing(
                job["refBin"],
                int(job.get("note", 60)),
                int(job.get("vel", 100)),
                float(job.get("hold", 1.20)),
                float(job.get("tail", 0.50)),
                job_id=pathlib.Path(job["refBin"]).stem,
            )
            if p_ref:
                job["compareRefWav"] = str(p_ref)

    return new_manifest, attached


def fmt_val(v: Optional[float], unit: str = "", prec: int = 2) -> str:
    if v is None:
        return "n/a"
    return f"{v:.{prec}f}{unit}"


def enrich_manifest_schema_1_2(manifest: dict, met_dir: pathlib.Path) -> dict:
    """Inject ANCHOR + B1/B2 gain_snr jobs and anchorJobId for Schema 1.2.0 evaluation."""
    enriched = copy.deepcopy(manifest)
    jobs: List[dict] = enriched.setdefault("jobs", [])
    existing_ids = {j.get("id") for j in jobs}
    hw_dir = met_dir / "wav_hw"
    patches_dir = met_dir / "patches"

    anchor = enriched.get("anchor")
    if anchor and "anchorJobId" not in enriched:
        enriched["anchorJobId"] = "ANCHOR_INIT_SAW"
    if anchor and "ANCHOR_INIT_SAW" not in existing_ids:
        anc_wav = pathlib.Path(anchor.get("wav", ""))
        anc_bin = pathlib.Path(anchor.get("bin", ""))
        if anc_wav.is_file():
            anchor_job = {
                "id": "ANCHOR_INIT_SAW",
                "mode": "gain_snr",
                "group": "ANCHOR",
                "wav": str(anc_wav),
                "note": 60,
                "vel": 100,
                "hold": 1.5,
                "tail": 0.5,
                "startSec": 0.2,
                "durSec": 1.0,
            }
            if anc_bin.is_file():
                anchor_job["bin"] = str(anc_bin)
            jobs.insert(0, anchor_job)
            existing_ids.add("ANCHOR_INIT_SAW")

    extra_jobs: List[dict] = []
    b1_specs = [
        ("B1_S0_DRY", [36, 48, 60, 72], False),
        ("B1_S1_CHORUS", [36, 60], True),
        ("B1_S2b_ONLY_RACKAMP", [36, 60], True),
        ("B1_S2_CHORUS_RACKAMP", [36, 60], True),
        ("B1_S3_CHORUS_RACK_DLY", [36, 60], True),
        ("B1_S4_FULL_A007", [36, 60], True),
    ]
    for st, notes, has_ref in b1_specs:
        bin_p = patches_dir / f"{st}.bin"
        ref_bin_p = patches_dir / "B1_S0_DRY.bin"
        for note in notes:
            jid = f"{st}_N{note}"
            hw_p = hw_dir / f"{jid}.wav"
            if jid in existing_ids or not hw_p.is_file():
                continue
            entry = {
                "id": jid,
                "mode": "gain_snr",
                "group": "B1_stage",
                "wav": str(hw_p),
                "note": note,
                "vel": 100,
                "hold": 1.1,
                "tail": 0.7,
                "startSec": 0.18,
                "durSec": 0.85,
            }
            if bin_p.is_file():
                entry["bin"] = str(bin_p)
            if has_ref:
                ref_wav_p = hw_dir / f"B1_S0_DRY_N{note}.wav"
                if ref_wav_p.is_file():
                    entry["refWav"] = str(ref_wav_p)
                if ref_bin_p.is_file():
                    entry["refBin"] = str(ref_bin_p)
            extra_jobs.append(entry)
            existing_ids.add(jid)

    for vca in (50, 100, 160, 220):
        jid = f"B2_RACK_VCA{vca}"
        wet_wav = hw_dir / f"{jid}.wav"
        dry_wav = hw_dir / f"B2_DRY_VCA{vca}.wav"
        wet_bin = patches_dir / f"{jid}.bin"
        dry_bin = patches_dir / f"B2_DRY_VCA{vca}.bin"
        if jid in existing_ids or not wet_wav.is_file():
            continue
        entry = {
            "id": jid,
            "mode": "gain_snr",
            "group": "B2_gain",
            "wav": str(wet_wav),
            "note": 48,
            "vel": 100,
            "hold": 0.8,
            "tail": 0.25,
            "startSec": 0.16,
            "durSec": 0.60,
        }
        if wet_bin.is_file():
            entry["bin"] = str(wet_bin)
        if dry_wav.is_file():
            entry["refWav"] = str(dry_wav)
        if dry_bin.is_file():
            entry["refBin"] = str(dry_bin)
        extra_jobs.append(entry)
        existing_ids.add(jid)

    diff_specs = [
        ("DIFF_S1_CHORUS", "B1_S1_CHORUS", "B1_S0_DRY"),
        ("DIFF_S2b_RACKAMP", "B1_S2b_ONLY_RACKAMP", "B1_S0_DRY"),
        ("DIFF_S2_CH_RACK", "B1_S2_CHORUS_RACKAMP", "B1_S1_CHORUS"),
        ("DIFF_S3_DELAY", "B1_S3_CHORUS_RACK_DLY", "B1_S2_CHORUS_RACKAMP"),
        ("DIFF_S4_REVERB", "B1_S4_FULL_A007", "B1_S3_CHORUS_RACK_DLY"),
    ]
    for prefix, cur_st, prev_st in diff_specs:
        cur_bin = patches_dir / f"{cur_st}.bin"
        prev_bin = patches_dir / f"{prev_st}.bin"
        for note in (36, 60):
            jid = f"{prefix}_N{note}"
            cur_wav = hw_dir / f"{cur_st}_N{note}.wav"
            prev_wav = hw_dir / f"{prev_st}_N{note}.wav"
            if jid in existing_ids or not cur_wav.is_file() or not prev_wav.is_file():
                continue
            entry = {
                "id": jid,
                "mode": "stage_diff",
                "group": "B1_diff",
                "wav": str(cur_wav),
                "refWav": str(prev_wav),
                "note": note,
                "vel": 100,
                "hold": 1.1,
                "tail": 0.7,
                "startSec": 0.18,
                "durSec": 0.85,
            }
            if cur_bin.is_file():
                entry["bin"] = str(cur_bin)
            if prev_bin.is_file():
                entry["refBin"] = str(prev_bin)
            extra_jobs.append(entry)
            existing_ids.add(jid)

    for st in ("B1_S0_DRY", "B1_S2b_ONLY_RACKAMP", "B1_S4_FULL_A007"):
        st_bin = patches_dir / f"{st}.bin"
        for note in (36, 60):
            jid = f"CMP_{st}_N{note}"
            hw_ref = hw_dir / f"{st}_N{note}.wav"
            if jid in existing_ids or not hw_ref.is_file() or not st_bin.is_file():
                continue
            extra_jobs.append({
                "id": jid,
                "mode": "compare",
                "group": "B1_cmp",
                "refWav": str(hw_ref),
                "bin": str(st_bin),
                "note": note,
                "vel": 100,
                "hold": 1.1,
                "tail": 0.7,
                "startSec": 0.18,
                "durSec": 0.85,
                "align": True,
            })
            existing_ids.add(jid)

    if "LAW_DELAY_TIME" not in existing_ids:
        delay_points = []
        for knob, st in ((0.25098, "C3_DELAY_T25"), (0.43137, "C3_DELAY_T43"), (0.50196, "C3_DELAY_T50"), (0.75294, "C3_DELAY_T75")):
            hw_p = hw_dir / f"{st}.wav"
            if hw_p.is_file():
                delay_points.append({
                    "knob": knob,
                    "wav": str(hw_p),
                    "mode": "delay",
                    "metric": "firstEchoDelayMs",
                    "holdSec": 0.04,
                })
        if len(delay_points) >= 4:
            extra_jobs.append({
                "id": "LAW_DELAY_TIME",
                "mode": "knob_law",
                "group": "C3_law",
                "points": delay_points,
            })
            existing_ids.add("LAW_DELAY_TIME")

    jobs.extend(extra_jobs)
    return enriched


def print_report_summary(report: dict) -> None:
    jobs: List[dict] = report.get("jobs", [])
    schema_ver = report.get("schemaVersion", "?")
    build_num = report.get("buildNumber", "?")
    print(f"\n=== ABDAudioLab_Cli METROLOGY REPORT (Schema {schema_ver}, Build #{build_num}) ===")

    anc = report.get("anchor")
    if anc:
        print(
            f"\n[Anchor] job={anc.get('anchorJobId')} | "
            f"HW={fmt_val(anc.get('hwAnchorRmsDbfs', anc.get('hwRmsStereoDbfs')), ' dBFS')} | "
            f"SW={fmt_val(anc.get('swAnchorRmsDbfs', anc.get('swRmsStereoDbfs')), ' dBFS')} | "
            f"offset(SW-HW)={fmt_val(anc.get('anchorGainOffsetSwMinusHwDb'), ' dB')}"
        )

    kt_jobs = [j for j in jobs if j.get("mode") == "keytrack"]
    if kt_jobs:
        print("\n[Group A] VCF KeyTracking Slope (oct/oct):")
        for j in kt_jobs:
            hw = j.get("hw", {})
            sw = j.get("sw")
            line = f"  {j['id']:22s} | HW={fmt_val(hw.get('keyTrackRatio'), ' oct/oct', 4)} (R2={fmt_val(hw.get('rSquared'), '', 4)}, base={fmt_val(hw.get('baseCutoffHz'), ' Hz')})"
            if sw:
                d = j.get("deltaSwMinusHw", {})
                line += f" | SW={fmt_val(sw.get('keyTrackRatio'), ' oct/oct', 4)} | delta={d.get('keyTrackRatio', 0.0):+.4f}"
            print(line)

    osc_jobs = [j for j in jobs if j.get("mode") == "self_osc" and j.get("group") == "A1"]
    if osc_jobs:
        print("\n[Group A1] VCF Self-Oscillation Base Cutoffs (KT=0) & Harmonic Parity:")
        for j in osc_jobs:
            hw, sw = j.get("hw", {}), j.get("sw")
            line = (
                f"  {j['id']:22s} | HW={fmt_val(hw.get('oscillationFreqHz'), ' Hz')} "
                f"({fmt_val(hw.get('rmsDbfs'), ' dB')}, THD={fmt_val(hw.get('thdPercent'), '%')}, E/O={fmt_val(hw.get('evenToOddDb'), 'dB')})"
            )
            if sw:
                d = j.get("deltaSwMinusHw", {})
                line += (
                    f" | SW={fmt_val(sw.get('oscillationFreqHz'), ' Hz')} "
                    f"({fmt_val(sw.get('rmsDbfs'), ' dB')}, THD={fmt_val(sw.get('thdPercent'), '%')}) "
                    f"| dHz={d.get('oscillationFreqHz', 0.0):+.2f}"
                )
            print(line)

    b1_jobs = [j for j in jobs if j.get("mode") == "gain_snr" and j.get("group") in ("ANCHOR", "B1_stage")]
    if b1_jobs:
        print("\n[Group B1] A007 Signal Chain True Stereo RMS & Anchor-Relative Parity (gain_snr):")
        for j in b1_jobs:
            hw, sw = j.get("hw", {}), j.get("sw")
            hw_st = hw.get("stereoMetrics", {})
            hw_r = hw_st.get("rmsStereoDbfs", hw.get("rmsStereoDbfs"))
            line = (
                f"  {j['id']:22s} | HW={fmt_val(hw_r, ' dB')} "
                f"(L/R={fmt_val(hw_st.get('lrBalanceDb'), 'dB')}, ph={fmt_val(hw_st.get('phaseCancellationDb'), 'dB')})"
            )
            if sw:
                sw_st = sw.get("stereoMetrics", {})
                sw_r = sw_st.get("rmsStereoDbfs", sw.get("rmsStereoDbfs"))
                d_r = (sw_r - hw_r) if (sw_r is not None and hw_r is not None) else None
                am = j.get("anchorMetrics", {})
                line += (
                    f" | SW={fmt_val(sw_r, ' dB')} (L/R={fmt_val(sw_st.get('lrBalanceDb'), 'dB')}) "
                    f"| dSt={d_r:+.2f} dB" if d_r is not None else ""
                )
                if am and am.get("deltaRelAnchorDb") is not None:
                    line += f" | relAnc={am['deltaRelAnchorDb']:+.2f} dB"
            print(line)

    b2_jobs = [j for j in jobs if j.get("mode") == "gain_snr" and j.get("group") == "B2_gain"]
    if b2_jobs:
        print("\n[Group B2] RackAmp VCA Staircase Gain Parity (gain_snr):")
        for j in b2_jobs:
            hw, sw = j.get("hw", {}), j.get("sw")
            hw_r = hw.get("stereoMetrics", {}).get("rmsStereoDbfs", hw.get("rmsStereoDbfs"))
            line = f"  {j['id']:22s} | HW={fmt_val(hw_r, ' dB')} (gain={fmt_val(hw.get('stereoGainDb'), ' dB')})"
            if sw:
                sw_r = sw.get("stereoMetrics", {}).get("rmsStereoDbfs", sw.get("rmsStereoDbfs"))
                am = j.get("anchorMetrics", {})
                d_r = (sw_r - hw_r) if (sw_r is not None and hw_r is not None) else 0.0
                line += f" | SW={fmt_val(sw_r, ' dB')} (gain={fmt_val(sw.get('stereoGainDb'), ' dB')}) | dSt={d_r:+.2f} dB"
                if am and am.get("deltaRelAnchorDb") is not None:
                    line += f" | relAnc={am['deltaRelAnchorDb']:+.2f} dB"
            print(line)

    wh_jobs = [j for j in jobs if j.get("mode") == "wiener_hammerstein"]
    if wh_jobs:
        print("\n[Group B] RackAmp Wiener-Hammerstein System Identification:")
        for j in wh_jobs:
            hw, sw = j.get("hw", {}), j.get("sw")
            line = (
                f"  {j['id']:22s} | HW gain={hw.get('overallGainDb', 0.0):+6.2f} dB, R2={hw.get('goodnessOfFitR2', 0.0):.3f}, a={hw.get('nonLinearCoeffA', 0.0):.3f}"
            )
            if sw:
                d = j.get("deltaSwMinusHw", {})
                line += (
                    f" | SW gain={sw.get('overallGainDb', 0.0):+6.2f} dB, R2={sw.get('goodnessOfFitR2', 0.0):.3f}, a={sw.get('nonLinearCoeffA', 0.0):.3f}"
                    f" | dGain={d.get('overallGainDb', 0.0):+.2f} dB"
                )
            print(line)

    flt_jobs = [j for j in jobs if j.get("mode") == "filter"]
    if flt_jobs:
        print("\n[Group C1] Filter Welch PSD Transfer Function:")
        for j in flt_jobs:
            hw, sw = j.get("hw", {}), j.get("sw")
            fc_hw = hw.get("cutoffFrequencyHz", {}).get("value")
            rg_hw = hw.get("resonanceGainDb", {}).get("value")
            sl_hw = hw.get("rollOffSlopeDbPerOct", {}).get("value")
            line = f"  {j['id']:22s} | HW fc={fmt_val(fc_hw, ' Hz', 1)} res={fmt_val(rg_hw, ' dB')} slope={fmt_val(sl_hw, ' dB/oct', 1)}"
            if sw:
                fc_sw = sw.get("cutoffFrequencyHz", {}).get("value")
                rg_sw = sw.get("resonanceGainDb", {}).get("value")
                sl_sw = sw.get("rollOffSlopeDbPerOct", {}).get("value")
                line += f" | SW fc={fmt_val(fc_sw, ' Hz', 1)} res={fmt_val(rg_sw, ' dB')} slope={fmt_val(sl_sw, ' dB/oct', 1)}"
            print(line)

    env_jobs = [j for j in jobs if j.get("mode") == "envelope"]
    if env_jobs:
        print("\n[Group C2] Envelope ADSR Timing:")
        for j in env_jobs:
            hw, sw = j.get("hw", {}), j.get("sw")
            line = f"  {j['id']:22s} | HW A={hw.get('attackMs', 0.0):.1f}ms D={hw.get('decayMs', 0.0):.1f}ms S={hw.get('sustainDb', 0.0):.1f}dB R={hw.get('releaseMs', 0.0):.1f}ms"
            if sw:
                line += f" | SW A={sw.get('attackMs', 0.0):.1f}ms D={sw.get('decayMs', 0.0):.1f}ms S={sw.get('sustainDb', 0.0):.1f}dB R={sw.get('releaseMs', 0.0):.1f}ms"
            print(line)

    dly_jobs = [j for j in jobs if j.get("mode") == "delay"]
    if dly_jobs:
        print("\n[Group C3] Delay Multi-Tap Time, Mix Law & Damping Slope:")
        for j in dly_jobs:
            hw, sw = j.get("hw", {}), j.get("sw")
            line = (
                f"  {j['id']:22s} | HW tap={hw.get('firstEchoDelayMs', 0.0):6.2f}ms "
                f"ratio={hw.get('echoToDirectDb', 0.0):+5.2f}dB taps={hw.get('tapCount', 0)} "
                f"decay={fmt_val(hw.get('meanDecayPerTapDb'), 'dB')} damp={fmt_val(hw.get('dampingCentroidSlopeHzPerTap'), 'Hz/tap', 1)}"
            )
            if sw:
                line += (
                    f" | SW tap={sw.get('firstEchoDelayMs', 0.0):6.2f}ms "
                    f"ratio={sw.get('echoToDirectDb', 0.0):+5.2f}dB taps={sw.get('tapCount', 0)} "
                    f"decay={fmt_val(sw.get('meanDecayPerTapDb'), 'dB')} damp={fmt_val(sw.get('dampingCentroidSlopeHzPerTap'), 'Hz/tap', 1)}"
                )
            print(line)

    rev_jobs = [j for j in jobs if j.get("mode") == "reverb"]
    if rev_jobs:
        print("\n[Group C4] Reverb Schroeder RT60, Tail-to-Direct & Comb Ringing:")
        for j in rev_jobs:
            hw, sw = j.get("hw", {}), j.get("sw")
            line = (
                f"  {j['id']:22s} | HW [{hw.get('modeUsed')}] RT60={hw.get('rt60Seconds', 0.0):.3f}s "
                f"t2d={fmt_val(hw.get('tailToDirectDb'), 'dB')} tailSt={fmt_val(hw.get('tailStereoRmsDbfs'), 'dB')} "
                f"crest={fmt_val(hw.get('spectralCrestDb'), 'dB', 1)} mode1={fmt_val(hw.get('dominantMode1Hz'), 'Hz', 1)}"
            )
            if sw:
                line += (
                    f" | SW [{sw.get('modeUsed')}] RT60={sw.get('rt60Seconds', 0.0):.3f}s "
                    f"t2d={fmt_val(sw.get('tailToDirectDb'), 'dB')} tailSt={fmt_val(sw.get('tailStereoRmsDbfs'), 'dB')} "
                    f"crest={fmt_val(sw.get('spectralCrestDb'), 'dB', 1)} mode1={fmt_val(sw.get('dominantMode1Hz'), 'Hz', 1)}"
                )
            print(line)

    diff_jobs = [j for j in jobs if j.get("mode") == "stage_diff"]
    if diff_jobs:
        print("\n[Group B1-Diff] Stage-by-Stage Wet Residual Isolation (stage_diff):")
        for j in diff_jobs:
            hw, sw = j.get("hw", {}), j.get("sw")
            line = (
                f"  {j['id']:22s} | HW wet={fmt_val(hw.get('wetIsolatedRmsDbfs'), 'dB')} "
                f"w/d={fmt_val(hw.get('wetToDryDb'), 'dB')} feed={fmt_val(hw.get('dryFeedthroughDb'), 'dB')} "
                f"ph={fmt_val(hw.get('dryWetPhaseCorrelation'), '', 3)} L/R={fmt_val(hw.get('lrWetBalanceDb'), 'dB')}"
            )
            if sw:
                line += (
                    f" | SW wet={fmt_val(sw.get('wetIsolatedRmsDbfs'), 'dB')} "
                    f"w/d={fmt_val(sw.get('wetToDryDb'), 'dB')} feed={fmt_val(sw.get('dryFeedthroughDb'), 'dB')} "
                    f"L/R={fmt_val(sw.get('lrWetBalanceDb'), 'dB')}"
                )
            print(line)

    cmp_jobs = [j for j in jobs if j.get("mode") == "compare"]
    if cmp_jobs:
        print("\n[Group B1-5Band] Signed 5-Band Spectral Comparison (SW vs HW):")
        for j in cmp_jobs:
            hw = j.get("hw", {})
            sp = hw.get("spectral", {})
            b5 = sp.get("bands5Db", {})
            line = (
                f"  {j['id']:25s} | corr={fmt_val(sp.get('spectralCorrelation'), '', 4)} "
                f"ESR={fmt_val(hw.get('esrDb'), 'dB')} | "
                f"Sub={fmt_val(b5.get('sub'), '')} Low={fmt_val(b5.get('low'), '')} "
                f"Mid={fmt_val(b5.get('mid'), '')} High={fmt_val(b5.get('high'), '')} Air={fmt_val(b5.get('air'), '')} dB | "
                f"top={hw.get('dominantBandIssue', 'n/a')}"
            )
            print(line)

    law_jobs = [j for j in jobs if j.get("mode") == "knob_law"]
    if law_jobs:
        print("\n[Group C3-Law] Hardware Knob Law Fit (knob_law):")
        for j in law_jobs:
            hw = j.get("hw", {})
            print(
                f"  {j['id']:22s} | family={hw.get('bestFamily')} R2={fmt_val(hw.get('bestR2'), '', 6)} "
                f"maxErr={fmt_val(hw.get('bestMaxAbsError'), '', 3)} | expr={hw.get('bestCppExpression')}"
            )


def main() -> int:
    parser = argparse.ArgumentParser(description="Run offline DeepMind HW vs SW theoretical metrology via ABDAudioLab_Cli.")
    parser.add_argument("--metrology-dir", default=str(DEFAULT_METROLOGY_DIR))
    parser.add_argument("--render-exe", default=str(DEFAULT_RENDER_EXE))
    parser.add_argument("--cli-exe", default=None)
    parser.add_argument("--render-sw", action="store_true", help="Render SW WAVs with ABDEep_Render before CLI evaluation.")
    parser.add_argument("--out", default=None, help="Output JSON report path (default: <metrology-dir>/audiolab_cli_report.json).")
    args = parser.parse_args()

    met_dir = pathlib.Path(args.metrology_dir)
    manifest_path = met_dir / "manifest.json"
    if not manifest_path.is_file():
        print(f"[ERROR] Missing manifest.json at {manifest_path}", file=sys.stderr)
        return 1

    manifest = enrich_manifest_schema_1_2(json.loads(manifest_path.read_text(encoding="utf-8")), met_dir)
    sw_dir = met_dir / "wav_sw"
    out_report_path = pathlib.Path(args.out) if args.out else (met_dir / "audiolab_cli_report.json")
    manifest_sw_path = met_dir / "manifest_with_sw.json"

    if args.render_sw:
        render_exe = pathlib.Path(args.render_exe)
        if not render_exe.is_file():
            print(f"[ERROR] ABDEep_Render executable not found: {render_exe}", file=sys.stderr)
            return 1
        updated_manifest, count = render_sw_corpus(manifest, sw_dir, render_exe)
        manifest_sw_path.write_text(json.dumps(updated_manifest, indent=2), encoding="utf-8")
        print(f"[RENDER] Rendered {count} unique SW probe WAV(s) -> {manifest_sw_path}")
        target_manifest = manifest_sw_path
    elif sw_dir.is_dir():
        updated_manifest, count = attach_existing_sw(manifest, sw_dir)
        manifest_sw_path.write_text(json.dumps(updated_manifest, indent=2), encoding="utf-8")
        print(f"[ATTACH] Linked {count} existing SW WAV(s) -> {manifest_sw_path}")
        target_manifest = manifest_sw_path
    else:
        target_manifest = manifest_path

    cli_exe = find_cli_exe(args.cli_exe)
    if cli_exe is None:
        print("[PENDING_BUILD] ABDAudioLab_Cli.exe is not built yet.")
        print("Compile manually with:")
        print("  cmake -S d:/desarrollos/ABDSynths/ABDAudioLab -B d:/desarrollos/ABDSynths/ABDAudioLab/build")
        print("  cmake --build d:/desarrollos/ABDSynths/ABDAudioLab/build --config Release --target ABDAudioLab_Cli")
        return 0

    print(f"[RUN] {cli_exe} --manifest {target_manifest} --out {out_report_path}")
    subprocess.run([str(cli_exe), "--manifest", str(target_manifest), "--out", str(out_report_path)], check=True)
    report = json.loads(out_report_path.read_text(encoding="utf-8"))
    print_report_summary(report)
    print(f"\n[DONE] Saved full report to {out_report_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
