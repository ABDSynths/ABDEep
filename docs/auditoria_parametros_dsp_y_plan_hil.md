# Auditoría Integral de Parámetros, Matriz, Curvas DSP y Plan HIL (ABDEep vs DeepMind 12)

> [!CAUTION]
> **Hallazgo Crítico #1 — Colisión masiva de índices `21..31` en `ModDestination`:** Al igual que ocurría con `static_cast<ModDestination>(9)` en el pitch de `B016`, [SynthEngine_Parameters.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine_Parameters.cpp#L583-L604) y [SynthVoice_Process.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Process.cpp#L144-L186) usan `static_cast<ModDestination>(21..31)` asumiendo códigos de hardware separados, pero en [`ModDestination`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/ModulationMatrix.h#L47-L108) los valores `21..31` ya están ocupados por `kLfo2Rate..kEnv2Release`. Esto contamina **614 rutas activas** en los 1.024 presets de fábrica.

---

## 1. Estado Base de Pruebas y Registro

| Batería | Estado | Detalle |
|:---|:---|:---|
| Sincronía de Registro (`registry_generator.js --check`) | **OK (4/4)** | [parameter-conversion.json](file:///d:/desarrollos/ABDSynths/ABDEep/schemas/parameter-conversion.json), [ParameterRegistry.gen.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/Core/ParameterRegistry.gen.cpp) y [registry.gen.js](file:///d:/desarrollos/ABDSynths/ABDEep/WebUI/js/registry.gen.js) sincronizados. |
| WebUI (`Vitest`) | **PASS (100%)** | `131` suites, `5.145` aserciones en verde. |
| Motor C++ (`ABDEep_UnitTests.exe`) | **199 / 200 suites** | `1.119.889` aserciones OK; **1 fallo preexistente** en [SynthEngineUnitTests_ArpSeq.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/Tools/UnitTests/SynthEngineUnitTests_ArpSeq.cpp#L718) (`SONIDO: el 72 se oye`, suelo medido `0.0651` vs umbral `0.0789` / `20%` del pico `0.3946`). |
| Escaneo Empírico de Fábrica (`A..H`) | **1.024 presets** | **4.496 rutas activas** de matriz auditadas en [audit_factory_banks.py](file:///d:/desarrollos/ABDSynths/ABDEep/scratch/audit_factory_banks.py). |

---

## 2. Matriz de Modulación: Colisiones, Destinos Rotos y Fuentes Incompletas

```mermaid
flowchart LR
    HW["Byte Destino HW (0..129)"] --> MAP["mapHwDestToModDestination()"]
    MAP -->|"Colisión 21..31"| ENUM["ModDestination (enum 0..81)"]
    LFO2["hwDest 5..7 (LFO2 Rate/Delay/Slew)"] -->|"21..23"| ENUM
    ENV12["hwDest 32..35, 40..43 (Env1/2 ADSR)"] -->|"24..31"| ENUM
    ENUM -->|"Lectura cruzada"| VOICE["SynthVoice_Process.cpp (cast 21..31)"]
```

### 2.1 Tabla de Colisiones Activas en `ModDestination` (`21..31`)

En [`ModDestination`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/ModulationMatrix.h#L69-L83), los miembros secuenciales valen:
`kLfo2Rate=21`, `kLfo2Delay=22`, `kLfo2Slew=23`, `kEnv1Attack=24`, `kEnv1Decay=25`, `kEnv1Sustain=26`, `kEnv1Release=27`, `kEnv2Attack=28`, `kEnv2Decay=29`, `kEnv2Sustain=30`, `kEnv2Release=31`.

Al leer y escribir con `static_cast<ModDestination>(21..31)` en [SynthEngine_Parameters.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine_Parameters.cpp#L583-L604) y [SynthVoice_Process.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Process.cpp#L144-L186), se producen **11 cruces parásitos directos**:

| Índice Interno | Miembro Real del Enum (`hwDest` legítimo) | Uso Fantasma con `static_cast` (`hwDest` en colisión) | Rutas Afectadas en Fábrica (`A..H`) | Efecto Parásito en Audio |
|---:|:---|:---|---:|:---|
| `21` | `kLfo2Rate` (`hwDest 5`: 203 rutas) | `All Env Rates` (`hwDest 21`: 21 rutas) | **224** | Modular `LFO2 Rate` acelera/frena las **3 envolventes** (`allEnvRatesMod`), y `All Env Rates` altera `LFO2 Rate` por $2^{4x}$. |
| `22` | `kLfo2Delay` (`hwDest 6`: 8 rutas) | Lectura de `All Attack` (`hwDest 22`: 93 rutas, escrito en `kEnv1Attack`!) | **101** | `hwDest 22` solo afecta a `Env1` (ignora `Env2/Env3`), y modular `LFO2 Delay` altera el ataque de las 3 envolventes. |
| `23` | `kLfo2Slew` (`hwDest 7`: 3 rutas) | Lectura de `All Decay` (`hwDest 23`: 72 rutas, escrito en `kEnv1Decay`!) | **75** | `hwDest 23` ignora `Env2/Env3`, y modular `LFO2 Slew` altera el decay de las 3 envolventes. |
| `24` | `kEnv1Attack` (`hwDest 32`: 14 rutas) | Lectura de `All Sustain` (`hwDest 24`: 13 rutas, escrito en `kEnv1Sustain`!) | **27** | Modular `Env1 Attack` desplaza el **nivel de Sustain de las 3 envolventes** (`allSusMod`). |
| `25` | `kEnv1Decay` (`hwDest 33`: 18 rutas) | Lectura de `All Release` (`hwDest 25`: 42 rutas, escrito en `kEnv1Release`!) | **60** | Modular `Env1 Decay` altera el **Release de las 3 envolventes** (`allRelMod`). |
| `26` | `kEnv1Sustain` (`hwDest 34`: 19 rutas) | `Env1 Rates` (`hwDest 26`: 1 ruta) | **20** | Modular `Env1 Sustain` escala los tiempos de `Env1` (`env1RatesMod`), y `All Sus` (`hwDest 24`, que escribe en `26`) también los escala. |
| `27` | `kEnv1Release` (`hwDest 35`: 40 rutas) | `Env2 Rates` (`hwDest 27`: 54 rutas, ej. `A007 Robbie2`) | **94** | Modular `Env2 Rates` cambia el release del VCA (`Env1`), y modular `Env1 Release` cambia la velocidad de `Env2` (filtro). |
| `28` | `kEnv2Attack` (`hwDest 40`: 15 rutas) | `Env3 Rates` (`hwDest 28`: 24 rutas) | **39** | Cruce directo entre `Env2 Attack` y `Env3 Rates`. |
| `29` | `kEnv2Decay` (`hwDest 41`: 56 rutas) | `Env1 Curves` (`hwDest 29`: 15 rutas) | **71** | Modular `Env2 Decay` deforma las 4 curvas de `Env1` (`VCA`). |
| `30` | `kEnv2Sustain` (`hwDest 42`: 32 rutas) | `Env2 Curves` (`hwDest 30`: 0 rutas) | **32** | Modular `Env2 Sustain` deforma las 4 curvas de `Env2` (`VCF`). |
| `31` | `kEnv2Release` (`hwDest 43`: 8 rutas) | `Env3 Curves` (`hwDest 31`: 0 rutas) | **8** | Modular `Env2 Release` deforma las 4 curvas de `Env3`. |

*(Nota: Las curvas individuales `36..39`, `44..47`, `52..55` caen en el hueco sin nombre `36..70` por debajo de `kMaxDestinations = 82`, por lo que no colisionaron, pero deben declararse explícitamente en `enum class ModDestination` respetando las posiciones `74..81` verificadas por [FXUnitTests_ModMatrix.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/FX/FXUnitTests_ModMatrix.cpp#L65-L72)).*

### 2.2 Destinos de Hardware Desconectados o Incompletos (`hwDest 0..129`)

| `hwDest` | Nombre en Hardware | Rutas en Fábrica (`A..H`) | Estado Actual en C++ | Acción Requerida |
|---:|:---|---:|:---|:---|
| `9` | `OSC 1+2 Pitch` | **43** | Mapea a `kOsc1Pitch` ([SynthEngine_Parameters.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine_Parameters.cpp#L564)); tras aislar `kOsc1Pitch` en [SynthVoice_Pitch.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Pitch.cpp#L104), **no mueve `OSC2`**. | Añadir `kOscBothPitch` y sumarlo tanto a `osc1PitchMod` como a `osc2PitchMod`. |
| `12`, `15` | `OSC 1 PM Dep`, `OSC 2 PM Dep` | **49** + **16** (**65**) | Caen en `default -> kNone` (ej. `A008 Outer Rim` usa `dst=12, dep=+127`!). | Añadir `kOsc1PmDepth` y `kOsc2PmDepth` y sumarlos a `params.osc1PitchMod` / `params.osc2PitchMod` en [`computeVoiceFrequencies`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Pitch.cpp#L140-L157). |
| `64` | `Uni Detune` | **134** | `kNone` (ej. `A003 Rich Rises`, `A010 TensionBass`). | Añadir `kUnisonDetune` y modular el detune por voz en unísono. |
| `70..77` | `Mod 1..8 Depth` (Meta-modulación) | **237** | `kNone` (`dst 70`: 96 rutas, `dst 71`: 50, `dst 74`: 29, `dst 72`: 21, `dst 75`: 20, `dst 73`: 18...). | Soportar modulación de profundidad por slot (`effectiveAmount[i] = baseAmount[i] + modDepth[i]`) antes o durante la evaluación de los 8 slots. |
| `78..125` | `FX 1..4 Param 1..12` | **295** | Los 12 códigos de cada slot colapsan a un único `kFxNParameters` ([SynthEngine_Parameters.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine_Parameters.cpp#L673-L680)) que mueve solo los 2-3 parámetros fijos de `getModulationParams()`, **no el parámetro `1..12` elegido por el preset** (ej. `A000 Blue Dolphin` apunta a `dst 115` y `dst 119`). | Enrutar `hwDest 78..125` específicamente al `(slot, paramIdx)` indicado (`slot = (d - 78) / 12`, `paramIdx = (d - 78) % 12`). |
| `58` | `VCA EnvDep` | **13** | `kNone` (ej. `A002 Heaven Pad` usa `src=13 -> dst=58, dep=+100`!). | Añadir `kVcaEnvDepth` en [SynthVoice_VCA.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_VCA.cpp#L14). |
| `56` vs `57` | `VCA All` vs `VCA Active` | **60** + **41** | Ambos mapean idéntico a `kAmpLevel` (`gain *= clamp(1 + mod, 0, 2)`). | Verificar en hardware la diferencia exacta (atenuación/apertura sin envolvente vs escalado de voces activas). |
| `16` | `Porta Time` | **5** | `kNone`. | Añadir `kPortaTime` escalando `portamentoTime`. |
| `65..67` | `OSC Drift`, `Param Drift`, `Drift Rate` | **4** | `kNone`. | Conectar a `driftEngine` por voz. |
| `4`, `8` | `LFO1 Shape`, `LFO2 Shape` | **0** | `kNone`. | Conectar desplazamiento discreto de `Shape` (`0..6`). |

### 2.3 Fuentes de Modulación (`hwSrc 0..22`) con Deficiencias

1. **`CC X (115)`, `CC Y (116)`, `CC Z (117)` (`hwSrc 20..22`)**: Declaradas en [`ModSource`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/ModulationMatrix.h#L36-L38) y mapeadas en [SynthEngine_Parameters.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine_Parameters.cpp#L533-L535), pero el manejador MIDI en [SynthEngine.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine.cpp#L342-L383) **nunca captura `ccNum == 115, 116, 117`**, quedando siempre en `0.0f`.
2. **`LFO 1/2` (`hwSrc 6/7`), `LFO 1/2 Unipolar` (`hwSrc 8/9`) y `LFO 1/2 (Fade)` (`hwSrc 16/17`)**:
   - En [LfoAnalog.cpp](file:///d:/desarrollos/ABDSynths/ABDShared/Code/SynthCore/LfoAnalog.cpp#L233-L242), `nextSample()` devuelve `rawOutput * fadeGain` (con fade-in aplicado siempre), mientras que `getUnipolar()` usa `lastOutput` (**sin** `fadeGain`).
   - En [SynthEngine_Parameters.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine_Parameters.cpp#L525-L528), `hwSrc 16/17` mapean exactamente igual que `hwSrc 6/7`. En el hardware DeepMind 12, `LFO 1` (`src 6`) es la onda continua **sin fade** y `LFO 1 (Fade)` (`src 16`) es la onda **con rampa de `LFO Delay`** (a confirmar en Tanda HIL #3).
3. **`Uni Voice` (`hwSrc 19`, 50 rutas en `src 15=Voice` vs `src 19=Uni Voice`)**: Mapea a `kVoiceNumber` (`voiceIndex / 11.0f`), pero en modos `Unison-2/3/4/6/12` debe repartirse sobre el índice dentro del stack de unísono (`unisonIdx / (voicesPerNote - 1)`), no sobre el número de tarjeta física `0..11`.
4. **Bus Global de Matriz (`HPF`, `Arp Gate`, `Seq Slew`, `FX`)**: En [SynthEngine.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine.cpp#L208-L222) y [líneas 427-459](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine.cpp#L427-L459), `commonSources` rellena controladores externos, `globalLfo1/2` y `controlSeq`, **pero deja a `0.0f` las fuentes de voz** (`Env1..3`, `NoteNum`, `NoteVel`, `Voice`). En fábrica hay rutas reales como `A004 Hammer Bass (Env3 -> HPF, dep=-128)` y `A024 Dark Apostle (Voice -> FX3 Param, dep=+127)` que actualmente reciben `0.0f`! Para destinos globales debe leerse la última voz disparada / media de voces activas.

---

## 3. Interacciones entre Parámetros, Valores, Curvas y Causas de Divergencia en Banco B

> [!IMPORTANT]
> El análisis cruzado de `REPORT.md` del Banco B (`B000`, `B001`, `B002`, `B006`, `B008`, `B016`) explica físicamente por qué apareció `SW_LOUDER (11–22 dB)` en tres presets concretos a pesar de que el ancla `INIT SAW TEST` calibró el nivel a `0.0 dB` en `B006` y `-0.6 dB` en `B002`.

### 3.1 Doble Keytracking en el VCF (`SynthVoice_Filter.cpp`) — Causa de `SW_LOUDER` en `B000` y `B016`
En [`SynthVoice::computeFilterCutoff`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Filter.cpp#L150-L217):
1. **Líneas 151–155:** Suma `keytrackCvOffset` **en espacio normalizado de fader (`0..1`)** antes del polinomio cuártico (`targetCutoffLvl = params.vcfCutoff + keytrackCvOffset + ...`).
2. **Línea 214:** **Vuelve a multiplicar `cutoffHz`** por `DSP::filterKeyTrackRatio(freq1, 261.63f, effectiveKeyTrack)` (`1:1 V/oct` en Hz).

Esto **duplica el seguimiento de teclado** del VCF. En presets de tipo *bandpass* donde `HPF Cutoff` es alto y `VCF Cutoff` es bajo con `Key Tracking` alto:
- `B000 (PluckPad BC)`: `HPF = 109` (`214 Hz`), `VCF Cut = 49` (`20.4 Hz`), `KeyTrk = 143`. En hardware el VCF queda cerrando por debajo/cerca del HPF (`-21 dB`); en software el doble keytracking abre de más el VCF y deja pasar toda la banda (`SW_LOUDER 21.8 dB`).
- `B016 (Funkin'FilthyBC)`: `HPF = 143` (`440 Hz`), `VCF Cut = 50` (`20.7 Hz`), `KeyTrk = 98` + ruta `NoteVel -> VCF (+25)` escalada por `× 10.0 octavas` ([línea 199](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Filter.cpp#L199)). De nuevo, el VCF software abre mucho más arriba del HPF que el hardware (`SW_LOUDER 16.1 dB` y `SW_BRIGHTER 0.6 oct`).

### 3.2 Curva de Ataque y `Sustain Slope` en Envolventes (`EnvelopeAnalog.cpp`) — Causa en `B001`
1. **`Sustain Curve` (`bytes 60, 69, 78`) rota conceptualmente:** En [EnvelopeAnalog.cpp](file:///d:/desarrollos/ABDSynths/ABDShared/Code/SynthCore/EnvelopeAnalog.cpp#L138-L158), la fase de Sustain calcula `(curvedProgress - progress) * sustainEfectivo() * 0.1f` durante `1.0 s`. Como `applyCurve(1.0) == 1.0`, la desviación **es de apenas `±4%` y vuelve exactamente a `0` al cabo de 1 segundo**. Además, si el mando base vale `128` (`sustainCurve == 0`), el `if (std::abs(sustainCurve) > 0.005f)` **ignora la modulación por matriz** `curveModulation[kSustain]`. En el DeepMind 12 real, `Sustain Curve < 128` es una pendiente continua (*Sustain Slope* / segundo Decay hacia `0.0`), y `> 128` es un *swell* creciente hacia `1.0`.
2. **Polaridad de `Attack Curve` (`bytes 58, 67, 76`) y tiempos largos (`B001 2P Strings BC`):** `B001` tiene `env1_attack = 197` y `env1_attack_curve = 49` (`-0.616`). En [EnvelopeAnalog.cpp](file:///d:/desarrollos/ABDSynths/ABDShared/Code/SynthCore/EnvelopeAnalog.cpp#L209) se niega `attackCurve`, haciendo que `byte < 128` dispare muy rápido al principio (`progress^0.35`, alcanzando `-9 dB` en `0.4 s`), lo que produce `SW_LOUDER (13.8 dB)` frente al fade-in lento del hardware. Además, en [ParametersSpec_Synth.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/Core/ParametersSpec_Synth.cpp#L102-L104) los defaults de `decay_curve` y `release_curve` son `0.0f` (`byte 128`, lineal) cuando en el hardware (y en `707 / 1024` presets de fábrica) el default es `byte 0` (`-1.0f`, caída exponencial RC).
3. **Modo de Disparo `4 = Seq` sin conectar (13 apariciones en fábrica):** [ParametersSpec_Synth.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/Core/ParametersSpec_Synth.cpp#L100) define `0=Key, 1=LFO1, 2=LFO2, 3=Loop, 4=Seq`, pero [SynthVoice_Process.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Process.cpp#L68-L79) solo implementa `0..3`; cuando el `ControlSequencer` avanza de paso, las envolventes en modo `4` nunca se disparan.
4. **Doble representación de tiempos de envolvente (`parameter-conversion.json` vs `SynthEngine_Parameters.cpp`):** En [parameter-conversion.json](file:///d:/desarrollos/ABDSynths/ABDEep/schemas/parameter-conversion.json#L1634-L1651), `env1_attack` declara curva `linear` `[0..10] s`, mientras [SynthEngine_Parameters.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine_Parameters.cpp#L268-L274) deshace el `×10` (`v / 10.0f`) y aplica un polinomio logarítmico de grado 4 (`2.38 ms .. 20.06 s`). No hay doble warping hoy en audio, pero la WebUI/telemetría que consulta `ParameterConversion` muestra segundos lineales (`5.0 s` a mitad de recorrido) distintos a los del motor (`~235 ms`).

### 3.3 Otras Discrepancias de Rango, Ley de Paneo y Arpegiador
1. **`porta_mode` (`byte 35`) truncado en `parameter-conversion.json`:** [parameter-conversion.json](file:///d:/desarrollos/ABDSynths/ABDEep/schemas/parameter-conversion.json#L786) fija `wireMax: 9` con un comentario erróneo (*"el byte solo llega a 9"*), mientras que [ParametersSpec_Voice.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/Core/ParametersSpec_Voice.cpp#L11) y [PatchByteCodec.h](file:///d:/desarrollos/ABDSynths/ABDEep/Source/Core/PatchByteCodec.h#L303) definen `0..13` (14 modos). **Nuestro escaneo de los 1.024 presets confirma `porta_mode = 10` (2 presets) y `porta_mode = 12` (5 presets)** en los bancos oficiales de fábrica.
2. **`vcf_env_depth` (`byte 42`) marcado como `WireCodec::Bipolar`:** En [parameter-conversion.json](file:///d:/desarrollos/ABDSynths/ABDEep/schemas/parameter-conversion.json#L1433) figura `"wireCodec": "bipolar"` con `"domain": [0, 1]`. En el DeepMind 12 el byte 42 es **unipolar `0..255`** (la inversión va en `byte 50 = vcf_env_polarity`). Debe ser `"wireCodec": "value"` para evitar asimetría `128 vs 127` en mitad de escala.
3. **Ley de Paneo Lineal (`STEREO_WIDTH_DIFF` en `B001..B008`):** [SynthEngine_MIDI.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine_MIDI.cpp#L47-L51) y [SynthVoice_Process.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Process.cpp#L293-L294) usan paneo lineal `(1 - pan, pan)` (caída de `-6 dB` en centro frente a extremos) y alternan voces pares/impares en `Poly` con `vca_pan_spread > 0` (`byte 83 = 192` en `B000`, `B001`, `B002`, `B016`). Hay que medir en hardware tanto la ley de potencia (`sin/cos` `-3 dB` vs lineal) como cómo asigna el paneo una sola nota en `Poly` vs `Mono2/4` vs `Unison2`.
4. **Parámetros del Arpegiador sin conectar (`arp_pattern`, `arp_velocity_gate`):** Existen en [ParametersSpec_SeqArp.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/Core/ParametersSpec_SeqArp.cpp#L72-L83), pero [SynthEngine_Parameters.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine_Parameters.cpp#L400-L411) no los pasa a [`Arpeggiator`](file:///d:/desarrollos/ABDSynths/ABDShared/Code/SynthCore/Arpeggiator.h).

---

## 4. Auditoría de Documentación Desactualizada

| Documento | Desajustes Detectados frente al Código y al Hardware |
|:---|:---|
| [hardware_parameter_map_and_connections.md](file:///d:/desarrollos/ABDSynths/ABDEep/docs/hardware_parameter_map_and_connections.md) | • **§1.1 (L25, L33) y §5.2 (L265):** Sigue citando `kOscPitchModFullRangeSemitones = 4.92f` (sustituido por la LUT de 256 puntos `kPitchModDepthSemitonesTable` hasta `37.3 st` en [SynthVoice_Pitch.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Pitch.cpp#L20)).<br>• **§1.1 (L22, L27):** Atribuye `byte 12` a `OSC1 Pulse Width` (`byte 12` es `lfo2_mono_mode`; el ancho/profundidad de pulso de `OSC1` es el único `byte 25 = osc1_pwm_amount` con selector `byte 22 = osc1_pwm_source`).<br>• **§1.2 (L47, L53) y §5.2 (L266):** Cita `kVcfLfoOctPerDepth = 0.70f` (sustituido por `kVcfLfoDepthOctavesTable` hasta `1.088 oct`).<br>• **§1.2.1 (L64–78) vs §5.2 (L274):** Contradicción interna sobre el suelo del VCF (`21.5 Hz` con zona muerta `10..40` vs `50–65 Hz` vs LUT `7.75 Hz`).<br>• **§2.1 (L137–163):** Lista **24 fuentes (`0..23`)** desplazadas (`6=Expression`, `7=LFO 1`, `14=Note Off Vel`), contradiciendo su propio §5.2 (L269) y el registro real (`0..22`).<br>• **§2.2 (L179–181):** Mezcla bytes de hardware (`68`, `126..129`) con valores internos del enum C++ (`71..72`, `74..81`). |
| [mod_matrix_hardware_fidelity.md](file:///d:/desarrollos/ABDSynths/ABDEep/docs/mod_matrix_hardware_fidelity.md) | • **L60–68 y L144–147:** Afirma que `ModDestination` está numerado como el manual y que `hwDest 9`, `12`, `15` y `21..31` funcionan limpiamente, cuando hoy sufren colisiones o están desconectados. |
| [parametros_sin_uso.md](file:///d:/desarrollos/ABDSynths/ABDEep/docs/parametros_sin_uso.md) | • **L45–55:** Afirma que *"No hay motor de secuenciador ni de arpegio en C++: no existen Source/DSP/Seq* ni ArpEngine"*, totalmente obsoleto tras la integración de [`Arpeggiator`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/Arpeggiator.cpp) y [`ControlSequencer`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/ControlSequencer.cpp). |
| [ROADMAP.md](file:///d:/desarrollos/ABDSynths/ABDEep/ROADMAP.md) y [README.md](file:///d:/desarrollos/ABDSynths/ABDEep/README.md) | • **ROADMAP L136 / README L94–95:** Citan las fórmulas antiguas de los Bloques 1 y 2 (`3.79 * 3233^t` y `0.03884*(e^(5.77t)-1)`) en lugar de los polinomios de 4º orden y LUTs vigentes.<br>• **ROADMAP L180:** Describe `OSC2 Tone Mod` como *wave-folding sinusoidal* (`std::sin(tri * foldDrive)`), cuando [OSC2.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/OSC2.cpp#L60-L121) implementa interrupción simétrica de pulso con PolyBLEP (`w = toneMod * 1/3`). |

---

## 5. Plan de Ejecución Propuesto (Código + 4 Tandas HIL contra el DeepMind 12D + Docs)

### Fase A — Correcciones Estructurales Inmediatas en C++ y Esquemas (Sin Ambigüedad Física)
1. **Deshacer las 11 colisiones de `ModDestination` (`21..31`):** Definir entradas con nombre explícito en [`ModDestination`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/ModulationMatrix.h) para `kOscBothPitch`, `kOsc1PmDepth`, `kOsc2PmDepth`, `kAllEnvRates`, `kAllEnvAttack`, `kAllEnvDecay`, `kAllEnvSustain`, `kAllEnvRelease`, `kEnv1Rates..kEnv3Rates`, `kEnv1Curves..kEnv3Curves`, las 12 curvas individuales, `kVcaEnvDepth`, `kUnisonDetune`, `kPortaTime`, `kModSlot1Depth..kModSlot8Depth` y parámetros individuales de FX (preservando `74..81` o actualizando limpia y explícitamente la tabla y su test), eliminando **todos** los `static_cast<ModDestination>(N)` mágicos.
2. **Conectar fuentes y triggers faltantes:**
   - Capturar `CC 115, 116, 117` (`CC X/Y/Z`) en [SynthEngine.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine.cpp#L342).
   - Separar índice `Uni Voice` (`hwSrc 19`) de `Voice` (`hwSrc 15`).
   - Alimentar `Env1..3`, `NoteNum`, `NoteVel` de la última voz activa al bus global (`HPF`, `FX`, `Arp`, `Seq`).
   - Disparar envolventes en modo `4 = Seq` en los avances de paso de `ControlSequencer`.
3. **Alinear esquemas (`parameter-conversion.json` + regeneración):**
   - Corregir `porta_mode` a `wireMax: 13`, `domain: [0, 13]`.
   - Corregir `vcf_env_depth` a `wireCodec: "value"`.
   - Reparar el test [SynthEngineUnitTests_ArpSeq.cpp](file:///d:/desarrollos/ABDSynths/ABDEep/Source/Tools/UnitTests/SynthEngineUnitTests_ArpSeq.cpp#L718) verificando la constante de tiempo real de `Seq Slew`.

### Fase B — 4 Tandas de Pruebas Hardware-in-the-Loop (HIL) con SysEx Quirúrgico en el DeepMind 12D

Aprovechando el DeepMind 12D conectado, ejecutaremos barridos controlados mutando **un único byte del patch base cada vez**:

| Tanda HIL | Qué se mide exactamente en el DeepMind 12D | Bytes bajo prueba | Qué calibrará en C++ |
|:---|:---|:---|:---|
| **Tanda 1: VCF Keytracking, `ModDest 17` y Solapamiento HPF/VCF** | Barrido de `vcf_key_tracking` (`0, 64, 128, 192, 255`) en notas `C2, C3, C4, C5, C6`; barrido de `ModMatrix -> VCF Freq (dst 17)` (`dep = -128..+127`); reproducción aislada de `B000` y `B016` variando `HPF` (`byte 40`). | `39, 40, 42, 43, 49, 50, 97/98` | Eliminar el doble keytracking en [`SynthVoice_Filter.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Filter.cpp#L155-L214) y fijar la escala exacta en octavas de `ModDest 17` (`×10.0` actual vs hardware). |
| **Tanda 2: Envolventes (`Attack/Decay/Release Curves` y `Sustain Slope`)** | Patch sierra pura con VCF abierto midiendo la envolvente de amplitud `E(t)` para `atk_crv` (`0, 64, 128, 192, 255`), `dec_crv` (`0, 128, 255`) y **`sus_crv` (`0, 64, 128, 192, 255`)** con nota sostenida `3.0 s` + réplica de `B001`. | `53..61` | Corregir la polaridad de `attackCurve` y reemplazar el modelo roto de `sustainCurve` (`±4%`) en [`EnvelopeAnalog.cpp`](file:///d:/desarrollos/ABDSynths/ABDShared/Code/SynthCore/EnvelopeAnalog.cpp#L138-L211) por la pendiente real de *Sustain Slope*. |
| **Tanda 3: Escalas de Matriz, `LFO vs LFO (Fade)`, `VCA All vs Active` y Meta-Mod (`70..77`)** | Medir en Hz/dB la excursión real en hardware de: `dst 9` (`OSC 1+2 Pitch`), `dst 10/11` (`±12 st` vs real), `dst 12/15` (`PM Dep`), `dst 21..28` (`Env Rates`), `src 6 vs 16` (`LFO1` vs `LFO1 Fade` con `lfo1_delay=180`), `dst 56 vs 57 vs 58` (`VCA`), `dst 64` (`Uni Detune`) y `dst 70` (`Mod 1 Depth`). | `1, 93..116, 80..87` | Fijar los factores exactos de escala de cada destino de matriz sin adivinar constantes. |
| **Tanda 4: Ganancia por Voz, `Pan Spread` (`byte 83`) y Validación Global en los 30 Presets Curados** | Medir RMS L/R de 1 nota y acordes con `vca_pan_spread = 0, 128, 192, 255` en `Poly`, `Unison2/4` y `Mono2/4`; tras aplicar los ajustes de las Tandas 1–3, lanzar `factory_presets_ab_suite.py` sobre los **30 presets curados (`A, B, C`)**. | `80, 81, 82, 83, 85` | Ajustar ley de paneo y distribución estéreo por voz, y medir la subida objetiva de paridad media global (`50.6%` actual -> objetivo `>75%`). |

### Fase C — Sincronización Total de Documentación y Verificación Final
- Actualizar [hardware_parameter_map_and_connections.md](file:///d:/desarrollos/ABDSynths/ABDEep/docs/hardware_parameter_map_and_connections.md), [mod_matrix_hardware_fidelity.md](file:///d:/desarrollos/ABDSynths/ABDEep/docs/mod_matrix_hardware_fidelity.md), [parametros_sin_uso.md](file:///d:/desarrollos/ABDSynths/ABDEep/docs/parametros_sin_uso.md), [ROADMAP.md](file:///d:/desarrollos/ABDSynths/ABDEep/ROADMAP.md) y [README.md](file:///d:/desarrollos/ABDSynths/ABDEep/README.md) con las tablas, bytes y fórmulas exactas verificadas.
- Pasar `ABDEep_UnitTests.exe` (200/200 suites) y `npm test` en `WebUI` (100% verde).

---

## 6. Resultados de Ejecución HIL (Tanda 0) y Cierre de Fases A1, A2, B y C (2026-11-11)

1. **Tanda 0 (Mediciones HIL en vivo sobre DeepMind 12D, `scratch/live/hil_audit_20261111/hil_audit_results.json`):**
   - **Tanda 1A (`vcf_key_tracking`):** Con `kt=255`, el hardware escala a razón de `+1.01 oct/oct` (1:1 por octava); se eliminó el factor duplicado `* (255.0f / 79.0f)` en `keytrackCvOffset` ([`SynthVoice_Filter.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Filter.cpp#L155)).
   - **Tanda 1B (`vcf_env_depth`, byte 42):** Se confirmó empíricamente en hardware que `byte 42` es **unipolar `0..255`** (subida monotónica del centroide de `202 Hz` en `0` a `1192 Hz` en `128` y `5257 Hz` en `255`), gobernado en signo por `byte 50 = vcf_env_polarity`.
   - **Tanda 1C (`ModDest 17 = VCF Freq`):** Con `depth = +32` (`+0.25`), el corte sube de `153.4 Hz` (fader 120) a `1273.5 Hz` (fader 173, `+53` pasos de fader), calibrando la pendiente a `vcfCutoffMod * 0.83f` ([`SynthVoice_Filter.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Filter.cpp#L160)).
   - **Tanda 2A/2B (`Attack Curve` y `Sustain Slope`):** En [`EnvelopeAnalog.cpp`](file:///d:/desarrollos/ABDSynths/ABDShared/Code/SynthCore/EnvelopeAnalog.cpp#L138-L214), `attackCurve < 0` (`raw = 0`) aplica la ley RC exponencial convexa `1.0f - applyCurve(1.0f - progress, effectiveAttackCurve)` y `Stage::kSustain` implementa la rampa continua de *Sustain Slope* (caída hacia `0.0` con `sus_crv < 0`, subida hacia `1.0` con `sus_crv > 0`).
   - **Tanda 3 (`ModMatrix` completa y `LFO Fade`):** Se añadieron `ModSource::kLFO1Fade`, `kLFO2Fade`, `kUniVoice` y miembros explícitos en `ModDestination` (`36..64` y `82..89` para `kModDepth1..kModDepth8`, `kMaxDestinations = 90`), eliminando las 11 colisiones en `21..31` y conectando `CC 115/116/117` (`kCC_X/Y/Z`) y la meta-modulación de slots `1..8`.
   - **Tanda 4 (`vca_pan_spread`, byte 83):** Se verificó en hardware que `byte 83` es bipolar respecto a `128` (`0` y `255` abren el panorama con igual magnitud y `128` centra en mono), implementado en [`SynthEngine_Parameters.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine_Parameters.cpp#L352).
2. **Verificación C++ y Decodificadores:**
   - Escalado de `staticPitchOffset1/2`, `staticCutoffOffset`, `staticResOffset` y `staticEnvTimeOffset` por `params.voiceDrift` cuando `voice_drift = 0`, y centrado exacto de `rawOsc2Pitch = 128.0f` cuando `osc2Pitch == 0.0f`.
   - **200/200 suites de tests unitarios C++ (`ABDEep_UnitTests.exe`) en verde (0 fallos, 1.119.890 aserciones pasadas)**.
   - Actualizado [`scripts/calibration/preset_ab_analyzer.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/preset_ab_analyzer.py) y la documentación técnica ([`docs/mod_matrix_hardware_fidelity.md`](file:///d:/desarrollos/ABDSynths/ABDEep/docs/mod_matrix_hardware_fidelity.md), [`docs/hardware_parameter_map_and_connections.md`](file:///d:/desarrollos/ABDSynths/ABDEep/docs/hardware_parameter_map_and_connections.md)).
