/**
 * @file byte_map_build.js
 * @purpose Constructor del mapa de bytes 122-241 del preset DeepMind 12 (VCA through tail).
 * Facade over byte_map_build_part1.js (B9d).
 */

import { map, bp } from './byte_map_build_part1.js';
import {
    ENUM_NOTE_PRIO,
    ENUM_VOICE_MODE,
    ENUM_TRIG_MODE,
    ENUM_SEQ_CLOCK,
    ENUM_KEY_LOOP,
    ENUM_ARP_MODE,
    ENUM_ARP_CLOCK,
    ENUM_FX_ROUTING,
    ENUM_FX_MODE
} from './byte_map_enums.js';

// VCA (80-83)
map[80] = bp(80, 'VCA Level',            'VCA',  'value',     { desc: '0=silent…255=full' });
map[81] = bp(81, 'VCA Env Depth',        'VCA',  'value',     { desc: '0=none…255=full' });
map[82] = bp(82, 'VCA Vel Sens',         'VCA',  'value',     { desc: 'Velocity sensitivity' });
map[83] = bp(83, 'VCA Pan Spread',       'VCA',  'bipolar',   { desc: '128=center, <128=left, >128=right' });

// Voice / Performance (84-92)
map[84] = bp(84, 'Note Priority',        'Voice','enum',      { enumLabels: ENUM_NOTE_PRIO });
map[85] = bp(85, 'Voice Mode',           'Voice','enum',      { enumLabels: ENUM_VOICE_MODE });
map[86] = bp(86, 'Trigger Mode',         'Voice','enum',      { enumLabels: ENUM_TRIG_MODE });
map[87] = bp(87, 'Unison Detune',        'Voice','value',     { desc: '0=none…255=phat!' });
map[88] = bp(88, 'Voice Drift',          'Voice','value',     { desc: 'Vintage drift: antes compartía byte con osc_drift' });
map[89] = bp(89, 'Parameter Drift',      'Voice','value',     { desc: '0=none…255=max' });
map[90] = bp(90, 'Drift Rate',           'Voice','value',     { desc: 'How fast drift fluctuates' });
map[91] = bp(91, 'OSC Porta Balance',    'Voice','bipolar',   { desc: '128=center, <128=osc1, >128=osc2' });
map[92] = bp(92, 'OSC Key Down Reset',   'Voice','toggle',    { desc: '0=Off, 1=On' });

// Modulation Matrix (93-116)
map[93]  = bp(93,  'Mod Matrix Slot1 Source', 'ModMat','enum',   { desc: '0–22 (Mod Source list)' });
map[94]  = bp(94,  'Mod Matrix Slot1 Dest',   'ModMat','enum',   { desc: '0–129 (Mod Dest list)' });
map[95]  = bp(95,  'Mod Matrix Slot1 Depth',  'ModMat','bipolar',{ desc: '128=center, <128=neg, >128=pos' });
map[96]  = bp(96,  'Mod Matrix Slot2 Source', 'ModMat','enum',   { desc: '0–22' });
map[97]  = bp(97,  'Mod Matrix Slot2 Dest',   'ModMat','enum',   { desc: '0–129' });
map[98]  = bp(98,  'Mod Matrix Slot2 Depth',  'ModMat','bipolar',{ desc: '128=center' });
map[99]  = bp(99,  'Mod Matrix Slot3 Source', 'ModMat','enum',   { desc: '0–22' });
map[100] = bp(100, 'Mod Matrix Slot3 Dest',   'ModMat','enum',   { desc: '0–129' });
map[101] = bp(101, 'Mod Matrix Slot3 Depth',  'ModMat','bipolar',{ desc: '128=center' });
map[102] = bp(102, 'Mod Matrix Slot4 Source', 'ModMat','enum',   { desc: '0–22' });
map[103] = bp(103, 'Mod Matrix Slot4 Dest',   'ModMat','enum',   { desc: '0–129' });
map[104] = bp(104, 'Mod Matrix Slot4 Depth',  'ModMat','bipolar',{ desc: '128=center' });

map[105] = bp(105, 'Mod5 Source / Chord Enable','ModMat','dual', { desc: 'Mod5 src(0-22) OR Chord On/Off' });
map[106] = bp(106, 'Mod5 Dest / Poly Chord',   'ModMat','dual', { desc: 'Mod5 dest(0-129) OR Poly Chord On/Off' });
map[107] = bp(107, 'Mod5 Depth / Chord Key',   'ModMat','dual', { desc: 'Mod5 depth(bipolar) OR Chord Key(C=0…B=11)' });
map[108] = bp(108, 'Mod6 Source / Chord Type', 'ModMat','dual', { desc: 'Mod6 src OR Chord Type' });
map[109] = bp(109, 'Mod6 Dest / Arp Enable',   'ModMat','dual', { desc: 'Mod6 dest OR Arp On/Off' });
map[110] = bp(110, 'Mod6 Depth / Arp Hold',    'ModMat','dual', { desc: 'Mod6 depth(bipolar) OR Arp Hold' });
map[111] = bp(111, 'Mod7 Source / Arp KeySync','ModMat','dual', { desc: 'Mod7 src OR Arp Key Sync' });
map[112] = bp(112, 'Mod7 Dest / Arp Gate',     'ModMat','dual', { desc: 'Mod7 dest OR Arp Gate' });
map[113] = bp(113, 'Mod7 Depth / Arp Mode',    'ModMat','dual', { desc: 'Mod7 depth(bipolar) OR Arp Mode' });
map[114] = bp(114, 'Mod8 Source (unused)',     'ModMat','enum',  { desc: 'Mod8 src 0-22 (often 0)' });
map[115] = bp(115, 'Mod8 Dest / Arp GateTime', 'ModMat','dual', { desc: 'Mod8 dest OR Arp Gate Time' });
map[116] = bp(116, 'Mod8 Depth / Arp Swing',   'ModMat','dual', { desc: 'Mod8 depth(bipolar) OR Arp Swing' });

// Seq Control (117-122)
map[117] = bp(117, 'Seq Enable',          'Seq',  'toggle',   { desc: '0=Off, 1=On' });
map[118] = bp(118, 'Seq Clock Divider',   'Seq',  'enum',     { enumLabels: ENUM_SEQ_CLOCK });
map[119] = bp(119, 'Seq Length',          'Seq',  'value',    { desc: '0=1 step…31=32 steps' });
map[120] = bp(120, 'Seq Swing',           'Seq',  'value',    { desc: '0=50%…25=75%' });
map[121] = bp(121, 'Seq Key Loop',        'Seq',  'enum',     { enumLabels: ENUM_KEY_LOOP });
map[122] = bp(122, 'Seq Slew Rate',       'Seq',  'value',    { desc: '0=none…255=max' });

// Seq Step Values (123-154)
for (let i = 123; i <= 154; i++) {
  const stepNum = i - 122;
  map[i] = bp(i, 'Seq Step ' + stepNum, 'SeqSteps','bipolar', { desc: '0=skip, 128=center, <128=neg, >128=pos' });
}

// Arp (155-164)
map[155] = bp(155, 'Arp On/Off',         'Arp',  'toggle',   { desc: '0=Off, 1=On' });
map[156] = bp(156, 'Arp Mode',           'Arp',  'enum',     { enumLabels: ENUM_ARP_MODE });
map[157] = bp(157, 'Arp Rate',           'Arp',  'value',    { desc: '0=20bpm…255=275bpm' });
map[158] = bp(158, 'Arp Clock Divider',  'Arp',  'enum',     { enumLabels: ENUM_ARP_CLOCK });
map[159] = bp(159, 'Arp Key Sync',       'Arp',  'toggle',   { desc: '0=Off, 1=On' });
map[160] = bp(160, 'Arp Gate Time',      'Arp',  'value',    { desc: 'Duración de la nota del arpegio: antes compartía byte con arp_gate' });
map[161] = bp(161, 'Arp Hold',           'Arp',  'toggle',   { desc: '0=Off, 1=On' });
map[162] = bp(162, 'Arp Pattern',        'Arp',  'value',    { desc: '0=None, 1-64=Presets' });
map[163] = bp(163, 'Arp Swing',          'Arp',  'value',    { desc: '0=50%…25=75%' });
map[164] = bp(164, 'Arp Octaves',        'Arp',  'value',    { desc: '0=1…5=6 octaves' });

// FX Routing + FX1-4 (165-222)
map[165] = bp(165, 'FX Routing',          'FX',   'enum',     { enumLabels: ENUM_FX_ROUTING });
map[166] = bp(166, 'FX1 Type',            'FX1',  'value',    { desc: '0-56 (see FX Type list)' });
for (let i = 167; i <= 178; i++) {
  map[i] = bp(i, 'FX1 Param ' + (i-166),  'FX1',  'value',    { desc: '' });
}
map[179] = bp(179, 'FX2 Type',            'FX2',  'value',    { desc: '0-56' });
for (let i = 180; i <= 191; i++) {
  map[i] = bp(i, 'FX2 Param ' + (i-179),  'FX2',  'value',    { desc: '' });
}
map[192] = bp(192, 'FX3 Type',            'FX3',  'value',    { desc: '0-56' });
for (let i = 193; i <= 204; i++) {
  map[i] = bp(i, 'FX3 Param ' + (i-192),  'FX3',  'value',    { desc: '' });
}
map[205] = bp(205, 'FX4 Type',            'FX4',  'value',    { desc: '0-56' });
for (let i = 206; i <= 217; i++) {
  map[i] = bp(i, 'FX4 Param ' + (i-205),  'FX4',  'value',    { desc: '' });
}
map[218] = bp(218, 'FX1 Output Gain',     'FX1',  'value',    { desc: '0-150 (0=min…150=max)' });
map[219] = bp(219, 'FX2 Output Gain',     'FX2',  'value',    { desc: '0-150' });
map[220] = bp(220, 'FX3 Output Gain',     'FX3',  'value',    { desc: '0-150' });
map[221] = bp(221, 'FX4 Output Gain',     'FX4',  'value',    { desc: '0-150' });
map[222] = bp(222, 'FX Mode',             'FX',   'enum',     { enumLabels: ENUM_FX_MODE });

// Program Name (223-238) — 16 chars ASCII
for (let i = 223; i <= 238; i++) {
  const charIdx = i - 223;
  map[i] = bp(i, 'Program Name char[' + charIdx + ']', 'Name', 'ascii', { desc: 'ASCII character of patch name (16 chars in SysEx format)' });
}

// Tail bytes (239-241)
map[239] = bp(239, '(name field tail)', 'Tail', 'value', { desc: 'Data after name field. raw SysEx offsets 282-284. Part of packed payload tail.' });
map[240] = bp(240, '(name field tail)', 'Tail', 'value', { desc: 'Data after name field. raw SysEx offsets 282-284. Part of packed payload tail.' });
map[241] = bp(241, '(name field tail)', 'Tail', 'value', { desc: 'Last unpacked byte (raw SysEx offset 284). Part of packed payload tail.' });

export { map, bp };
