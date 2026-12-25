/**
 * @file byte_map_build_part1.js
 * @purpose Mapa de bytes 0-121 del preset DeepMind 12 (LFO through ENV3).
 * Extracted from byte_map_build.js (B9d).
 */

import {
    ENUM_LFO_SHAPE,
    ENUM_PWM_SOURCE,
    ENUM_OSC_RANGE,
    ENUM_PM_SELECT,
    ENUM_PORTA_MODE,
    ENUM_VOICE_MODE,
    ENUM_TRIG_MODE,
    ENUM_NOTE_PRIO,
    ENUM_ARP_MODE,
    ENUM_ARP_CLOCK,
    ENUM_SEQ_CLOCK,
    ENUM_KEY_LOOP,
    ENUM_FX_ROUTING,
    ENUM_FX_MODE,
    ENUM_ENV_TRIG,
    _ENUM_CHORD_TYPE
} from './byte_map_enums.js';

function bp(idx, param, region, type, extra = {}) {
  return { idx, param, region, type, ...extra };
}

const map = [];
for (let i = 0; i < 242; i++) {map[i] = null;}

// LFO 1 (0-6)
map[0]  = bp(0,  'LFO 1 Rate',          'LFO1', 'value',     { desc: '0=slow…255=fast' });
map[1]  = bp(1,  'LFO 1 Delay/Fade',    'LFO1', 'value',     { desc: '0=no delay…255=max delay' });
map[2]  = bp(2,  'LFO 1 Shape',         'LFO1', 'enum',      { enumLabels: ENUM_LFO_SHAPE });
map[3]  = bp(3,  'LFO 1 Key Sync',      'LFO1', 'toggle',    { desc: '0=Off, 1=On' });
map[4]  = bp(4,  'LFO 1 Arp Sync',      'LFO1', 'toggle',    { desc: '0=Off, 1=On' });
map[5]  = bp(5,  'LFO 1 Mono Mode',     'LFO1', 'value',     { desc: '0=Poly, 1=Mono, 2+=Spread' });
map[6]  = bp(6,  'LFO 1 Slew Rate',     'LFO1', 'value',     { desc: '0=no slew…255=max' });

// LFO 2 (7-13)
map[7]  = bp(7,  'LFO 2 Rate',          'LFO2', 'value',     { desc: '0=slow…255=fast' });
map[8]  = bp(8,  'LFO 2 Delay/Fade',    'LFO2', 'value',     { desc: '0=no delay…255=max delay' });
map[9]  = bp(9,  'LFO 2 Shape',         'LFO2', 'enum',      { enumLabels: ENUM_LFO_SHAPE });
map[10] = bp(10, 'LFO 2 Key Sync',      'LFO2', 'toggle',    { desc: '0=Off, 1=On' });
map[11] = bp(11, 'LFO 2 Arp Sync',      'LFO2', 'toggle',    { desc: '0=Off, 1=On' });
map[12] = bp(12, 'LFO 2 Mono Mode',     'LFO2', 'value',     { desc: '0=Poly, 1=Mono, 2+=Spread' });
map[13] = bp(13, 'LFO 2 Slew Rate',     'LFO2', 'value',     { desc: '0=no slew…255=max' });

// OSC 1 Range (14) + OSC 2 Range (15)
map[14] = bp(14, 'OSC 1 Range',   'OSC1', 'enum',      { enumLabels: ENUM_OSC_RANGE });
map[15] = bp(15, 'OSC 2 Range',   'OSC2', 'enum',      { enumLabels: ENUM_OSC_RANGE });
map[16] = bp(16, 'OSC 1 PWM Source',     'OSC1', 'enum',      { enumLabels: ENUM_PWM_SOURCE, desc: 'Selects modulation source for PWM' });
map[17] = bp(17, 'OSC 2 Tone Mod Source','OSC2', 'enum',      { enumLabels: ENUM_PWM_SOURCE, desc: 'Also alias osc2_pm_source' });
map[18] = bp(18, 'OSC 1 Pulse Enable',   'OSC1', 'toggle',    { desc: '0=Off, 1=On (square)' });
map[19] = bp(19, 'OSC 1 Saw Enable',     'OSC1', 'toggle',    { desc: '0=Off, 1=On' });
map[20] = bp(20, 'OSC Sync Enable',      'OSC',  'toggle',    { desc: '0=Off, 1=On (hard sync)' });
map[21] = bp(21, 'OSC 1 Pitch Mod Depth','OSC1', 'value',     { desc: '0=none…255=max' });
map[22] = bp(22, 'OSC 1 Pitch Mod Select','OSC1','enum',      { enumLabels: ENUM_PM_SELECT });
map[23] = bp(23, 'OSC 1 AT > Pitch Mod', 'OSC1', 'value',     { desc: 'Aftertouch to pitch mod' });
map[24] = bp(24, 'OSC 1 MW > Pitch Mod', 'OSC1', 'value',     { desc: 'Mod wheel to pitch mod' });
map[25] = bp(25, 'OSC 1 PWM Depth',      'OSC1', 'value',     { desc: '0=none…255=max' });

// OSC 2 (26-33)
map[26] = bp(26, 'OSC 2 Level',          'OSC2', 'value',     { desc: '0=silent…255=full' });
map[27] = bp(27, 'OSC 2 Pitch',          'OSC2', 'value',     { desc: 'Coarse pitch offset' });
map[28] = bp(28, 'OSC 2 Tone Mod Depth', 'OSC2', 'value',     { desc: '0=none…255=max' });
map[29] = bp(29, 'OSC 2 Pitch Mod Depth','OSC2', 'value',     { desc: '0=none…255=max' });
map[30] = bp(30, 'OSC 2 AT > Pitch Mod', 'OSC2', 'value',     { desc: 'Aftertouch to pitch mod' });
map[31] = bp(31, 'OSC 2 MW > Pitch Mod', 'OSC2', 'value',     { desc: 'Mod wheel to pitch mod' });
map[32] = bp(32, 'OSC 2 Pitch Mod Select','OSC2','enum',      { enumLabels: ENUM_PM_SELECT });
map[33] = bp(33, 'Noise Level',          'Noise','value',     { desc: '0=silent…255=loud' });

// Portamento / Pitch (34-38)
map[34] = bp(34, 'Portamento Time',      'Porta','value',     { desc: '0=instant…255=slow' });
map[35] = bp(35, 'Portamento Mode',      'Porta','enum',      { enumLabels: ENUM_PORTA_MODE });
map[36] = bp(36, 'Pitch Bend Up',        'Pitch','value',     { desc: '0–24 semitones' });
map[37] = bp(37, 'Pitch Bend Down',      'Pitch','value',     { desc: '0–24 semitones' });
map[38] = bp(38, 'OSC 1 PM Mode',        'Pitch','toggle',    { desc: '0=OSC1+2, 1=OSC1 Only' });

// VCF / HPF (39-52)
map[39] = bp(39, 'VCF Cutoff',           'VCF',  'value',     { desc: '0=closed…255=open' });
map[40] = bp(40, 'HPF Cutoff',           'HPF',  'value',     { desc: 'Maps 20–2000 Hz' });
map[41] = bp(41, 'VCF Resonance',        'VCF',  'value',     { desc: '0=none…255=max (self-osc)' });
map[42] = bp(42, 'VCF Env Depth',        'VCF',  'bipolar',   { desc: '128=center, <128=neg, >128=pos' });
map[43] = bp(43, 'VCF Env Vel Sens',     'VCF',  'value',     { desc: 'Velocity sensitivity' });
map[44] = bp(44, 'VCF Pitch Bend Depth', 'VCF',  'value',     { desc: 'Pitch bend to freq' });
map[45] = bp(45, 'VCF LFO Depth',        'VCF',  'value',     { desc: 'LFO modulation depth' });
map[46] = bp(46, 'VCF LFO Select',       'VCF',  'toggle',    { desc: '0=LFO1, 1=LFO2' });
map[47] = bp(47, 'VCF AT > LFO Depth',   'VCF',  'value',     { desc: 'Aftertouch to LFO' });
map[48] = bp(48, 'VCF MW > LFO Depth',   'VCF',  'value',     { desc: 'Mod wheel to LFO' });
map[49] = bp(49, 'VCF Key Tracking',     'VCF',  'value',     { desc: '0=none…255=full' });
map[50] = bp(50, 'VCF Env Polarity',     'VCF',  'toggle',    { desc: '0=Negative, 1=Positive' });
map[51] = bp(51, 'VCF 2 Pole Mode',      'VCF',  'toggle',    { desc: '0=4 Pole, 1=2 Pole' });
map[52] = bp(52, 'HPF Boost Enable',     'HPF',  'toggle',    { desc: '0=Off, 1=On' });

// Envelope 1 – VCA (53-61)
map[53] = bp(53, 'Env1 Attack',          'ENV1', 'time',      { desc: 'Scales 0–10s' });
map[54] = bp(54, 'Env1 Decay',           'ENV1', 'time',      { desc: 'Scales 0–10s' });
map[55] = bp(55, 'Env1 Sustain',         'ENV1', 'value',     { desc: '0=min…255=max' });
map[56] = bp(56, 'Env1 Release',         'ENV1', 'time',      { desc: 'Scales 0–10s' });
map[57] = bp(57, 'Env1 Trigger Mode',    'ENV1', 'enum',      { enumLabels: ENUM_ENV_TRIG });
map[58] = bp(58, 'Env1 Attack Curve',    'ENV1', 'value',     { desc: '0=linear…255=exp' });
map[59] = bp(59, 'Env1 Decay Curve',     'ENV1', 'value',     { desc: '0=linear…255=exp' });
map[60] = bp(60, 'Env1 Sustain Curve',   'ENV1', 'value',     { desc: '0=linear…255=exp' });
map[61] = bp(61, 'Env1 Release Curve',   'ENV1', 'value',     { desc: '0=linear…255=exp' });

// Envelope 2 – VCF (62-70)
map[62] = bp(62, 'Env2 Attack',          'ENV2', 'time',      { desc: 'Scales 0–10s' });
map[63] = bp(63, 'Env2 Decay',           'ENV2', 'time',      { desc: 'Scales 0–10s' });
map[64] = bp(64, 'Env2 Sustain',         'ENV2', 'value',     { desc: '0=min…255=max' });
map[65] = bp(65, 'Env2 Release',         'ENV2', 'time',      { desc: 'Scales 0–10s' });
map[66] = bp(66, 'Env2 Trigger Mode',    'ENV2', 'enum',      { enumLabels: ENUM_ENV_TRIG });
map[67] = bp(67, 'Env2 Attack Curve',    'ENV2', 'value',     { desc: '0=linear…255=exp' });
map[68] = bp(68, 'Env2 Decay Curve',     'ENV2', 'value',     { desc: '0=linear…255=exp' });
map[69] = bp(69, 'Env2 Sustain Curve',   'ENV2', 'value',     { desc: '0=linear…255=exp' });
map[70] = bp(70, 'Env2 Release Curve',   'ENV2', 'value',     { desc: '0=linear…255=exp' });

// Envelope 3 – Mod (71-79)
map[71] = bp(71, 'Env3 Attack',          'ENV3', 'time',      { desc: 'Scales 0–10s' });
map[72] = bp(72, 'Env3 Decay',           'ENV3', 'time',      { desc: 'Scales 0–10s' });
map[73] = bp(73, 'Env3 Sustain',         'ENV3', 'value',     { desc: '0=min…255=max' });
map[74] = bp(74, 'Env3 Release',         'ENV3', 'time',      { desc: 'Scales 0–10s' });
map[75] = bp(75, 'Env3 Trigger Mode',    'ENV3', 'enum',      { enumLabels: ENUM_ENV_TRIG });
map[76] = bp(76, 'Env3 Attack Curve',    'ENV3', 'value',     { desc: '0=linear…255=exp' });
map[77] = bp(77, 'Env3 Decay Curve',     'ENV3', 'value',     { desc: '0=linear…255=exp' });
map[78] = bp(78, 'Env3 Sustain Curve',   'ENV3', 'value',     { desc: '0=linear…255=exp' });
map[79] = bp(79, 'Env3 Release Curve',   'ENV3', 'value',     { desc: '0=linear…255=exp' });

export { map, bp };
