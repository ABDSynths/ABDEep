/**
 * @component fx-slot-knobs-table
 * @purpose Tabla por tipo de efecto derivada del contrato (`FxEffectsContract`),
 *          dimensiones de rejilla y metadatos de registro de cada hueco FX.
 * @classification UI Component Submodule
 */

(function () {
    'use strict';

    /** Mandos por hueco: techo del registro, no valor fijo de cada efecto. */
    const MANDOS_POR_HUECO = 12;
    const FILAS_MAX = 4;
    const COLUMNAS_MAX = 6;
    const HUECOS = [1, 2, 3, 4];

    /**
        De cuantos columnas va la rejilla de un tipo. NO es un numero fijo.

        Se piden como mucho `FILAS_MAX` filas, y de ahi el numero de columnas
        que hace falta para llenarlas. Con cinco mandos sale 3x2, con doce 4x3,
        y con cero NO hay rejilla.
    */
    function columnasDe(total) {
        if (total <= 0) {return 0;}
        const filas = Math.max(1, Math.ceil(total / FILAS_MAX));
        return Math.max(1, Math.min(COLUMNAS_MAX, Math.ceil(total / filas)));
    }

    /** El byte de `param1` de cada hueco, y el de `type` y `gain`. */
    const BYTE_PARAM1 = { 1: 167, 2: 180, 3: 193, 4: 206 };
    const BYTE_TYPE   = { 1: 166, 2: 179, 3: 192, 4: 205 };
    const BYTE_GAIN   = { 1: 218, 2: 219, 3: 220, 4: 221 };

    //--- La tabla por tipo de efecto ----------------------------------------

    let _tabla = null;

    /**
        `id -> fila` del contrato. LA TABLA: una fila por tipo de efecto, con el
        conteo VARIABLE de parametros que conecta y el resto sin conectar.
        Sin contrato no se cachea nada: se reintenta en la siguiente llamada.
    */
    function tablaPorTipo() {
        if (_tabla !== null) {return _tabla;}

        const contract = (typeof window !== 'undefined' && window.FxEffectsContract) || null;
        if (!contract || !Array.isArray(contract.effects)) {
            return new Map();
        }

        _tabla = new Map();

        for (const e of contract.effects.slice().sort((a, b) => a.id - b.id)) {
            const total = Math.max(0, Math.min(MANDOS_POR_HUECO, e.params | 0));

            _tabla.set(e.id, {
                id: e.id,
                nombre: e.name,
                familia: e.family || '',
                total,
                efecto: e,
                conectables: Array.from({ length: total }, (_, i) => i + 1),
                noConectables: total >= MANDOS_POR_HUECO
                    ? []
                    : Array.from({ length: MANDOS_POR_HUECO - total }, (_, i) => total + 1 + i)
            });
        }

        return _tabla;
    }

    /** La fila de un tipo, o `null` si el contrato no lo conoce. */
    function filaDeTipo(id) {return tablaPorTipo().get(id) || null;}

    /** El efecto de un id, o `null` si el contrato no lo conoce. */
    function efecto(id) {
        const fila = filaDeTipo(id);
        return fila ? fila.efecto : null;
    }

    /** El id de efecto que tiene este hueco ahora mismo, o `NaN`. */
    function idEfectoDelHueco(hueco) {
        const select = document.querySelector('.fx-type-select[data-slot="' + hueco + '"]');
        return select ? parseInt(select.value, 10) : NaN;
    }

    /**
        La fila del tipo de este hueco, o `null`.
        `null` NO es un bypass: es "no se sabe que hay puesto".
    */
    function filaDelHueco(hueco) {
        const id = idEfectoDelHueco(hueco);
        return Number.isFinite(id) ? filaDeTipo(id) : null;
    }

    /** Cuantos mandos CONECTA el efecto de este hueco. */
    function mandosDelHueco(hueco) {
        const fila = filaDelHueco(hueco);
        return fila ? fila.total : 0;
    }

    /** El nombre del efecto del hueco, para la cabecera de la rejilla. */
    function nombreDelHueco(hueco) {
        const fila = filaDelHueco(hueco);
        return fila ? fila.nombre : 'Bypass';
    }

    /** El `id` del parametro, que es lo que se escribe y lo que se enlaza. */
    function idParametro(hueco, mando) {
        return 'fx' + hueco + '_param' + mando;
    }

    window._fxSlotTableApi = {
        MANDOS_POR_HUECO,
        HUECOS,
        BYTE_PARAM1,
        columnasDe,
        filaDelHueco,
        nombreDelHueco,
        idEfectoDelHueco,
        idParametro
    };

    Object.defineProperty(window, 'FX_SLOT_BYTES', {
        get: () => ({ param1: { ...BYTE_PARAM1 }, type: { ...BYTE_TYPE }, gain: { ...BYTE_GAIN } }),
        configurable: true
    });

    window.FX_SLOT_KNOB_COUNT = MANDOS_POR_HUECO;
    window.fxSlotParamCount = mandosDelHueco;
    window.fxEffectById = efecto;
    window.fxEffectTable = filaDeTipo;
    window.fxSlotRow = filaDelHueco;
    window.fxNoConnectableCount = (hueco) => {
        const fila = filaDelHueco(hueco);
        return fila ? fila.noConectables.length : MANDOS_POR_HUECO;
    };
})();
