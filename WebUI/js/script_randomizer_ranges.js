/**
 * @purpose Musical parameter ranges for random patch generation.
 * Extracted from script_randomizer.js (B9d).
 */

export const MUSICAL_FX_TYPES = [0, 1, 2, 3, 4, 10, 11, 13, 14, 17, 18, 20, 22, 27, 30];

export function pickFx() {
    return MUSICAL_FX_TYPES[Math.floor(Math.random() * MUSICAL_FX_TYPES.length)] / 49.0;
}

export function buildMusicalRanges(type) {
    return {
        // OSCs: Garantizar al menos un oscilador activado
        'osc1_saw_enable': (type === 'bass' || type === 'lead' || Math.random() > 0.4) ? 1.0 : 0.0,
        'osc1_square_enable': Math.random() > 0.5 ? 1.0 : 0.0,
        'osc1_pwm_amount': 0.1 + Math.random() * 0.4,
        'osc1_pitch_mod': 0.0,
        'osc1_range': type === 'bass' ? 0.0 : (type === 'lead' || type === 'keys' ? 0.5 : Math.floor(Math.random() * 3) / 2.0),
        'osc1_pm_source': 0.0,
        'osc1_pwm_source': Math.random() > 0.5 ? 0.2 : 0.0,
        'osc1_pm_mode': 0.0,
        'osc1_lfo_aftertouch': Math.random() * 0.1,
        'osc1_lfo_modwheel': Math.random() * 0.1,
        'osc2_pitch': 0.5,
        'osc2_tone_mod': Math.random() * 0.4,
        'osc2_level': type === 'bass' ? 0.3 : 0.5 + Math.random() * 0.4,
        'osc2_pitch_mod': 0.0,
        'osc2_range': type === 'bass' ? 0.0 : 0.5,
        'osc2_pm_source': 0.0,
        'osc2_tpm_source': 0.0,
        'osc2_aftertouch_pitch': 0.0,
        'osc2_modwheel_pitch': Math.random() * 0.1,
        'osc_sync_enable': Math.random() > 0.85 ? 1.0 : 0.0,
        'noise_level': type === 'percussion' ? 0.3 : Math.random() * 0.05,

        // Portamento / Performance
        'global_portamento': type === 'lead' && Math.random() > 0.5 ? Math.random() * 0.2 : 0.0,
        'porta_mode': 0.0,
        'pitch_bend_up': 0.5,
        'pitch_bend_down': 0.5,

        // HPF / VCF
        'hpf_cutoff': 0.0,
        'hpf_boost_enable': 0.0,
        'vcf_cutoff': type === 'pad' ? 0.3 + Math.random() * 0.3 : 0.4 + Math.random() * 0.4,
        'vcf_resonance': Math.random() * 0.4,
        'vcf_env_depth': 0.3 + Math.random() * 0.4,
        'vcf_env_vel': 0.2 + Math.random() * 0.3,
        'vcf_pitch_bend': 0.5,
        'vcf_lfo_depth': Math.random() * 0.15,
        'vcf_lfo_select': 0.0,
        'vcf_aftertouch_lfo': Math.random() * 0.2,
        'vcf_modwheel_lfo': Math.random() * 0.2,
        'vcf_key_tracking': 0.3 + Math.random() * 0.4,
        'vcf_pole_mode': Math.random() > 0.5 ? 1.0 : 0.0,
        'vcf_env_polarity': 1.0,

        // VCA
        'vca_level': 0.8,
        'vca_mode': 0.0,
        'vca_env_depth': 1.0,
        'vca_vel_sens': 0.3 + Math.random() * 0.3,
        'vca_pan_spread': Math.random() * 0.3,

        // ENV 1
        'env1_attack': type === 'pad' ? 0.3 + Math.random() * 0.4 : (type === 'keys' || type === 'bass' ? 0.01 : Math.random() * 0.1),
        'env1_decay': 0.2 + Math.random() * 0.4,
        'env1_sustain': type === 'pad' || type === 'brass' ? 0.7 + Math.random() * 0.3 : (type === 'bass' ? 0.4 : 0.5),
        'env1_release': type === 'pad' ? 0.4 + Math.random() * 0.4 : 0.15 + Math.random() * 0.25,
        'env1_trigger_mode': 0.0,
        'env1_attack_curve': 0.5,
        'env1_decay_curve': 0.5,
        'env1_sustain_curve': 0.5,
        'env1_release_curve': 0.5,

        // ENV 2
        'env2_attack': type === 'pad' ? 0.2 + Math.random() * 0.4 : 0.01 + Math.random() * 0.1,
        'env2_decay': 0.2 + Math.random() * 0.5,
        'env2_sustain': type === 'pad' ? 0.4 + Math.random() * 0.4 : Math.random() * 0.5,
        'env2_release': 0.15 + Math.random() * 0.3,
        'env2_trigger_mode': 0.0,
        'env2_attack_curve': 0.5,
        'env2_decay_curve': 0.5,
        'env2_sustain_curve': 0.5,
        'env2_release_curve': 0.5,

        // ENV 3
        'env3_attack': 0.1,
        'env3_decay': 0.3,
        'env3_sustain': 0.5,
        'env3_release': 0.3,
        'env3_trigger_mode': 0.0,
        'env3_attack_curve': 0.5,
        'env3_decay_curve': 0.5,
        'env3_sustain_curve': 0.5,
        'env3_release_curve': 0.5,

        // LFOs
        'lfo1_rate': 0.1 + Math.random() * 0.3,
        'lfo1_delay': 0.0,
        'lfo1_shape': Math.random() > 0.3 ? 0.0 : 0.166,
        'lfo1_key_sync': 1.0,
        'lfo1_arp_sync': 0.0,
        'lfo1_mono_mode': 0.0,
        'lfo1_slew': 0.0,
        'lfo2_rate': 0.1 + Math.random() * 0.3,
        'lfo2_delay': 0.0,
        'lfo2_shape': 0.0,
        'lfo2_key_sync': 1.0,
        'lfo2_arp_sync': 0.0,
        'lfo2_mono_mode': 0.0,
        'lfo2_slew': 0.0,

        // Voice / Unison / Drift
        'note_priority': 1.0,
        'voice_mode': type === 'bass' || type === 'lead' ? (Math.random() > 0.5 ? 1.0 : 0.0) : 0.0,
        'trigger_mode': 0.0,
        'unison_detune': Math.random() * 0.25,
        'voice_drift': 0.1 + Math.random() * 0.2,
        'param_drift': 0.1,
        'drift_rate': 0.5,
        'porta_osc_bal': 0.5,
        'osc_key_reset': 0.0,

        // Arp/Seq/Chord disabled by default
        'arp_rate': 0.4,
        'arp_gate_time': 0.5,
        'arp_enable': 0.0,
        'arp_hold': 0.0,
        'arp_key_sync': 1.0,
        'arp_clock_divider': 0.0,
        'arp_mode': 0.0,
        'arp_swing': 0.0,
        'arp_octave': 0.0,
        'arp_pattern': 0.0,
        'seq_enable': 0.0,
        'seq_clock': 0.0,
        'seq_length': 0.0,
        'seq_swing': 0.0,
        'seq_key_loop': 0.0,
        'seq_slew_rate': 0.0,
        'chord_enable': 0.0,
        'poly_chord_enable': 0.0,

        // FX Globales Musicales
        'fx_routing': 0.0,
        'fx_mode': 0.0,
        'fx1_type': pickFx(),
        'fx1_gain': 0.3 + Math.random() * 0.3,
        'fx1_param1': 0.5,
        'fx1_param2': 0.5,
        'fx1_param3': 0.5,
        'fx2_type': 0.0,
        'fx2_gain': 0.0,
        'fx2_param1': 0.5,
        'fx2_param2': 0.5,
        'fx3_type': 0.0,
        'fx3_gain': 0.0,
        'fx3_param1': 0.5,
        'fx4_type': 0.0,
        'fx4_gain': 0.0,
        'fx4_param1': 0.5,
    };
}
