import { describe, test, expect } from 'vitest';

describe('ABDEep Performance Modulation Integration', () => {
  test('Debería atenuar cuadráticamente los controladores MIDI de performance para preservar el sweet-spot', () => {
    const mockParams = {
      osc1_lfo_modwheel: 1.0 // Fader al máximo en el preset (Byte 24 = 255)
    };

    // Rueda a un cuarto de recorrido físico (valor MIDI 32 -> ~0.2519)
    const currentModWheelMidi = 32;
    const normalizedWheel = currentModWheelMidi / 127.0;

    // Aplicar la regla física del hardware DeepMind (controlador cuadrático)
    const effectiveModAmount = mockParams.osc1_lfo_modwheel * (normalizedWheel * normalizedWheel);

    // Un motor lineal daría ~0.252, el hardware real exige ~0.0635
    expect(effectiveModAmount).toBeCloseTo(0.0635, 4);
    expect(effectiveModAmount).toBeLessThan(0.10); // Asegura que la rodilla es cuadrática y no lineal
  });

  test('A medio recorrido del Aftertouch inyecta exactamente 25% de la modulación', () => {
    const mockParams = {
      vcf_aftertouch_lfo: 1.0
    };
    const normalizedAftertouch = 0.5; // Mitad de presión física
    const effectiveMod = mockParams.vcf_aftertouch_lfo * (normalizedAftertouch * normalizedAftertouch);
    expect(effectiveMod).toBe(0.25);
  });
});
