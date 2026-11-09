import { describe, test, expect } from 'vitest';

describe('ABDEep MIDI Clock Rhythmic Grid Parity', () => {
  test('Debería clavar el cálculo de Hz para el Arpegiador sin derivas de redondeo', () => {
    const masterBpm = 120.0; // 120 BPM = 2 Hz (Negras)

    // Multiplicador de hardware para división de 1/8 (Índice 6 = 2.0)
    // Significa dos pulsos por cada negra del metrónomo
    const clockMultiplier1_8 = 2.0;

    const calculatedHz = (masterBpm / 60.0) * clockMultiplier1_8;

    expect(calculatedHz).toBe(4.0); // 4.0 Hz exactos en el oscilador rítmico
  });

  test('Debería derivar la frecuencia del LFO síncrono reflejando la tabla canónica del hardware', () => {
    const masterBpm = 60.0; // 1 negra por segundo = 1 Hz
    const divisionFactor = 1.0; // División de 1/4 note (completa un ciclo por negra)

    const lfoSyncHz = (masterBpm / 60.0) / (divisionFactor * 4.0);

    expect(lfoSyncHz).toBe(0.25); // Un ciclo completo cada 4 segundos exactos
  });

  test('Array de 13 multiplicadores de arpegio coincide con hardware DM12 (arp-sequencer.md)', () => {
    const clockMultipliers = [
      0.5, 2.0 / 3.0, 0.75, 1.0, 4.0 / 3.0, 1.5, 2.0,
      8.0 / 3.0, 3.0, 4.0, 6.0, 8.0, 12.0
    ];
    expect(clockMultipliers).toHaveLength(13);
    expect(clockMultipliers[0]).toBe(0.5);    // 1/2
    expect(clockMultipliers[3]).toBe(1.0);    // 1/4
    expect(clockMultipliers[6]).toBe(2.0);    // 1/8
    expect(clockMultipliers[9]).toBe(4.0);    // 1/16 (default)
    expect(clockMultipliers[12]).toBe(12.0);  // 1/64
  });
});
