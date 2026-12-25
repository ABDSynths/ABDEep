/**
 * @file bridge-param-maps-params.js
 * @purpose Mapas de parámetros estáticos y funciones de conversión raw↔normalized para el DualMidiBridge.
 * Extraído de bridge-param-maps.js (B9d).
 */

// Mapa: paramId → byteOffset
const PARAM_TO_BYTE_OFFSET = {
    'lfo1_rate': 0, 'lfo1_delay': 1, 'lfo1_shape': 2, 'lfo1_key_sync': 3,
    'lfo1_arp_sync': 4, 'lfo1_mono_mode': 5, 'lfo1_slew': 6,
    'lfo2_rate': 7, 'lfo2_delay': 8, 'lfo2_shape': 9, 'lfo2_key_sync': 10,
    'lfo2_arp_sync': 11, 'lfo2_mono_mode': 12, 'lfo2_slew': 13,
    'osc1_range': 14, 'osc2_range': 15,
    'osc1_pwm_source': 16, 'osc2_pm_source': 32, 'osc2_tpm_source': 17,
    'osc1_square_enable': 18, 'osc1_saw_enable': 19, 'osc_sync_enable': 20,
    'osc1_pitch_mod': 21, 'osc1_pm_source': 22,
    'osc1_lfo_aftertouch': 23, 'osc1_lfo_modwheel': 24, 'osc1_pwm_amount': 25,
    'osc2_level': 26, 'osc2_pitch': 27, 'osc2_tone_mod': 28, 'osc2_pitch_mod': 29,
    'osc2_aftertouch_pitch': 30, 'osc2_modwheel_pitch': 31,
    'noise_level': 33,
    'global_portamento': 34, 'porta_mode': 35,
    'pitch_bend_up': 36, 'pitch_bend_down': 37, 'osc1_pm_mode': 38,
    'vcf_cutoff': 39, 'hpf_cutoff': 40, 'vcf_resonance': 41, 'vcf_env_depth': 42,
    'vcf_env_vel': 43, 'vcf_pitch_bend': 44, 'vcf_lfo_depth': 45,
    'vcf_lfo_select': 46, 'vcf_aftertouch_lfo': 47, 'vcf_modwheel_lfo': 48,
    'vcf_key_tracking': 49, 'vcf_env_polarity': 50, 'vcf_pole_mode': 51, 'hpf_boost_enable': 52,
    'env1_attack': 53, 'env1_decay': 54, 'env1_sustain': 55, 'env1_release': 56,
    'env1_trigger_mode': 57, 'env1_attack_curve': 58, 'env1_decay_curve': 59,
    'env1_sustain_curve': 60, 'env1_release_curve': 61,
    'env2_attack': 62, 'env2_decay': 63, 'env2_sustain': 64, 'env2_release': 65,
    'env2_trigger_mode': 66, 'env2_attack_curve': 67, 'env2_decay_curve': 68,
    'env2_sustain_curve': 69, 'env2_release_curve': 70,
    'env3_attack': 71, 'env3_decay': 72, 'env3_sustain': 73, 'env3_release': 74,
    'env3_trigger_mode': 75, 'env3_attack_curve': 76, 'env3_decay_curve': 77,
    'env3_sustain_curve': 78, 'env3_release_curve': 79,
    'vca_level': 80, 'vca_env_depth': 81, 'vca_vel_sens': 82, 'vca_pan_spread': 83,
    'note_priority': 84, 'voice_mode': 85, 'trigger_mode': 86,
    'unison_detune': 87, 'voice_drift': 88,
    'param_drift': 89, 'drift_rate': 90, 'porta_osc_bal': 91, 'osc_key_reset': 92,
    'mod_matrix_slot1_src': 93, 'mod_matrix_slot1_dest': 94, 'mod_matrix_slot1_depth': 95,
    'mod_matrix_slot2_src': 96, 'mod_matrix_slot2_dest': 97, 'mod_matrix_slot2_depth': 98,
    'mod_matrix_slot3_src': 99, 'mod_matrix_slot3_dest': 100, 'mod_matrix_slot3_depth': 101,
    'mod_matrix_slot4_src': 102, 'mod_matrix_slot4_dest': 103, 'mod_matrix_slot4_depth': 104,
    'mod_matrix_slot5_src': 105, 'mod_matrix_slot5_dest': 106, 'mod_matrix_slot5_depth': 107,
    'mod_matrix_slot6_src': 108, 'mod_matrix_slot6_dest': 109, 'mod_matrix_slot6_depth': 110,
    'mod_matrix_slot7_src': 111, 'mod_matrix_slot7_dest': 112, 'mod_matrix_slot7_depth': 113,
    'mod_matrix_slot8_src': 114, 'mod_matrix_slot8_dest': 115, 'mod_matrix_slot8_depth': 116,
    'seq_enable': 117, 'seq_clock': 118, 'seq_length': 119,
    'seq_swing': 120, 'seq_key_loop': 121, 'seq_slew_rate': 122,
    'seq_step_1': 123, 'seq_step_2': 124, 'seq_step_3': 125, 'seq_step_4': 126, 'seq_step_5': 127,
    'seq_step_6': 128, 'seq_step_7': 129, 'seq_step_8': 130, 'seq_step_9': 131, 'seq_step_10': 132,
    'seq_step_11': 133, 'seq_step_12': 134, 'seq_step_13': 135, 'seq_step_14': 136, 'seq_step_15': 137,
    'seq_step_16': 138, 'seq_step_17': 139, 'seq_step_18': 140, 'seq_step_19': 141, 'seq_step_20': 142,
    'seq_step_21': 143, 'seq_step_22': 144, 'seq_step_23': 145, 'seq_step_24': 146, 'seq_step_25': 147,
    'seq_step_26': 148, 'seq_step_27': 149, 'seq_step_28': 150, 'seq_step_29': 151, 'seq_step_30': 152,
    'seq_step_31': 153, 'seq_step_32': 154,
    'arp_enable': 155, 'poly_chord_enable': 301, 'chord_enable': 300, 'chord_type': 303, 'arp_mode': 156, 'arp_rate': 157, 'arp_clock_divider': 158,
    'arp_key_sync': 159, 'arp_gate_time': 160,
    'arp_hold': 161, 'arp_pattern': 162, 'arp_swing': 163, 'arp_octave': 164,
    'fx_routing': 165,
    'fx1_type': 166, 'fx1_param1': 167, 'fx1_param2': 168, 'fx1_param3': 169,
    'fx1_param4': 170, 'fx1_param5': 171, 'fx1_param6': 172, 'fx1_param7': 173,
    'fx1_param8': 174, 'fx1_param9': 175, 'fx1_param10': 176, 'fx1_param11': 177, 'fx1_param12': 178,
    'fx2_type': 179, 'fx2_param1': 180, 'fx2_param2': 181, 'fx2_param3': 182,
    'fx2_param4': 183, 'fx2_param5': 184, 'fx2_param6': 185, 'fx2_param7': 186,
    'fx2_param8': 187, 'fx2_param9': 188, 'fx2_param10': 189, 'fx2_param11': 190, 'fx2_param12': 191,
    'fx3_type': 192, 'fx3_param1': 193, 'fx3_param2': 194, 'fx3_param3': 195,
    'fx3_param4': 196, 'fx3_param5': 197, 'fx3_param6': 198, 'fx3_param7': 199,
    'fx3_param8': 200, 'fx3_param9': 201, 'fx3_param10': 202, 'fx3_param11': 203, 'fx3_param12': 204,
    'fx4_type': 205, 'fx4_param1': 206, 'fx4_param2': 207, 'fx4_param3': 208,
    'fx4_param4': 209, 'fx4_param5': 210, 'fx4_param6': 211, 'fx4_param7': 212,
    'fx4_param8': 213, 'fx4_param9': 214, 'fx4_param10': 215, 'fx4_param11': 216, 'fx4_param12': 217,
    'fx1_gain': 218, 'fx2_gain': 219, 'fx3_gain': 220, 'fx4_gain': 221,
    'fx_mode': 222,
    // Params del emulador sin byte físico en el preset DM12 (región 223-238
    // = nombre del patch real; 223-241 reservado). Se alojan en la región
    // virtual (>=300) del registro canónico — ver schemas/parameter-registry.json.
    'fx_feedback_gain': 304,
    'fx_send_level': 305,
    'vcf_model': 245,
    'vcf_moog_submode': 246,
    'vcf_korg_submode': 247,
    'vcf_voicing_mode': 306
};

// Mapa: paramId → MIDI CC
const PARAM_TO_CC = {
    'lfo1_rate': 16, 'lfo1_delay': 17,
    'osc1_pitch_mod': 20, 'osc1_pwm_amount': 21,
    'osc2_pitch_mod': 23, 'osc2_tone_mod': 24, 'osc2_pitch': 25, 'osc2_level': 26,
    'noise_level': 27,
    'global_portamento': 5,
    'vcf_cutoff': 29, 'vcf_resonance': 30, 'vcf_env_depth': 31,
    'vcf_lfo_depth': 33, 'vcf_key_tracking': 34, 'hpf_cutoff': 35,
    'vca_level': 36,
    'env1_attack': 37, 'env1_decay': 39, 'env1_sustain': 40, 'env1_release': 41,
    'env2_attack': 42, 'env2_decay': 43, 'env2_sustain': 44, 'env2_release': 45,
    'env3_attack': 46, 'env3_decay': 47, 'env3_sustain': 48, 'env3_release': 49,
    'unison_detune': 28,
    'arp_rate': 12, 'arp_gate_time': 13,
    'global_volume': 7,
    'global_tune': 81,
    'transpose': 82
};

// Mapa inverso: byteOffset → [paramId, ...]
function buildReverseMap() {
    const map = {};
    for (const paramId in PARAM_TO_BYTE_OFFSET) {
        if (PARAM_TO_BYTE_OFFSET.hasOwnProperty(paramId)) {
            const byteOff = PARAM_TO_BYTE_OFFSET[paramId];
            if (!map[byteOff]) { map[byteOff] = []; }
            if (map[byteOff].indexOf(paramId) === -1) {
                map[byteOff].push(paramId);
            }
        }
    }
    return map;
}

const BYTE_OFFSET_TO_PARAM_IDS = buildReverseMap();

function buildReverseCCMap() {
    const map = {};
    for (const paramId in PARAM_TO_CC) {
        if (PARAM_TO_CC.hasOwnProperty(paramId)) {
            map[PARAM_TO_CC[paramId]] = paramId;
        }
    }
    return map;
}

const CC_TO_PARAM = buildReverseCCMap();

const ADVANCED_TO_HW_FALLBACK = {
    36: 29, // Roland BBD Chorus → Chorus-D
    37: 28, // Solina Ensemble → Stereo Chorus
    38: 32, // Ring Modulator → Mood Filter
    39: 25, // Space Echo RE-201 → T-RayDelay
    40: 22, // Analog Tape Delay → Delay
    41: 27, // Shimmer Delay → ModDlyRev
    42: 23, // Granular Delay → 3Tap Delay
    43: 24, // Pattern Freeze → 4Tap Delay
    44: 22, // Ducking Delay → Delay
    45: 25, // Spectral Dly → T-RayDelay
    46: 33, // Freq Shifter → Dual Pitch
    47: 32, // HarmonicReso → Mood Filter
    48: 32, // Combulator → Mood Filter
    49: 15  // MB Vocoder → Enhancer
};

export {
    PARAM_TO_BYTE_OFFSET,
    PARAM_TO_CC,
    BYTE_OFFSET_TO_PARAM_IDS,
    CC_TO_PARAM,
    ADVANCED_TO_HW_FALLBACK
};
