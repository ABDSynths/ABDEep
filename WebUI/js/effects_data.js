/**
 * @purpose Nombres de los tipos de efecto, derivados del CONTRATO compartido.
 * @purpose_en Effect type display names, derived from the shared contract.
 *
 * QUE CAMBIO Y POR QUE. Antes este fichero tenia una lista de 57 nombres escrita
 * a mano y DESALINEADA con la fabrica: enumeraba los ids 0..56 seguidos, de modo
 * que a partir del 7 la etiqueta no correspondia al efecto. Concreto: la web
 * llamaba "Ambience" a lo que es Hall, y la 22 (Deep Verb) no figuraba. No era un
 * detalle de texto: el desplegable del rack y el DSP tenian ids distintos para el
 * mismo efecto.
 *
 * La lista no podia quedarse bien a mano, porque hay TRES sitios que tienen que
 * saber el mismo numero (la fabrica C++, el contrato compartido y esta web), y
 * con tres copias a mano siempre gana la que se olvida de actualizar. Ahora hay
 * uno: `ABDSharedAssets/contracts/fx-effects.json`, cuyo `generatedFrom` es
 * justo `Source/DSP/FX/FXSlot_Factory.cpp`.
 *
 * DE DONDE SALE `window.FxEffectsContract`. De `fx_contract.gen.js`, que genera
 * `scripts/generate_fx_contract.mjs` a partir del contrato. No se importa aqui a
 * proposito: los `effects_*.js` son scripts CLASICOS, no ESM, asi que no pueden
 * hacer `import`, y el resource provider sirve el arbol crudo cuando no hay
 * bundle. El .gen es un fichero normal del arbol y por eso funciona igual en
 * los tres modos de servicio.
 *
 * PARA QUE NO VUELVA A PASAR: `WebUI/tests/fxContract.test.js` regenera el
 * contrato y lo compara con el .gen commiteado, asi que cambiar el contrato sin
 * regenerar rompe el build en vez de desincronizar la etiqueta en silencio.
 *
 * TRES COSAS QUE ESTA CAPA EXPONE, y por que las tres:
 *
 *   - `window.FxEffectsContract`  el contrato entero (lo que leen los tests y
 *                                 cualquier vista nueva que quiera familia,
 *                                 engine o numero de parametros).
 *   - `window.FX_TYPE_NAMES`      la lista por id. Se CONSERVA porque seis
 *                                 modulos la leen por indice y no por id, y
 *                                 cambiar eso aqui seria ruido en un cambio que
 *                                 ya toca bastante. Ahora se construye desde el
 *                                 contrato, asi que no puede quedar desfasada.
 *   - `window.fxTypeName(id)`     un lookup por id, para el codigo nuevo: el
 *                                 contrato no tiene huecos, asi que indexar por
 *                                 posicion es lo mismo, pero leer por id deja
 *                                 claro que la clave es el id.
 */

(function () {
  'use strict';

  const contract = typeof window !== 'undefined' ? window.FxEffectsContract : undefined;

  if (! contract) {
    // No se avisa todavia: `fx_contract.gen.js` se carga justo antes que este
    // fichero en `index.html`, y tambien hay tests que evaluan los modulos sueltos
    // sin el bootstrap. Lo que no se hace es dejar `FX_TYPE_NAMES` como un array
    // vacio silencioso, que es justo el fallo que hacia la lista antigua.
    return;
  }

  // Copia propia: la lista es el contrato indexado por id, y no queremos que
  // alguien la empuje sin querer. `Object.freeze` ademas convierte "que alguien
  // lo toque" de un bug silencioso en excepcion en produccion.
  const names = Object.freeze(contract.names.slice());

  window.FX_TYPE_NAMES = names;
  window.fxTypeName = function fxTypeName (id) {
    return Object.prototype.hasOwnProperty.call(contract.byId, id) ? contract.byId[id].name : undefined;
  };

  /**
   * Resuelve la ruta a la carátula fotográfica del modelo de hardware emulado.
   * Mapeo estricto 1:1 — si un efecto no tiene carátula propia, no se toma prestada de otro
   * y se utiliza el frontal genérico de rack de estudio (generic.webp).
   * @param {number|string} id - ID del efecto en el contrato
   * @returns {string} Ruta al asset .webp
   */
  window.getFxModelArtwork = function getFxModelArtwork(id) {
    const numId = Number(id);
    switch (numId) {
      case 39: return 'assets/fx/models/re201.webp';          // Space Echo
      case 17: return 'assets/fx/models/dimension_d.webp';    // Chorus-D
      case 36: return 'assets/fx/models/bbd_chorus.webp';     // BBD Chorus
      case 37: return 'assets/fx/models/solina_ensemble.webp';// Solina Ensemble
      case 16: return 'assets/fx/models/leslie_rotary.webp';  // Rotary Speaker
      case 49: return 'assets/fx/models/vocoder_svc350.webp'; // MB Vocoder
      case 2:  return 'assets/fx/models/plate_emt140.webp';   // Plate (EMT 140)
      case 28: return 'assets/fx/models/lexicon_224.webp';    // Vintage Reverb (Lexicon 224)
      case 53: return 'assets/fx/models/zita.webp';           // Zita Reverb
      case 11: return 'assets/fx/models/flanger.webp';        // Stereo Flanger
      case 9:  return 'assets/fx/models/mutron_biphase.webp'; // Stereo Phaser (Mu-Tron Bi-Phase)
      case 31: return 'assets/fx/models/fair_comp.webp';      // Fair Comp
      case 33: return 'assets/fx/models/drawmer_ds201.webp';  // Noise Gate (Drawmer DS201)
      case 30: return 'assets/fx/models/midas_eq.webp';       // Midas EQ
      case 8:  return 'assets/fx/models/mood_filter.webp';    // Mood Filter
      case 7:  return 'assets/fx/models/sansamp_psa1.webp';   // Rack Amp (Tech 21 SansAmp PSA-1)
      case 18: return 'assets/fx/models/spl_vitalizer.webp';  // Enhancer (SPL Vitalizer)
      case 19: return 'assets/fx/models/edison_imager.webp';  // Edison EX1 (Behringer Edison EX1+)
      case 29: case 35: return 'assets/fx/models/eventide_h910.webp'; // Dual Pitch / Vintage Pitch (Eventide H910/H949)
      case 38: return 'assets/fx/models/ring_modulator.webp'; // Ring Mod (Moog / Maestro)
      case 41: case 42: return 'assets/fx/models/shimmer_delay.webp'; // Shimmer / Granular Delay
      case 54: return 'assets/fx/models/nimbus.webp';         // Nimbus Cloud Reverb
      case 55: return 'assets/fx/models/bonsai.webp';         // Bonsai Pitch Delay
      case 56: return 'assets/fx/models/tree_monster.webp';   // Tree Monster Granular
      case 22: return 'assets/fx/models/tc_m3000.webp';       // Deep Verb (TC Electronic M3000)
      case 34: return 'assets/fx/models/decimator.webp';      // Decimator Delay / Bitcrusher
      case 43: return 'assets/fx/models/pattern_freeze.webp'; // Pattern Freeze / Stutter
      case 45: return 'assets/fx/models/spectral_delay.webp'; // Spectral Delay (FFT)
      case 52: return 'assets/fx/models/fdn_reverb.webp';     // FDN Reverb (Householder Matrix)
      case 58: return 'assets/fx/models/saturation.webp';     // Saturation
      case 13: return 'assets/fx/models/stereo_delay.webp';   // Delay (Stereo Delay)
      case 3:  return 'assets/fx/models/emt_250.webp';        // Rich Plate (EMT 250)
      case 40: return 'assets/fx/models/echoplex_ep3.webp';   // Tape Delay (Echoplex EP-3)
      case 21: return 'assets/fx/models/telray_delay.webp';   // T-Ray Delay (Tel-Ray Adineko)
      case 14: case 15: case 44: return 'assets/fx/models/tc_2290.webp'; // 3-Tap / 4-Tap / Ducking (TC 2290)
      case 1: case 4: case 26: case 27: return 'assets/fx/models/lexicon_480l.webp'; // Hall / Ambience / Chamber / Room (Lexicon 480L)
      case 5: case 6: return 'assets/fx/models/ams_rmx16.webp'; // Gated / Reverse (AMS RMX16)
      case 12: case 23: case 24: case 25: return 'assets/fx/models/yamaha_spx90.webp'; // Mod Delay Verb / Flang / Chorus / Delay Verb (Yamaha SPX90)
      case 10: return 'assets/fx/models/boss_ce1.webp';       // Stereo Chorus (Boss CE-1)
      case 20: return 'assets/fx/models/rhodes_panner.webp';  // Auto Pan / Tremolo (Rhodes Panner)
      case 60: return 'assets/fx/models/pultec_eq.webp';      // Shelf Filter (Pultec EQP-1A)
      case 32: case 50: case 51: return 'assets/fx/models/culture_vulture.webp'; // Multi-Band / Oversampled Dist / Wave Shaper (Culture Vulture)
      case 46: case 47: case 48: return 'assets/fx/models/bode_freq_shifter.webp'; // Freq Shifter / Reso / Combulator (Bode)
      default: return 'assets/fx/models/generic.webp';        // Frontal genérico de estudio
    }
  };
}());
