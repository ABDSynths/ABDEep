import { describe, test, expect } from 'vitest';
import conversionSpec from '../js/conversion.gen.js';

describe('ABDEep Unified LFO Codec Parity', () => {
  function wireToDomain_JS(entry, raw) {
    const wireMax = entry.wireMax || 255;
    const r = raw <= wireMax ? raw : wireMax;
    const t = wireMax !== 0 ? r / wireMax : 0;
    const p0 = entry.curveP0 !== undefined ? entry.curveP0 : entry.curveParams[0];
    const p1 = entry.curveP1 !== undefined ? entry.curveP1 : entry.curveParams[1];
    return p0 * Math.exp(p1 * t);
  }

  test('Debería clavar las frecuencias límites de la ley física canónica del DeepMind 12', () => {
    // Simulación del codec de conversión autogenerado para el LFO 1 Rate
    const mockLfoEntry = {
      domainMin: 0.041,
      domainMax: 65.40,
      curve: 'Exp',
      curveP0: 0.041,
      curveP1: 7.374747
    };

    // 1. Verificación del extremo inferior (Byte 0 -> t = 0.0)
    const hzMin = wireToDomain_JS(mockLfoEntry, 0);
    expect(hzMin).toBeCloseTo(0.041, 4);

    // 2. Verificación del punto medio (Byte 128 -> t ≈ 0.5019)
    const hzMid = wireToDomain_JS(mockLfoEntry, 128);
    const expectedMidHz = 0.041 * Math.exp(7.374747 * (128 / 255));
    expect(hzMid).toBeCloseTo(expectedMidHz, 4); // ~1.65 Hz reales de vibrato musical

    // 3. Verificación del extremo superior (Byte 255 -> t = 1.0)
    const hzMax = wireToDomain_JS(mockLfoEntry, 255);
    expect(hzMax).toBeCloseTo(65.40, 2);
  });

  test('conversion.gen.js lfo1_rate y lfo2_rate cumplen con la ley canónica real en todos los puntos clave', () => {
    for (const id of ['lfo1_rate', 'lfo2_rate']) {
      const entry = conversionSpec.byId[id];
      expect(entry, `${id} debe existir en el registro de conversión`).toBeDefined();
      expect(entry.curve).toBe('exp');
      expect(entry.curveParams[0]).toBeCloseTo(0.041, 5);
      expect(entry.curveParams[1]).toBeCloseTo(7.374747, 5);
      expect(entry.domain[0]).toBeCloseTo(0.041, 5);
      expect(entry.domain[1]).toBeCloseTo(65.40, 1);

      // Byte 0 -> 0.041 Hz (24.4 segundos por ciclo)
      const hz0 = conversionSpec.wireToDomain(entry, 0);
      expect(hz0).toBeCloseTo(0.041, 4);

      // Byte 128 -> ~1.65 Hz (vibrato musical)
      const hz128 = conversionSpec.wireToDomain(entry, 128);
      const expectedMid = 0.041 * Math.exp(7.374747 * (128 / 255));
      expect(hz128).toBeCloseTo(expectedMid, 4);

      // Byte 255 -> ~65.40 Hz (audio-rate FM)
      const hz255 = conversionSpec.wireToDomain(entry, 255);
      expect(hz255).toBeCloseTo(65.40, 1);

      // Round-trip completo para los 256 bytes
      for (let raw = 0; raw <= 255; raw++) {
        const d = conversionSpec.wireToDomain(entry, raw);
        const back = conversionSpec.domainToWire(entry, d);
        expect(back).toBe(raw);
      }
    }
  });
});
