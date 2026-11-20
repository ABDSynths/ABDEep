/**
 * @purpose Data (Part 2/2): Cache-to-byte mapping definitions for FX1-FX4 and Mod Matrix slots.
 * Loaded before edit_cache_mapper_data.js.
 */

(function() {
    window._CACHE_MAP_FX_MOD = [
        // ── FX1 Type + Params (bytes 166-178, gain=218) ──
        { byte: 166, param: 'fx1_type',             formula: 'fxType' },
        { byte: 167, param: 'fx1_param1' },
        { byte: 168, param: 'fx1_param2' },
        { byte: 169, param: 'fx1_param3' },
        { byte: 170, param: 'fx1_param4' },
        { byte: 171, param: 'fx1_param5' },
        { byte: 172, param: 'fx1_param6' },
        { byte: 173, param: 'fx1_param7' },
        { byte: 174, param: 'fx1_param8' },
        { byte: 175, param: 'fx1_param9' },
        { byte: 176, param: 'fx1_param10' },
        { byte: 177, param: 'fx1_param11' },
        { byte: 178, param: 'fx1_param12' },
        { byte: 218, param: 'fx1_gain' },

        // ── FX2 Type + Params (bytes 179-191, gain=219) ──
        { byte: 179, param: 'fx2_type',             formula: 'fxType' },
        { byte: 180, param: 'fx2_param1' },
        { byte: 181, param: 'fx2_param2' },
        { byte: 182, param: 'fx2_param3' },
        { byte: 183, param: 'fx2_param4' },
        { byte: 184, param: 'fx2_param5' },
        { byte: 185, param: 'fx2_param6' },
        { byte: 186, param: 'fx2_param7' },
        { byte: 187, param: 'fx2_param8' },
        { byte: 188, param: 'fx2_param9' },
        { byte: 189, param: 'fx2_param10' },
        { byte: 190, param: 'fx2_param11' },
        { byte: 191, param: 'fx2_param12' },
        { byte: 219, param: 'fx2_gain' },

        // ── FX3 Type + Params (bytes 192-204, gain=220) ──
        { byte: 192, param: 'fx3_type',             formula: 'fxType' },
        { byte: 193, param: 'fx3_param1' },
        { byte: 194, param: 'fx3_param2' },
        { byte: 195, param: 'fx3_param3' },
        { byte: 196, param: 'fx3_param4' },
        { byte: 197, param: 'fx3_param5' },
        { byte: 198, param: 'fx3_param6' },
        { byte: 199, param: 'fx3_param7' },
        { byte: 200, param: 'fx3_param8' },
        { byte: 201, param: 'fx3_param9' },
        { byte: 202, param: 'fx3_param10' },
        { byte: 203, param: 'fx3_param11' },
        { byte: 204, param: 'fx3_param12' },
        { byte: 220, param: 'fx3_gain' },

        // ── FX4 Type + Params (bytes 205-217, gain=221) ──
        { byte: 205, param: 'fx4_type',             formula: 'fxType' },
        { byte: 206, param: 'fx4_param1' },
        { byte: 207, param: 'fx4_param2' },
        { byte: 208, param: 'fx4_param3' },
        { byte: 209, param: 'fx4_param4' },
        { byte: 210, param: 'fx4_param5' },
        { byte: 211, param: 'fx4_param6' },
        { byte: 212, param: 'fx4_param7' },
        { byte: 213, param: 'fx4_param8' },
        { byte: 214, param: 'fx4_param9' },
        { byte: 215, param: 'fx4_param10' },
        { byte: 216, param: 'fx4_param11' },
        { byte: 217, param: 'fx4_param12' },
        { byte: 221, param: 'fx4_gain' },

        // ── MOD MATRIX Slot 1 (bytes 93-95) ──
        { byte: 93,  param: 'mod_matrix_slot1_src',     scale: 22 },
        { byte: 94,  param: 'mod_matrix_slot1_dest',    scale: 129 },
        { byte: 95,  param: 'mod_matrix_slot1_depth',   bipolar: true },

        // ── MOD MATRIX Slot 2 (bytes 96-98) ──
        { byte: 96,  param: 'mod_matrix_slot2_src',     scale: 22 },
        { byte: 97,  param: 'mod_matrix_slot2_dest',    scale: 129 },
        { byte: 98,  param: 'mod_matrix_slot2_depth',   bipolar: true },

        // ── MOD MATRIX Slot 3 (bytes 99-101) ──
        { byte: 99,  param: 'mod_matrix_slot3_src',     scale: 22 },
        { byte: 100, param: 'mod_matrix_slot3_dest',    scale: 129 },
        { byte: 101, param: 'mod_matrix_slot3_depth',   bipolar: true },

        // ── MOD MATRIX Slot 4 (bytes 102-104) ──
        { byte: 102, param: 'mod_matrix_slot4_src',     scale: 22 },
        { byte: 103, param: 'mod_matrix_slot4_dest',    scale: 129 },
        { byte: 104, param: 'mod_matrix_slot4_depth',   bipolar: true },

        // ── MOD MATRIX Slot 5 (bytes 105-107) ──
        // NOTE: Chord params (chord_enable, chord_type, etc.) are virtual (indices 300+)
        // and are NOT part of SysEx preset data. Do NOT map them here — they would
        // corrupt MOD MATRIX slots 5/6 which share these byte offsets.
        { byte: 105, param: 'mod_matrix_slot5_src',     scale: 22 },
        { byte: 106, param: 'mod_matrix_slot5_dest',    scale: 129 },
        { byte: 107, param: 'mod_matrix_slot5_depth',   bipolar: true },

        // ── MOD MATRIX Slot 6 (bytes 108-110) ──
        { byte: 108, param: 'mod_matrix_slot6_src',     scale: 22 },
        { byte: 109, param: 'mod_matrix_slot6_dest',    scale: 129 },
        { byte: 110, param: 'mod_matrix_slot6_depth',   bipolar: true },

        // ── MOD MATRIX Slot 7 (bytes 111-113) ──
        { byte: 111, param: 'mod_matrix_slot7_src',     scale: 22 },
        { byte: 112, param: 'mod_matrix_slot7_dest',    scale: 129 },
        { byte: 113, param: 'mod_matrix_slot7_depth',   bipolar: true },

        // ── MOD MATRIX Slot 8 (bytes 114-116) ──
        { byte: 114, param: 'mod_matrix_slot8_src',     scale: 22 },
        { byte: 115, param: 'mod_matrix_slot8_dest',    scale: 129 },
        { byte: 116, param: 'mod_matrix_slot8_depth',   bipolar: true },
    ];
})();
