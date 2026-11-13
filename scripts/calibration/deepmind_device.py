#!/usr/bin/env python3
"""DeepMind 12 Hardware Device Controller & Audio Capture.

Manages MIDI communication (SysEx, CC, NRPN, Note On/Off) and low-latency
audio recording via the Presonus AudioBox USB interface.
"""

from __future__ import annotations

import os
import sys
import time
from typing import Optional, Tuple

import mido
import numpy as np
import sounddevice as sd
import soundfile as sf

# DeepMind 12 SysEx constants
DM12_MANUFACTURER_ID = [0x00, 0x20, 0x32]  # Behringer / Music Tribe
DM12_FAMILY_ID = 0x20                      # DeepMind family
CMD_PROGRAM_DUMP_REQ = 0x01
CMD_PROGRAM_DUMP_RESP = 0x02
CMD_EDIT_BUFFER_REQ = 0x03
CMD_EDIT_BUFFER_RESP = 0x04
CMD_GLOBAL_PARAM_REQ = 0x05
CMD_PARAM_EDIT = 0x06

UNPACKED_PATCH_SIZE = 242
PACKED_PAYLOAD_SIZE = 277


def unpack_deepmind_sysex(packed: bytes | bytearray) -> bytearray:
    """Unpack 7-bit MSB-encoded DeepMind SysEx payload into 8-bit patch bytes."""
    unpacked = bytearray()
    in_idx = 0
    packed_len = len(packed)
    while in_idx < packed_len and len(unpacked) < UNPACKED_PATCH_SIZE:
        msb_byte = packed[in_idx]
        in_idx += 1
        for bit in range(7):
            if in_idx >= packed_len or len(unpacked) >= UNPACKED_PATCH_SIZE:
                break
            low7 = packed[in_idx]
            in_idx += 1
            msb = (msb_byte >> bit) & 0x01
            unpacked.append(low7 | (msb << 7))
    return unpacked[:UNPACKED_PATCH_SIZE]


def pack_deepmind_sysex(unpacked: bytes | bytearray) -> bytearray:
    """Pack 242 (or 245) bytes of 8-bit patch into 280 bytes of 7-bit MSB-encoded payload."""
    packed = bytearray()
    # DeepMind requires complete 7-byte chunks (35 * 7 = 245 bytes -> 35 * 8 = 280 bytes)
    pad_len = 245
    padded = bytearray(unpacked)
    if len(padded) < pad_len:
        padded.extend(b"\x00" * (pad_len - len(padded)))
    for i in range(0, pad_len, 7):
        chunk = padded[i : i + 7]
        msb_byte = 0
        data_bytes = bytearray()
        for j, val in enumerate(chunk):
            if val & 0x80:
                msb_byte |= 1 << j
            data_bytes.append(val & 0x7F)
        packed.append(msb_byte & 0x7F)
        packed.extend(data_bytes)
    return packed


class DeepMindDevice:
    """Hardware interface to Behringer DeepMind 12 synthesizer."""

    def __init__(
        self,
        midi_in_name: Optional[str] = None,
        midi_out_name: Optional[str] = None,
        audio_device_match: str = "AudioBox",
        device_id: int = 0,
    ):
        self.device_id = device_id
        self.midi_in: Optional[mido.ports.BaseInput] = None
        self.midi_out: Optional[mido.ports.BaseOutput] = None
        self.audio_device_index: Optional[int] = None
        self.audio_device_name: Optional[str] = None

        self.audio_device_match = audio_device_match
        self._find_and_open_midi(midi_in_name, midi_out_name)

    def _find_and_open_midi(self, in_pattern: Optional[str], out_pattern: Optional[str]):
        in_names = mido.get_input_names()
        out_names = mido.get_output_names()

        target_in = in_pattern
        if not target_in:
            for name in in_names:
                if "DeepMind" in name:
                    target_in = name
                    break

        target_out = out_pattern
        if not target_out:
            for name in out_names:
                if "DeepMind" in name:
                    target_out = name
                    break

        if target_in and target_in in in_names:
            self.midi_in = mido.open_input(target_in)
        else:
            print(f"[WARN] MIDI In port not found (available: {in_names})")

        if target_out and target_out in out_names:
            self.midi_out = mido.open_output(target_out)
        else:
            print(f"[WARN] MIDI Out port not found (available: {out_names})")

        if self.midi_in or self.midi_out:
            # Allow Windows WinMM USB-MIDI driver handles to settle after opening
            time.sleep(0.12)

    def _find_audio_device(self, match_str: str):
        devices = sd.query_devices()
        for idx, dev in enumerate(devices):
            if dev["max_input_channels"] >= 2 and match_str.lower() in dev["name"].lower():
                self.audio_device_index = idx
                self.audio_device_name = dev["name"]
                return
        # Fallback to default input
        try:
            default_in = sd.query_devices(kind="input")
            self.audio_device_index = default_in["index"]
            self.audio_device_name = default_in["name"]
        except Exception:
            self.audio_device_index = None

    def is_connected(self) -> bool:
        return self.midi_in is not None and self.midi_out is not None

    def close(self):
        if self.midi_in:
            self.midi_in.close()
            self.midi_in = None
        if self.midi_out:
            self.midi_out.close()
            self.midi_out = None

    def drain_midi(self):
        if self.midi_in:
            while self.midi_in.poll():
                pass

    def fetch_edit_buffer(self, timeout: float = 2.0, retries: int = 3) -> Optional[bytearray]:
        """Requests and returns the 242-byte unpacked Edit Buffer from DeepMind 12."""
        if not self.midi_out or not self.midi_in:
            return None

        req = [0xF0, 0x00, 0x20, 0x32, 0x20, self.device_id, CMD_EDIT_BUFFER_REQ, 0xF7]
        per_try_timeout = max(0.5, timeout / max(1, retries))

        for _ in range(max(1, retries)):
            self.drain_midi()
            self.midi_out.send(mido.Message.from_bytes(req))

            start = time.time()
            while time.time() - start < per_try_timeout:
                msg = self.midi_in.poll()
                if msg and msg.type == "sysex":
                    data = bytes(msg.data)
                    if len(data) >= 7 and (data[4] == self.device_id or self.device_id == 0x7F) and data[5] == CMD_EDIT_BUFFER_RESP:
                        packed_payload = data[7:]
                        return unpack_deepmind_sysex(packed_payload)
                time.sleep(0.005)
            time.sleep(0.05)

        return None

    def send_edit_buffer(self, patch_242: bytes | bytearray) -> bool:
        """Sends a 242-byte unpacked patch directly to DeepMind 12 Edit Buffer."""
        if not self.midi_out or len(patch_242) < UNPACKED_PATCH_SIZE:
            return False

        packed = pack_deepmind_sysex(patch_242)
        # Message: F0 00 20 32 20 <dev> 04 07 <payload 277 B> F7
        msg = [0xF0, 0x00, 0x20, 0x32, 0x20, self.device_id, CMD_EDIT_BUFFER_RESP, 0x07]
        msg.extend(packed)
        msg.append(0xF7)
        self.midi_out.send(mido.Message.from_bytes(msg))
        time.sleep(0.05)  # Allow hardware buffer commit
        return True

    def send_parameter_change(self, offset: int, value: int):
        """Sends a single parameter change via SysEx cmd 0x06 (Parameter Edit)."""
        if not self.midi_out:
            return
        # Parameter Edit: F0 00 20 32 20 <dev> 06 <off_msb> <off_lsb> <val_msb> <val_lsb> F7
        off_msb = (offset >> 7) & 0x7F
        off_lsb = offset & 0x7F
        val_msb = (value >> 7) & 0x7F
        val_lsb = value & 0x7F
        msg = [0xF0, 0x00, 0x20, 0x32, 0x20, self.device_id, CMD_PARAM_EDIT, off_msb, off_lsb, val_msb, val_lsb, 0xF7]
        self.midi_out.send(mido.Message.from_bytes(msg))

    def send_note_on(self, note: int = 60, velocity: int = 100, channel: int = 0):
        if self.midi_out:
            self.midi_out.send(mido.Message("note_on", note=note, velocity=velocity, channel=channel))

    def send_note_off(self, note: int = 60, channel: int = 0):
        if self.midi_out:
            self.midi_out.send(mido.Message("note_off", note=note, velocity=0, channel=channel))

    def send_cc(self, control: int, value: int, channel: int = 0):
        if self.midi_out:
            self.midi_out.send(mido.Message("control_change", control=int(control) & 0x7F, value=int(value) & 0x7F, channel=channel))

    def send_aftertouch(self, value: int, channel: int = 0):
        if self.midi_out:
            self.midi_out.send(mido.Message("aftertouch", value=int(value) & 0x7F, channel=channel))

    def send_pitchwheel(self, pitch: int, channel: int = 0):
        """Sends pitchwheel where pitch is in [-8192, 8191] (mido convention) or 14-bit [0, 16383] if >= 0 and > 8191."""
        if self.midi_out:
            p = int(pitch)
            if p > 8191:
                p -= 8192
            p = max(-8192, min(8191, p))
            self.midi_out.send(mido.Message("pitchwheel", pitch=p, channel=channel))

    def reset_controllers(self, channel: int = 0):
        """Resets ModWheel, Foot, Breath, Sustain, Aftertouch and PitchBend to 0, and Expression (CC#11) to 127."""
        if self.midi_out:
            for cc in (1, 2, 4, 64):
                self.send_cc(cc, 0, channel=channel)
            self.send_cc(11, 127, channel=channel)
            self.send_aftertouch(0, channel=channel)
            self.send_pitchwheel(0, channel=channel)

    def all_notes_off(self, channel: int = 0):
        if self.midi_out:
            self.midi_out.send(mido.Message("control_change", control=123, value=0, channel=channel))

    def play_and_record(
        self,
        note: int = 60,
        velocity: int = 100,
        hold_sec: float = 1.5,
        tail_sec: float = 1.0,
        sample_rate: int = 44100,
        pre_roll_sec: float = 0.05,
    ) -> np.ndarray:
        """Plays a note on the physical synth and records stereo audio from the interface."""
        if self.audio_device_index is None:
            self._find_audio_device(self.audio_device_match)

        total_sec = pre_roll_sec + hold_sec + tail_sec
        total_samples = int(total_sec * sample_rate)

        # Pre-allocate recording array
        recorded_audio = sd.rec(
            frames=total_samples,
            samplerate=sample_rate,
            channels=2,
            dtype="float32",
            device=self.audio_device_index,
        )

        # Wait pre-roll
        time.sleep(pre_roll_sec)

        # Send Note On
        self.send_note_on(note=note, velocity=velocity)

        # Hold note
        time.sleep(hold_sec)

        # Send Note Off
        self.send_note_off(note=note)

        # Wait tail release
        time.sleep(tail_sec)

        # Wait for sounddevice stream to complete
        sd.wait()

        return recorded_audio
