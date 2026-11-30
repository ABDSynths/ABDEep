// eslint-disable-next-line no-var
var Logger = globalThis.Logger || console;

/**
 * @purpose Generates musical random presets within safe bounds for the synthesizer.
 * @purpose_en Musical random patch generator.
 */

const PATCH_NAME_DICTIONARIES = {
    pad: {
        adjectives: ['Velvet', 'Solaris', 'Ether', 'Celestial', 'Starlight', 'Silk', 'Cosmic', 'Aurora', 'Deep', 'Astral', 'Nebula', 'Echoing'],
        nouns: ['Dusk', 'Pad', 'Sea', 'Horizon', 'Breath', 'Drift', 'Tides', 'Glow', 'Sphere', 'Swell', 'Mist', 'Warmth']
    },
    bass: {
        adjectives: ['Deep', 'Acid', 'Warm', 'Neon', 'Solid', 'Reso', 'Midnight', 'Titan', 'Fat', 'Punchy', 'Sub', 'Dark'],
        nouns: ['Sub', 'Bass', 'Low', 'Growl', 'Punch', 'Drive', 'Core', 'Drop', 'Thump', 'Mono', 'Floor', 'Beast']
    },
    lead: {
        adjectives: ['Sync', 'Laser', 'Neon', 'Solar', 'Vapor', 'Quantum', 'Super', 'Crimson', 'Golden', 'Hyper', 'Glitch', 'Blade'],
        nouns: ['Lead', 'Cut', 'Horizon', 'Flare', 'Shimmer', 'Saw', 'Sky', 'Runner', 'Edge', 'Beam', 'Hero', 'Spark']
    },
    brass: {
        adjectives: ['Jupiter', 'Warm', 'Analog', 'Matrix', 'Noble', 'Titan', 'Majestic', 'Vintage', 'Mighty', 'Royal', 'Bright', 'Sonic'],
        nouns: ['Horns', 'Brass', 'Fanfare', 'Poly', 'Section', 'Glory', 'Chord', 'Bite', 'Stab', 'Swell', 'Pulse', 'Power']
    },
    keys: {
        adjectives: ['Vintage', 'Glass', 'Warm', 'Chroma', 'Electric', 'Phase', 'Velvet', 'Bell', 'Crystal', 'Rhodes', 'Tine', 'Dream'],
        nouns: ['Keys', 'Tine', 'Clav', 'Wurly', 'Soul', 'Chime', 'Piano', 'Glow', 'Drop', 'Tone', 'Pluck', 'Bell']
    }
};

function generateMusicalPatchName(archetype) {
    const dict = PATCH_NAME_DICTIONARIES[archetype] || PATCH_NAME_DICTIONARIES.pad;
    const adj = dict.adjectives[Math.floor(Math.random() * dict.adjectives.length)];
    const noun = dict.nouns[Math.floor(Math.random() * dict.nouns.length)];
    let name = `${adj} ${noun}`;
    if (name.length > 16) {
        name = name.substring(0, 16);
    }
    return name;
}

document.addEventListener('DOMContentLoaded', () => {
    const randBtn = document.getElementById('random-preset-btn');
    if (!randBtn) { return; }

    randBtn.addEventListener('click', () => {
        Logger.log('[RandomGenerator] Generando patch aleatorio musical...');

        // 1. Elegir arquetipo musical según el selector #random-archetype-select o cualquiera si es 'any'
        const archetypeSelect = document.getElementById('random-archetype-select');
        const selectedValue = archetypeSelect ? archetypeSelect.value : 'any';
        const archetypes = ['pad', 'lead', 'bass', 'brass', 'keys'];
        const type = (selectedValue && archetypes.includes(selectedValue))
            ? selectedValue
            : archetypes[Math.floor(Math.random() * archetypes.length)];

        const musicalFxTypes = [0, 1, 2, 3, 4, 10, 11, 13, 14, 17, 18, 20, 22, 27, 30];
        const pickFx = () => musicalFxTypes[Math.floor(Math.random() * musicalFxTypes.length)] / 49.0;

        const musicalRanges = {
            // OSCs: Garantizar al menos un oscilador activado
            'osc1_saw_enable': (type === 'bass' || type === 'lead' || Math.random() > 0.4) ? 1.0 : 0.0,
            'osc1_square_enable': Math.random() > 0.5 ? 1.0 : 0.0,
            'osc1_pwm_amount': 0.1 + Math.random() * 0.4,
            'osc1_pitch_mod': 0.0, // Sin vibrato permanente por defecto; se controla por ModWheel/Aftertouch
            'osc1_range': type === 'bass' ? 0.0 : (type === 'lead' || type === 'keys' ? 0.5 : Math.floor(Math.random() * 3) / 2.0),
            'osc1_pm_source': 0.0, // LFO 1 (modulable por ModWheel/Aftertouch)
            'osc1_pwm_source': Math.random() > 0.5 ? 0.2 : 0.0,
            'osc1_pm_mode': 0.0,
            'osc1_lfo_aftertouch': Math.random() * 0.1,
            'osc1_lfo_modwheel': Math.random() * 0.1,
            'osc2_pitch': 0.5, // Octava fundamental estable por defecto
            'osc2_tone_mod': Math.random() * 0.4,
            'osc2_level': type === 'bass' ? 0.3 : 0.5 + Math.random() * 0.4,
            'osc2_pitch_mod': 0.0, // Sin vibrato permanente por defecto; se controla por ModWheel/Aftertouch
            'osc2_range': type === 'bass' ? 0.0 : 0.5,
            'osc2_pm_source': 0.0,
            'osc2_tpm_source': 0.0,
            'osc2_aftertouch_pitch': 0.0,
            'osc2_modwheel_pitch': Math.random() * 0.1,
            'osc_sync_enable': Math.random() > 0.85 ? 1.0 : 0.0,
            'noise_level': type === 'percussion' ? 0.3 : Math.random() * 0.05, // Ruido muy bajo

            // Portamento / Performance
            'global_portamento': type === 'lead' && Math.random() > 0.5 ? Math.random() * 0.2 : 0.0,
            'porta_mode': 0.0,
            'pitch_bend_up': 0.5,
            'pitch_bend_down': 0.5,

            // HPF / VCF (Filtro musical bien calibrado)
            'hpf_cutoff': 0.0, // HPF desactivado para no quitar graves
            'hpf_boost_enable': 0.0,
            'vcf_cutoff': type === 'pad' ? 0.3 + Math.random() * 0.3 : 0.4 + Math.random() * 0.4,
            'vcf_resonance': Math.random() * 0.4, // Resonancia moderada (evitar auto-oscilación chillona)
            'vcf_env_depth': 0.3 + Math.random() * 0.4,
            'vcf_env_vel': 0.2 + Math.random() * 0.3,
            'vcf_pitch_bend': 0.5,
            'vcf_lfo_depth': Math.random() * 0.15, // LFO sutil en filtro
            'vcf_lfo_select': 0.0,
            'vcf_aftertouch_lfo': Math.random() * 0.2,
            'vcf_modwheel_lfo': Math.random() * 0.2,
            'vcf_key_tracking': 0.3 + Math.random() * 0.4,
            'vcf_pole_mode': Math.random() > 0.5 ? 1.0 : 0.0,
            'vcf_env_polarity': 1.0,

            // VCA
            'vca_level': 0.8,
            'vca_mode': 0.0, // Siempre controlado por ENV 1 para evitar tonos continuos sin soltar
            'vca_env_depth': 1.0,
            'vca_vel_sens': 0.3 + Math.random() * 0.3,
            'vca_pan_spread': Math.random() * 0.3,

            // ENV 1 (VCA Envelope Musical)
            'env1_attack': type === 'pad' ? 0.3 + Math.random() * 0.4 : (type === 'keys' || type === 'bass' ? 0.01 : Math.random() * 0.1),
            'env1_decay': 0.2 + Math.random() * 0.4,
            'env1_sustain': type === 'pad' || type === 'brass' ? 0.7 + Math.random() * 0.3 : (type === 'bass' ? 0.4 : 0.5),
            'env1_release': type === 'pad' ? 0.4 + Math.random() * 0.4 : 0.15 + Math.random() * 0.25,
            'env1_trigger_mode': 0.0,
            'env1_attack_curve': 0.5,
            'env1_decay_curve': 0.5,
            'env1_sustain_curve': 0.5,
            'env1_release_curve': 0.5,

            // ENV 2 (VCF Envelope Musical)
            'env2_attack': type === 'pad' ? 0.2 + Math.random() * 0.4 : 0.01 + Math.random() * 0.1,
            'env2_decay': 0.2 + Math.random() * 0.5,
            'env2_sustain': type === 'pad' ? 0.4 + Math.random() * 0.4 : Math.random() * 0.5,
            'env2_release': 0.15 + Math.random() * 0.3,
            'env2_trigger_mode': 0.0,
            'env2_attack_curve': 0.5,
            'env2_decay_curve': 0.5,
            'env2_sustain_curve': 0.5,
            'env2_release_curve': 0.5,

            // ENV 3 (MOD)
            'env3_attack': 0.1,
            'env3_decay': 0.3,
            'env3_sustain': 0.5,
            'env3_release': 0.3,
            'env3_trigger_mode': 0.0,
            'env3_attack_curve': 0.5,
            'env3_decay_curve': 0.5,
            'env3_sustain_curve': 0.5,
            'env3_release_curve': 0.5,

            // LFOs (Velocidades musicales lentas/moderadas)
            'lfo1_rate': 0.1 + Math.random() * 0.3, // Evitar LFOs de 50Hz que suenan a FM/efectos de ciencia ficción
            'lfo1_delay': 0.0,
            'lfo1_shape': Math.random() > 0.3 ? 0.0 : 0.166, // Seno o Triángulo predominantemente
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

            // Desactivar Arp/Seq/Chord por defecto al generar un patch base aleatorio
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

        // MODULATION MATRIX: Máximo 2 ruteos moderados para mantener estabilidad musical
        const maxModSlots = (window.appMode === 'advanced') ? 32 : 8;
        for (let s = 1; s <= maxModSlots; s++) {
            const active = s <= 2 && Math.random() > 0.5;
            musicalRanges['mod_matrix_slot' + s + '_src'] = active ? 2 / 22.0 : 0.0;
            musicalRanges['mod_matrix_slot' + s + '_dest'] = active ? 17 / 129.0 : 0.0;
            musicalRanges['mod_matrix_slot' + s + '_depth'] = active ? 0.5 + Math.random() * 0.25 : 0.5;
        }

        const bridge = getBridge();
        if (bridge) {
            for (const paramId in musicalRanges) {
                bridge.setParameter(paramId, musicalRanges[paramId]);
                bridge.handleParameterChangeFromBackend(paramId, musicalRanges[paramId]);
            }
        }

        // Generar nombre semántico para el patch (máximo 16 caracteres ASCII)
        const patchName = generateMusicalPatchName(type);
        const bankLabel = 'RND: ' + type.toUpperCase();

        window.currentActivePatchIndex = -1;
        window.currentActivePatchName = patchName;
        window._currentPatchBankLabel = bankLabel;

        if (bridge && bridge.parameterCache) {
            bridge.parameterCache['patch_name'] = patchName;
        }
        if (window.deepmindState) {
            window.deepmindState.patch_name = patchName;
        }

        // Activar efecto de escritura en el LCD
        window._twText = patchName;
        window._twBank = bankLabel;
        Logger.log(`[RandomGenerator] Patch generado: "${patchName}" (${bankLabel})`);
    });
});

if (typeof window !== 'undefined') {
    window.generateMusicalPatchName = generateMusicalPatchName;
    window.PATCH_NAME_DICTIONARIES = PATCH_NAME_DICTIONARIES;
}
