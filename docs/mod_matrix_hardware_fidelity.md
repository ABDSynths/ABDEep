# La matriz de modulación del DeepMind 12: qué dice el hardware y qué decide el proyecto

> **Fecha:** 2026-11-09 · **Alcance:** Cierre de alineación hardware de la matriz de modulación y del códec contextual de FX (`PatchByteCodec.h` + `browser_mapper.js`)
> (núcleo común en `ABDSharedCode/SynthCore`).
> **Guards que lo verifican:** `WebUI/tests/modMatrixTables.test.js` (26 tests) y `WebUI/tests/modmatrix.test.js` (38 tests).

Este documento existe porque la matriz de modulación estaba descrita por **cuatro
sitios que no concuerdan entre sí** y nadie lo tenía noticed. Aquí queda la
medición, la decisión y lo que queda pendiente. Cuando se toque la matriz, este
fichero es lo que hay que actualizar junto al guard.

---

## 1. El arbitro: el hardware, medido

La regla que se adoptó: **ninguna de las tablas del repositorio es la verdad.**
La fuente de verdad es el comportamiento del equipo, y se mide sobre los
**1024 presets de fábrica** volcados del propio sintetizador
(`resources/hardware_dumps/2026-08-10/`, 8 bancos × 128 programas, commiteados).

Medición sobre los **8192 slots** de matriz (1024 presets × 8 buses), desempaquetando
el payload 7-a-8 igual que `WebUI/js/browser_packer.js` y leyendo los bytes
**93–116** (los que `schemas/parameter-registry.data.json` y
`docs/sysex_format.md` identifican como matriz de modulación):

| Dato | Valor medido | Lo que decía el repo |
|---|---|---|
| Mensajes leídos | 1024 presets, 8192 slots | — |
| Rango de **fuente** (byte 93+3n) | **0 – 19** (20 valores distintos) | `docs/` decía 0–22; la WebUI listaba 25 |
| Rango de **destino** (byte 94+3n) | **0 – 129** (115 valores distintos) | `docs/` decía 0–129 ✔ |
| **Profundidad** (byte 95+3n) | **0 – 255**, y el **128 aparece** (valor más frecuente) | bipolar con centro en 128 ✔ |

**Consecuencia:** la profundidad bipolar con centro en 128 que asume el código es
correcta y está confirmada por los datos de fábrica. Los rangos de fuente y
destino que exercise el hardware caben dentro de los que declara el contrato de
bytes. El manual (`resources/md/deepmind_fx_modmatrix.md`) habla de 24 fuentes y
132 destinos, pero el contrato de bytes (`docs/sysex_format.md`, la referencia NRPN
y el registro generado) va a 22 y 129, y el hardware nunca pide más de 19/129: el
manual va por delante de lo que al que el equipo llega en estos bancos. **Se sigue la
referencia del byte**, que es lo que el equipo acepta y acepta de vuelta.

> Nota de método: una primera medición dio "la profundidad nunca llega a 128" y un
> rango de fuentes/destinos recortado. Era un error del propio script de sondeo
> (enmascaraba el bit alto con `& 0x7F` al desempaquetar). Corregido contra el
> desempaquetador canónico del proyecto; la tabla de arriba es la buena.

## 2. Las cuatro descripciones y dónde discrepan

| # | Dónde | Qué dice |
|---|---|---|
| 1 | `Source/DSP/ModulationMatrix.h` (motor) | enum `ModSource` (23 códigos, 0–22) y `ModDestination` (con miembros explícitos en `0..89`, tope `kMaxDestinations = 90`), incluyendo curvas y tasas de envolvente (`36..55`), `kVcaEnvDepth` (`58`), `kUnisonDetune` (`64`), los 8 destinos FX en `74..81` y `kModDepth1..kModDepth8` (`82..89`) |
| 2 | `WebUI/js/modmatrix_data.js` (vista) | **23 fuentes (0–22)** y **130 destinos (0–129)**: síntesis en 0–69, `Mod 1..8 Depth` en 70–77, `FX 1..4 Param 1..12` en 78–125 y `FX 1..4 Level` en 126–129 |
| 3 | `WebUI/js/components/mod-matrix-canvas_data.js` (vista de grafos) | Delega perezosamente en `MOD_SOURCES` (0–22) y `FULL_MOD_DESTINATIONS` (0–129) con clasificación de colores sincronizada 1:1 |
| 4 | `docs/sysex_format.md` + `SynthEngine_Parameters.cpp` | bytes 93–116; fuente 0–22, destino 0–129, profundidad bipolar (centro 128); `mapHwSourceToModSource` y `mapHwDestToModDestination` alineados al byte real |

**La divergencia 2 vs 3 era la grave:** la vista de grafos pintaba nombres
distintos de los de la vista de lista, y situaba `Fx1` en un índice (233) donde el
byte no llega. Nadie lo detectó porque no había nada que lo comprobara.

**La divergencia 1 vs 4 era la más importante y ya está cerrada:** el motor castea el
byte crudo a su propio enum (`SynthEngine_Parameters.cpp`, `setRoute` con
`static_cast<ModDestination>`), así que **el número del enum es lo que suena** y no
queda más remedio que numerarlo con el manual. Ya lo está: `ModDestination` tiene
**46 entradas declaradas en 0..81 con tope kMaxDestinations = 82**, cubriendo síntesis,
arpegiador/secuenciador (71-72) y los ocho destinos FX en 74-81 (`Fx 1..4 Parameters` y
`Fx 1..4 Level`). Los destinos 0–89 (89 índices) los cubre el motor,
y la medición de este mismo run lo confirma contando los códigos que el enum
declara en vez de restar longitudes.

**Lo que sí se arregló en esta ronda es el bloque del bus de fx (74–81), que ya
no es una divergencia sino un caso cerrado.** El enum los numera con los códigos
del manual, la tabla del dato pone los mismos ocho nombres en esos ocho códigos, y
el motor los lee (`Fx N Level` mueve la ganancia del hueco muestra a muestra;
`Fx N Parameters` mueve los parámetros que el efecto declare modulables, y el
retardo declara el tiempo y los dos feedbacks). Antes eran doce entradas en
36–47 que nadie leía, más cuatro nombres inventados en la tabla (`Fx 1..4 Level`
en 129–132, tres de ellos por encima del tope del byte). El caso cerrado es
también el que **enseña el método**: cuando el motor y la tabla se numeran con el
manual, el desacuerdo desaparece sin necesitar una tabla de traducción. Ese mismo
método se aplicó después al resto del enum, que hoy cubre 0–132 completo.

**Y la última pieza la puso la capa de traducción (`conversionVersion: 2`).** Con
el motor y la tabla numerados por el manual, quedaba un cabo suelto en el puente:
los 16 bytes de `src`/`dest` (93–116) se decodificaban con el códec `value`
(`raw/255`) en vez de como selectores, así que un destino de código 129 llegaba a
la UI como `129/255 = 0,506` y **la mitad alta de la lista era inalcanzable** (y en
las fuentes solo se usaba el 8,6 % del recorrido: `round(0,0863 * 22) = 2` para el
código 22, con 20 de las 23 fuentes fuera de alcance). El ida y vuelta seguía
funcionando, así que ningún test de round-trip lo veía: era un defecto de
**mapeo**, no de pérdida de datos. Ahora el spec los declara `enum` con
`wireMax` 22/129, el `ENUM_BYTES` del puente los tiene, y el selector cubre 0..1
entero.

## 3. Decisiones tomadas en esta fase

1. **La tabla de la vista de grafos se deriva de la tabla del dato, por
   construcción.** `mod-matrix-canvas_data.js` ya no declara ningún literal de
   nombre: usa accesores perezosos (`modSrcShort`, `modDestShort`) que leen
   `MOD_SOURCES` / `FULL_MOD_DESTINATIONS`. No pueden volver a separarse. El
   orden de carga de `index.html` (la vista de grafos se carga antes) se
   respeta porque el acceso es perezoso, no al cargar.

2. **Los colores se quedan duplicados, a propósito, y atados por el guard.** El
   canvas no puede recibir `var(--accent-blue)` (`fillStyle` no resuelve variables
   CSS), así que la vista de grafos lleva hex y la lista lleva variables CSS. Son
   dos representaciones de la misma clasificación; el guard compara las dos
   **por categoría** en todos los índices, así que si una cambia y la otra no, falla.

3. **El hueco de categoría del destino 19 se arregla.** "Porta Time" (índice 19)
   caía entre dos rangos en `getDestCategoryColor`: la lista lo dejaba sin color y
   el grafo lo pintaba rosa. Ahora la tabla del dato lo incluye en el rango de
   osciladores (9–19) y las dos vistas coinciden.

4. **`modmatrix.test.js` deja de llevar su propia copia de las tablas.** Tenía una
   tercera copia literal (y una cuarta reconstrucción de `FULL_MOD_DESTINATIONS`);
   además afirmaba `MOD_SOURCES.length === 25`, un número que no sale de ningún
   sitio. Ahora carga el fichero real, de modo que sus 39 tests verifican el
   código de la página contra la tabla de la página. Su aserción de longitud se
   deriva del contrato de bytes (cubre 0–22) en vez del 25 inventado.

5. **El desacuerdo motor↔manual se AVISA, no se arregla aquí.** El guard imprime
   en cada corrida cuántos destinos del byte no cubre el enum (hoy 86, del 44 al
   129) y cuántos de los primeros 44 coinciden con la tabla del manual (hoy 1).
   No es un fallo del guard: es una carencia real que arregla la **Fase 5** (la
   capa de traducción), y su número queda escrito para que la Fase 5 parta de un
   dato medido en vez de descubrirlo.

## 4. Cierre de paridad motor ↔ byte hardware (2026-11-09)

1. **Eliminación de las 2 fuentes inexistentes (`Expression` en 6 y `Note Off Vel` en 14) y de los 3 destinos `"Fine Pitch"` inexistentes (`10, 12, 14`):**
   - En `WebUI/js/modmatrix_data.js`, `WebUI/js/components/mod-matrix-canvas_data.js` y `Source/DSP/SynthEngine_Parameters.cpp`:
     - `MOD_SOURCES` tiene exactamente **23 entradas (`0..22`)**: `6 = LFO 1`, `7 = LFO 2`, `8 = Env 1`, `9 = Env 2`, `10 = Env 3`, `11 = Note Num`, `12 = Note Vel`, `13 = Ctrl Seq`, `14..17 = LFO Uni/Fade`, `18..19 = Voice/Uni Voice`, `20..22 = CC X/Y/Z`.
     - `FULL_MOD_DESTINATIONS` tiene exactamente **130 entradas (`0..129`)**:
       - `0`: `None`
       - `1..8`: `LFO1 Rate..Shape (1..4)`, `LFO2 Rate..Shape (5..8)`
       - `9..16`: `OSC 1+2 Pitch (9)`, `OSC 1 Pitch (10)`, `OSC 2 Pitch (11)`, `OSC 1 PM Dep (12)`, `PWM Depth (13)`, `TMod Depth (14)`, `OSC 2 PM Dep (15)`, `Porta Time (16)`
       - `17..20`: `VCF Freq (17)`, `VCF Res (18)`, `VCF Env (19)`, `VCF LFO (20)`
       - `21..55`: `Env Rates (21)`, `All Attack..Rel (22..25)`, `Env1..3 Rates (26..28)`, `Env1..3 Curves (29..31)`, `Env1..3 Attack/Decay/Sus/Rel + Curves (32..55)`
       - `56..60`: `VCA All (56)`, `VCA Active (57)`, `VCA EnvDep (58)`, `Pan Spread (59)`, `VCA Pan (60)`
       - `61..69`: `OSC2 Lvl (61)`, `Noise Lvl (62)`, `HP Freq (63)`, `Uni Detune (64)`, `OSC Drift (65)`, `Param Drift (66)`, `Drift Rate (67)`, `Arp Gate (68)`, `Seq Slew (69)`
       - `70..77`: `Mod 1..8 Depth (70..77)`
       - `78..125`: `FX 1..4 Param 1..12 (78..89, 90..101, 102..113, 114..125)`
       - `126..129`: `FX 1..4 Level (126..129)`
2. **Soporte DSP de destinos compuestos y meta-modulación en `ModulationMatrix.cpp`, `SynthVoice_Pitch.cpp`, `SynthVoice_Filter.cpp`, `SynthVoice_VCA.cpp` y `SynthVoice_Process.cpp`:**
   - `hwSrc 16` (`LFO 1 (Fade)`) y `hwSrc 17` (`LFO 2 (Fade)`) exponen la ganancia de rampa de fade-in (`LfoAnalog::getFadeGain()`, `0.0 -> 1.0`).
   - `hwSrc 19` (`Uni Voice`) y `hwSrc 20..22` (`CC X 115`, `CC Y 116`, `CC Z 117`) están cableados en `SynthEngine_MIDI.cpp` y `SynthEngine.cpp`.
   - `hwDest 9` (`OSC 1+2 Pitch`) se mapea a `ModDestination::kOscBothPitch` y modula simultáneamente OSC 1 y OSC 2; `hwDest 10` (`OSC 1 Pitch`) modula exclusivamente OSC 1.
   - `hwDest 12` (`OSC 1 PM Dep`), `hwDest 15` (`OSC 2 PM Dep`), `hwDest 16` (`Porta Time`) y `hwDest 64` (`Uni Detune`) modulan sus respectivos parámetros en `SynthVoice_Pitch.cpp`.
   - `hwDest 17` (`VCF Freq`) aplica la pendiente medida en HIL (`vcfCutoffMod * 0.83f` en unidades de fader OTA).
   - `hwDest 21..31` (`Env Rates`, `All Attack..Rel`, `Env1..3 Rates`, `Env1..3 Curves`) y `36..39`, `44..47`, `52..55` (curvas individuales de Env 1..3) tienen miembros explícitos en `ModDestination` (`36..62`) sin colisión con `21..31` (`kLfo2Rate..kEnv2Release`).
   - `hwDest 58` (`VCA EnvDep`) modula `effectiveVcaEnvDepth` en `SynthVoice_VCA.cpp`.
   - `hwDest 70..77` (`Mod 1..8 Depth`) se mapean a `ModDestination::kModDepth1..kModDepth8` (`82..89`) y modulan dinámicamente la profundidad efectiva de los slots `1..8` dentro de `ModulationMatrix::getModulationValue` (con guardia `isMetaDest` anti-recursión).
3. **Normalización contextual de los 35 efectos del DeepMind 12 (`PatchByteCodec.h` y `browser_mapper.js`):**
   - Los bytes `167..217` (12 parámetros × 4 slots) se normalizan usando `fxParamHardwareMax(fxType, paramIndex)` según el ID real `1..35` de `FXSlot_Factory.cpp` (`RackAmp = 7`, `MoodFilter = 8`, `Phaser = 9`, `Chorus = 10`, `Flanger = 11`, `ModDlyRev = 12`, `Delay = 13`, `3TapDelay = 14`, `4TapDelay = 15`, `RotarySpkr = 16`, `Chorus-D = 17`, `Enhancer = 18`, `EdisonEX1 = 19`, `AutoPan = 20`, `T-RayDelay = 21`, `tcDeepRvrb = 22`, `FlangVerb = 23`, `ChorusVerb = 24`, `DelayVerb = 25`, `ChamberRev = 26`, `RoomRev = 27`, `VintageRev = 28`, `DualPitch = 29`, `MidasEQ = 30`, `FairComp = 31`, `MulBndDist = 32`, `NoiseGate = 33`, `DecimDelay = 34`, `VintagePitch = 35`).
   - Los taps de ganancia inactivos en modos en serie (`!isHardwareSlotGainActive(fxRouting, slot)` en `FXEngine.cpp`) se fuerzan a `1.0f` para que los presets con `fx1_gain = 0` en `M-1` (`Blue Dolphin BC`, `Chord Play RD`, `Robbie2 RBr`) pasen señal íntegra hacia el siguiente slot.
4. **Asignación multi-voz sin auto-robo (`SynthEngine_MIDI.cpp`):**
   - En modos con `voicesPerNote > 1` (`Unison 2..12`, `Mono 2..6`), `triggerNote` y `triggerChordForRoot` liberan las voces previas de la misma nota antes del bucle y consultan `findFreeVoice(-1)` para asignar `voicesPerNote` voces distintas en vez de re-disparar `voices[0]`.

## 5. Cómo volver a verificarlo

```bash
cd ABDEep
npx vitest run WebUI/tests/modMatrixTables.test.js WebUI/tests/modmatrix.test.js
npx vitest run                                          # suite completa (131 archivos, 5145 tests)
```

El guard lee los dumps de fábrica commiteados, así que corre **sin hardware**
conectado y es reproducible en CI.
