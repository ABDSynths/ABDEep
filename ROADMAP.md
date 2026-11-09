# 🗺️ Roadmap de Consolidación Arquitectónica — ABDEep

Este documento define el roadmap técnico y de seguimiento para la consolidación de la arquitectura interna de **ABDEep**, alineándolo con las mejores prácticas y componentes compartidos del ecosistema ABD Synths (**ABDSharedCode** y **ABDMS2000**).

---

## 🎯 Regla Fundamental y Límite de Alcance (Scope Boundary)

> 🔒 **INTERFAZ VISUAL INTOCABLE (ZERO UI REDESIGN):**  
> Toda la consolidación descrita en este roadmap es **estrictamente de arquitectura interna, pipeline de generación de código, algoritmos DSP y puentes de comunicación**.  
> **No se alterará la interfaz gráfica de usuario (WebUI)**: ni el diseño visual, ni los estilos CSS, ni la distribución HTML de los paneles, faders, knobs o el Calibration Lab. Toda la experiencia de usuario y presentación se preserva al 100%.

---

## 📊 Resumen de Fases y Estado

| Fase | Descripción | Alcance Técnico | Impacto UI | Estado |
|---|---|---|---|---|
| **Fase 1** | SSOT Registry & `--check` Validator | Generador unificado de esquemas con gate de validación sin escritura | 🟢 Nulo | ✅ Completado |
| **Fase 2** | Filtros ZDF Canónicos de `DspCore` | VCF OTA y Juno HPF conectados a `abd::dsp` (fieles a DM12) | 🟢 Nulo | ✅ Completado |
| **Fase 3** | VoiceAllocator Híbrido | Robo de voz matemático puro (`SynthCore`) + VoiceManager DeepMind 12 | 🟢 Nulo | ✅ Ya integrado (No tocar) |
| **Fase 4** | Unificación WebView2Bridge | Puente C++ <-> JS normalizado y seguro | 🟢 Nulo | ✅ Completado |
| **Fase 5** | Alineación de Contratos con `MidiKeyboard` | Integración del schema JSON de control para el ecosistema común | 🟢 Nulo | ✅ Completado |

---

## 🚀 Desglose de Fases

### 🔹 Fase 1: SSOT Registry & `--check` Validator

* **Objetivo:** Prevenir discrepancias (drift) entre las definiciones de parámetros de hardware/emulador y los artefactos generados (.gen.h, .gen.cpp, .gen.js, data.json).
* **Entregables:**
  - [x] Soporte para el argumento `--check` en [scripts/registry_generator.js](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/registry_generator.js).
  - [x] Script `"check:registry": "node scripts/registry_generator.js --check"` en [package.json](file:///d:/desarrollos/ABDSynths/ABDEep/package.json).
  - [x] Batería de pruebas unitarias que verifiquen el modo `--check` en [scripts/registry_generator.test.js](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/registry_generator.test.js).
  - [ ] Integración del check como paso obligatorio en CI/CD local (`pnpm run check:registry`).
* **Criterio de Aceptación:** Si algún archivo generado difiere del commit actual, el comando termina con código de salida `1` sin modificar el disco; si todo está al día, termina con código `0`.

---

### 🔹 Fase 2: Consumo de Filtros ZDF Compartidos desde `ABDSharedCode/DspCore` (Fidelidad al Instrumento)

* **Objetivo:** Consolidar el motor de filtrado de ABDEep sobre las implementaciones matemáticas TPT/ZDF compartidas en `ABDSharedCode/DspCore/` (`abd::dsp`), preservando de forma **estricta y exclusiva la fidelidad al instrumento DeepMind 12**:
  > ⚠️ **Principio de Identidad de Instrumento:**  
  > **No se introducen ni exponen filtros ajenos a la arquitectura de DeepMind 12.** La síntesis por voz de ABDEep consta únicamente de:
  > 1. **VCF OTA Analógico:** Emulación IR3109/80017A en modos 4-Pole (24 dB) y 2-Pole (12 dB) con saturación analógica y modos de Voicing (`DeepMind` y `Juno-106`).
  > 2. **Juno HPF:** Filtro paso-altos continuo (38.6–1394.2 Hz) con refuerzo analógico de graves (Bass Boost).
  > *(Otros filtros analógicos como Moog Ladder o Korg MS-20 pertenecen a efectos como FX Type 8 Mood Filter / MF-101 o a otros sintes del ecosistema, pero nunca se presentan como opciones en la voz principal de ABDEep).*
* **Componentes Involucrados:**
  - [DspJunoVCF.h](file:///d:/desarrollos/ABDSynths/ABDSharedCode/DspCore/DspJunoVCF.h) (`abd::dsp::JunoVCF_ZDF` con oversampling 2x/4x y calibración DeepMind).
  - [DspJunoHPF.h](file:///d:/desarrollos/ABDSynths/ABDSharedCode/DspCore/DspJunoHPF.h) (`abd::dsp::JunoHPFContinuous` con PCHIP y BassBoost).
  - [DspVcfVoicing.h](file:///d:/desarrollos/ABDSynths/ABDSharedCode/DspCore/DspVcfVoicing.h) (Parámetros analógicos de Voicing y tolerancias).
  - [FXMoodFilter.h](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/FX/FXMoodFilter.h) (Efecto FX 8 MF-101 sobre `abd::dsp::DspMoodFilter`).
* **Estado de Verificación:**
  - [x] [JunoVCF_ZDF.h](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/JunoVCF_ZDF.h) configurado como shim canónico que delega en `abd::dsp::JunoVCF_ZDF`.
  - [x] [JunoHPF.h](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/JunoHPF.h) configurado como shim canónico que delega en `abd::dsp::JunoHPFContinuous`.
  - [x] Comprobación de que la interfaz de usuario y los controles de parámetros solo exponen los controles nativos del DeepMind 12.
  - [x] Serialización XML de `CalibrationSpec` y compatibilidad con `DiagnosticSnapshots`.
* **Criterio de Aceptación:** Todas las 12 voces de ABDEep ejecutan el núcleo ZDF TPT compartido sin divergencias sónicas, respetando al 100% el diseño original del instrumento.

---

### 🔹 Fase 3: VoiceAllocator Híbrido (`SynthCore/VoiceAllocator.h`) — ✅ YA INTEGRADO (NO TOCAR)

* **Objetivo:** Separar la lógica matemática de asignación y robo de voz del modelo de ruteo específico de 12 voces analógicas de DeepMind.
* **Resultado de la Auditoría Técnica:**
  - `SynthEngine.h` (L18, L112) ya incluye e instancia directamente:
    `abd::synth::VoiceAllocator<static_cast<size_t>(kNumVoices)> voiceAlloc;`
  - `SynthEngine_VoiceManager.cpp` (L90-156) ya implementa la escalera de robo canónica (nota repetida → libre → latch → release por nivel → FIFO/RR) delegando en `voiceAlloc.findVoiceToSteal()`, `commitAllocation()` y `markSlotReleased()`.
  - La gestión de modos Unison (Uni2, Uni3, Uni4, Uni6, Uni12, Mono1-6), dispersión de paneo y detune se gestiona limpiamente en `SynthEngine::getUnisonParams()`.
* **Conclusión:** **No se debe tocar `VoiceAllocator`**. La integración híbrida ya está implementada, blindada y funcionando al 100%. Modificarla introduciría riesgos innecesarios de regresión en la polifonía.

---

### 🔹 Fase 4: Unificación del Puente Nativo (`ABDShared::WebView2Bridge`)

* **Objetivo:** Estandarizar la comunicación IPC entre el host nativo JUCE/C++ y la WebUI sin romper los contratos de datos existentes.
* **Premisas Técnicas:**
  - C++ sigue serializando configuraciones internas en **XML**.
  - La WebUI sigue comunicándose y exportando diagnósticos en **JSON** validado contra schemas de `WebUI/schemas/`.
  - La normalización centralizada de nombres (`voiceSnapshots` <-> `voices`, `noteNumber` <-> `midiNote`) en `calibration_store.js` se preserva.
* **Entregables:**
  - [x] Implementar la capa de transporte compartida para WebView2 asegurando protección contra llamadas fuera del hilo de audio.
  - [x] Verificación exhaustiva con los tests de Vitest de contratos y exportación de calibración (`npm run test`).

---

### 🔹 Fase 5: Alineación de Contratos con `MidiKeyboard` y Ecosistema de 15 Sintes — ✅ COMPLETADA

* **Objetivo:** Integrar el diccionario de parámetros de ABDEep en el estándar JSON de `ABDSharedAssets/contracts` y `ABDSharedCode/MidiKeyboard` (`parameterLookup.js` / `lookupRawValue`), permitiendo control universal (Aftertouch, ModWheel, mapeo de knobs) sin alterar el motor analógico interno.
* **Premisas Técnicas y Límites:**
  - **Identidad de Calibración Intocable:** El motor de audio y el Calibration Lab continúan operando con `CalibrationSpec` (XML interactivo y análisis FFT A/B contra grabaciones reales de DeepMind 12).
  - La abstracción `wire ↔ domain` a nivel de contrato solo define metadatos de control para el front-end compartido, no sustituye las tolerancias y curvaturas vivas de hardware en C++.
* **Entregables:**
  - [x] Validar y registrar `behringer_deepmind12.json` / `behringer_deepmind6.json` y sus especificaciones exhaustivas `behringer_deepmind12_parameter_spec.json` / `behringer_deepmind6_parameter_spec.json` en `ABDSharedAssets/contracts` con metadatos completos de CCs, rangos y curvas (`Exp`, `Pow`, `Linear`).
  - [x] Exponer parámetros esenciales de modulación y teclado (`lfo1Freq`, `lfo1Rate`, `lfo2Freq`, `lfo2Rate`, `filterCutoff`, `resonance`, `osc1Gain`, Aftertouch, ModWheel) para resolución limpia en `MidiKeyboard` (`parameterLookup.js` / `lookupRawValue`).
  - [x] Validar con la suite de Vitest de `MidiKeyboard` (`npm test`: 8 suites, 367 tests pasando al 100%) y de `ABDEep` (`npm test`: 127 suites, 5,131 tests pasando al 100%).

---

## 🧪 Matriz de Calidad y Verificación

Antes de dar por concluida cualquier fase:
1. **Tests C++:** Compilar y ejecutar pruebas de motor de síntesis.
2. **Tests WebUI:** Ejecutar `npm run test` en ABDEep (126 suites, >5,000 pruebas en verde).
3. **Verificación de Registro:** Ejecutar `npm run check:registry` asegurando paridad total.
4. **Verificación Visual:** Inspección del frontend comprobando que la interfaz visual permanece 100% inalterada.

---

### 🔹 Fase 6: Convergencia al Diccionario de Datos Común (`ABDShared` v2.0) — 📋 PLANIFICADA

* **Documentación de Referencia en `ABDShared`:**
  - [`ABDShared/Docs/specs/COMMON_DATA_DICTIONARY_AND_INTEGRATION.md`](file:///d:/desarrollos/ABDSynths/ABDShared/Docs/specs/COMMON_DATA_DICTIONARY_AND_INTEGRATION.md)
  - [`ABDShared/Contracts/parameter_dictionary.schema.json`](file:///d:/desarrollos/ABDSynths/ABDShared/Contracts/parameter_dictionary.schema.json)
  - [`ABDShared/Contracts/MidiTranslationEngine.ts`](file:///d:/desarrollos/ABDSynths/ABDShared/Contracts/MidiTranslationEngine.ts)
* **Objetivo:** Actualizar `behringer_deepmind12_parameter_spec.json` y `behringer_deepmind6_parameter_spec.json` a la versión `2.0.0` del esquema común sin alterar el motor de calibración (`CalibrationSpec`).
* **Entregables:**
  - [ ] **CDD.1 — Normalización de Cabecera y Unidades (`unit`)**: Añadir `"$schema": "./parameter_dictionary.schema.json"`, `"schemaVersion": "2.0.0"`, `"modelId": "behringer_deepmind12"` y `"topology": "fixed"`, y normalizar `"unit": "semitonos"` -> `"st"`.
  - [ ] **CDD.2 — Roles Semánticos (`semanticRole`) y Destinos de Matriz (`modDestId`)**: Etiquetar los 243 parámetros con su `semanticRole` canónico (`filter.cutoff`, `filter.resonance`, `env.amp.attack`, `lfo.1.rateHz`, etc.) y vincular `modDestId` con `ABDShared/Contracts/abdeep_modulation_matrix.json`.
  - [ ] **CDD.3 — Empaquetado Binario NRPN/SysEx (`binaryPacking`)**: Documentar los offsets del volcado de programa DeepMind (242 bytes unpacked / 278 bytes packed 7-bit) directamente en cada entrada de `behringer_deepmind12_parameter_spec.json`.


---

### 🔹 Fase 7: Campaña Metrológica Hardware-in-the-Loop (Bloques 1–8) — ✅ COMPLETADA

* **Manifiesto Maestro:** [`scratch/live/nightly_master_run/master_calibration_manifest.json`](file:///d:/desarrollos/ABDSynths/ABDEep/scratch/live/nightly_master_run/master_calibration_manifest.json)
* **Contrato de Calibración Hardware:** [`resources/calibrations/dm12_hardware_measured.json`](file:///d:/desarrollos/ABDSynths/ABDEep/resources/calibrations/dm12_hardware_measured.json)
* **Telemetría de Filas Capturadas:** VCF (`28`), Envelopes (`30`), LFO (`14`), Mod/Voice (`14`), Osc/Wave (`20`), HPF/VCA (`27`), Trigger/Unison (`15`), Arp/Seq (`3`).

#### 1. Valores Medidos, Leyes Físicas y Hallazgos Forenses por Bloque

1. **Bloque 1 — Filtro VCF IR3109, Resonancia y Ciclo Límite ([`vcf_resonance_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/vcf_resonance_lab.py))**:
   - **Ley Exponencial de Corte:** $f_c(t) = 3.79 \cdot (3233.0)^t\text{ Hz}$ ($R^2 = 0.9984$), con rango físico $f_{\min} = 3.79\text{ Hz}$ y $f_{\max} = 12\,253.0\text{ Hz}$.
   - **Umbral de Auto-Oscilación:** Inicio de ciclo límite por ruido térmico en byte `Res = 180` ($t \approx 0.706$).
   - **Compensación OTA y Pendientes:** Caracterización de caída de graves en lazo OTA entre modos 2-Pole (`12 dB/oct`) y 4-Pole (`24 dB/oct`), y perfil de distorsión armónica en armónicos impares (3º y 5º).

2. **Bloque 2 — Dinámica de Envolventes Analógicas ([`envelope_dyn_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/envelope_dyn_lab.py))**:
   - **Ley de Ataque ($T_{10\% \to 90\%}$):** $T_{\text{att}}(t) = 0.03884 \cdot (e^{5.77 \cdot t} - 1)\text{ s}$, con suelo físico anti-click de $3.3\text{ ms}$.
   - **Suelo de Relajación (Release):** Mínimo físico medido en fader `0` de $53.4\text{ ms}$ para evitar chasquidos de conmutación VCA.
   - **Curvatura (Byte Neutro):** Centro lineal verificado en byte `128` mediante integración de Área Bajo la Curva ($\text{AUC}$).

3. **Bloque 3 — LFOs, Suelo Físico y Ley de Incepción ([`lfo_dyn_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/lfo_dyn_lab.py))**:
   - **Ley Exponencial en Audio-Rate:** $f_{\text{LFO}}(t) = 0.041 \cdot e^{7.374747 \cdot t}\text{ Hz}$, alcanzando $65.541\text{ Hz}$ en fader `255` (error $<1\%$ frente a la especificación nominal de $65.40\text{ Hz}$).
   - **Suelo de Protección Baja (`0.160 Hz`):** Rodilla de saturación inferior en fader `0` ($0.160\text{ Hz}$ reales frente a $0.041\text{ Hz}$ teóricos) para prevenir inestabilidad por deriva térmica en voltajes sub-hercianos.
   - **Ley de Retardo Cuadrática:** $T_{\text{onset}}(t) \approx 4.0133 \cdot t^2\text{ s}$ (máximo $6.59\text{ s}$), estructurada en un **40% de ventana de silencio absoluto** y un **60% de rampa lineal de aparición**.

4. **Bloque 4 — Huella Digital Multi-Voz y Keytracking ([`mod_voice_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/mod_voice_lab.py))**:
   - **Dispersión Inter-Voz (12 Tarjetas Físicas):** Coeficiente de variación $\sigma / \mu \approx 43.6\%$ y factor de dispersión $\text{Spread Ratio} = 4.67\times$ en registros graves/medios (`C3`: rango de $1\,061\text{ Hz}$ a $8\,532\text{ Hz}$, $\sigma = 2\,350\text{ Hz}$).
   - **Asimetría Estructurada de Tarjetas:** Las tarjetas físicas `0, 1, 2` presentan mayor apertura pasante ($\text{RMS} \approx 0.0112$) frente a la atenuación de reposo de las tarjetas `4, 5` ($\text{RMS} \approx 0.0002$).
   - **Colapso de Varianza en Agudos (`C6`):** Saturación contra el riel de alimentación ($\sim 8.5\text{ kHz}$), comprimiendo la desviación inter-voz a $\sigma = 65.1\text{ Hz}$ ($\sigma / \mu = 0.77\%$).
   - **Excursión Bipolar de VCF Env Depth:** Centro nulo verificado en byte `128`, con inversión de fase en `0` y apertura exponencial en `255`.

5. **Bloque 5 — Micro-Arquitectura DCO, PWM, Ruido Zener y Tone Mod ([`osc_wave_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/osc_wave_lab.py))**:
   - **Filtro de Ruido de Avalancha Zener (Batería 5.A):** Rolloff del 85% de energía acumulada en **$8\,902.9\text{ Hz}$** en hardware (frente a $\sim 15\,652\text{ Hz}$ del ruido blanco digital plano). Implementado en [`SynthVoice_Pitch.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Pitch.cpp) mediante un filtro RC en cascada de 2 polos por voz (`kNoiseRolloffAlpha = 0.335f`, `kNoiseMakeupGain = 1.85f`, `noiseFilterState` / `noiseFilterState2` en [`SynthVoice.h`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice.h)), situando el rolloff software en **$8\,240.0\text{ Hz}$**.
   - **Colapso Absoluto de Ancho de Pulso PWM (Batería 5.B):** En fader `255` (`pwmModValue >= 0.996f`), el comparador analógico de DCO 1 supera el pico de rampa y la onda colapsa al 100% de continua ($\text{RMS}_{\text{HW}} = 0.00116$, $\text{RMS}_{\text{SW}} = 0.00040$, silencio AC), sin el *soft-clamp* digital clásico del 5.5%–94.5%. Implementado en [`OSC1.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/OSC1.cpp) y [`SynthVoice_Pitch.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Pitch.cpp).
   - **Overdrive Exponencial de Tone Mod en DCO 2 (Batería 5.C):** Implementado en [`OSC2.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/OSC2.cpp) mediante centrado DC del pulso variable y plegado de onda senoidal (`std::sin(tri * foldDrive)`, `foldDrive = 1.0f + tmCurve * 6.25f`, `gainComp = 1.0f - toneModValue * 0.16f`). Con `Byte 16 = 0` y `Byte 17 = 0` (`Manual Tone Mod` en [`init_patch.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/init_patch.py) y [`osc_wave_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/osc_wave_lab.py)), la THD software escala de $25.03\%$ (`fader 0`) $\to 33.90\%$ (`fader 96`) $\to 61.42\%$ (`fader 144`) $\to \mathbf{218.32\%}$ (`fader 192`) $\to \mathbf{148.60\%}$ (`fader 255`).

6. **Bloque 6 — Corte HPF, Ganancia Discreta de Bass Boost y VCA ([`hpf_vca_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/hpf_vca_lab.py))**:
   - **Transición Abrupta del HPF (Batería 6.A):** Rango $38.6\text{ Hz} \to 1\,394.2\text{ Hz}$ con rodilla de corte en byte `128` (la energía sub-grave en C2 cae de `173.01` en fader `0` y `96.99` en fader `96` a `0.12` en fader `128`).
   - **Etapa Discreta de Bass Boost $+6.999\text{ dB}$ (Batería 6.B):** Conmutar `boost_enable = 1` introduce un salto estático de ganancia RMS de $0.11673 \to 0.26131$ (**$2.3533\times$ en energía / $+6.999\text{ dB}$**). Inyectado en [`SynthEngine.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine.cpp) multiplicando `globalHpfBassBoostGain * activeCalibration.transfer.hpf.bassBoostGain`.

7. **Bloque 7 — Modos de Disparo y Densidades Unison ([`trigger_unison_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/trigger_unison_lab.py))**:
   - **Escalado de Densidad Unison (Batería 7.B):** En hardware, el factor de cresta fluctúa entre `2.06` y `3.11` y el RMS escala desde `0.02943` (`Unison 2`, detune `0`) hasta `0.48189` (`Unison 12`, detune `0`).
   - **Resolución Forense del Paneo Estéreo en Software y Sanitización de Patches:** En `Unison 2` (`totalInGroup == 2`), la matriz de paneo asigna la voz 0 a `pan = 0.0` (Hard Left) y la voz 1 a `pan = 1.0` (Hard Right). Se actualizó [`trigger_unison_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/trigger_unison_lab.py) para medir el software mediante **Root-Sum-of-Squares estéreo** ($\text{RMS}_{\text{SW}} = \sqrt{0.5 \cdot (\text{RMS}_L^2 + \text{RMS}_R^2)}$, dando `sw_rms_mean = 0.17156` y `sw_crest_factor_mean = 3.06`), y se blindó `create_stripped_patch()` en [`init_patch.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/init_patch.py) (`Byte 85 = 0`, `Byte 83 = 0`, `Byte 87 = 0`, `Byte 16 = 0`, `Byte 17 = 0`) para impedir contaminación cruzada del Edit Buffer entre baterías.

8. **Bloque 8 — Gate Time del Arpegiador ([`arp_seq_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/arp_seq_lab.py))**:
   - **Progresión Monotónica Hardware y Purga de `NoteOff` Huérfanos:** El RMS promedio por ciclo sube monotónicamente con el fader de puerta (byte `160`): fader `32` $\to 0.03944$, fader `128` $\to 0.07864$, fader `240` $\to 0.10976$. En [`ABDSharedCode/SynthCore/Arpeggiator.h`](file:///d:/desarrollos/ABDSynths/ABDSharedCode/SynthCore/Arpeggiator.h) se implementó la purga de eventos `pending` al re-disparar la misma nota y la verificación de estado activo en `sounding` antes de emitir cualquier `NoteOff` diferido.
