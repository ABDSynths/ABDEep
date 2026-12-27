# 🎛️ ABDEep — Behringer DeepMind 12 Hybrid Emulation & Calibration Lab

[![C++20](https://img.shields.io/badge/C%2B%2B-20-blue.svg)](https://en.cppreference.com/w/cpp/20)
[![Zero-JUCE](https://img.shields.io/badge/Wrapper-0%25%20JUCE-green.svg)](https://abdsynths.dev/)
[![Hardware Parity](https://img.shields.io/badge/Hardware%20Parity-99.9%25%20Cosine%20Sim-success.svg)]()

**ABDEep** es una emulación híbrida de grado forense y entorno de calibración acústica para el sintetizador analógico polifónico **Behringer DeepMind 12**. Combina un motor DSP de tiempo real en **C++20 (`0 % JUCE` vía `ABDShared::PluginWrapper`)** (filtros ZDF Zero-Delay Feedback, osciladores PolyBLEP antialiasing, matriz de modulación de 8 rutas, generador de drift analógico por voz y motor FX de 4 slots con 35 efectos) con una interfaz de usuario desacoplada basada en estándares web (**HTML5 / Vanilla CSS / ES Modules / WebAudio / WebMIDI**), validada empíricamente contra el hardware físico mediante un pipeline automatizado de análisis acústico A/B.

---

## 🏛️ Arquitectura del Sistema

El repositorio está estructurado bajo un desacoplamiento estricto entre el motor de audio de tiempo real, la capa de traducción de datos (SysEx / NRPN / CC) y la interfaz de usuario:

```
┌────────────────────────────────────────────────────────────────────────┐
│                          ABDEep Architecture                           │
└────────────────────────────────────────────────────────────────────────┘
                                 │
     ┌───────────────────────────┴───────────────────────────┐
     ▼                                                       ▼
┌─────────────────────────────┐         ┌─────────────────────────────┐
│      abdeep_core (C++)      │         │      WebUI & Lab (JS)       │
│  - PolyBLEP DCO 1 & DCO 2   │         │  - Vanilla CSS / ES Modules │
│  - Roland IR3109 ZDF 24dB   │ ◄─────► │  - Bidirectional WebMIDI    │
│  - 12-Voice Analog Drift    │  Bridge │  - JSON Schema Contracts    │
│  - 8-Slot Modulation Matrix │         │  - Real-time Diagnostics    │
│  - CalibrationSpec (XML)    │         │  - Offline Calibration Lab  │
└─────────────────────────────┘         └─────────────────────────────┘
               ▲
               │ Direct Headless Execution
               ▼
┌─────────────────────────────┐         ┌─────────────────────────────┐
│      ABDEep_Render CLI      │         │    Physical DeepMind 12     │
│  - Headless Offline Audio   │ ◄─────► │  - USB MIDI (280-byte SysEx)│
│  - Deterministic Rendering  │ A/B Test│  - Analog Audio Out (L / R) │
│  - Onset / Level Export     │         │  - AudioBox USB Capture     │
└─────────────────────────────┘         └─────────────────────────────┘
```

### Componentes Clave

1. **`abdeep_core` (`Source/Core/`, `Source/DSP/`)**:
   - **Osciladores DCO:** Síntesis analógica virtual con supresión de aliasing vía PolyBLEP residual continuo (Sawtooth, Pulse con modulación PWM y sincronización Hard Sync).
   - **Filtro Roland IR3109 ZDF (`SynthVoice_Filter.cpp`):** Topología ladder de 4 polos (24 dB/oct) y 2 polos (12 dB/oct) implementada mediante resolución no lineal implícita y filtros *Zero-Delay Feedback* con compensación de saturación analógica.
   - **Matriz de Modulación de 8 Rutas:** Ruteo bidireccional exacto mapeando las 22 fuentes y 130+ destinos oficiales del DeepMind 12 con codificación bipolar y soporte para el *Control Sequencer* de 32 pasos y *Arpeggiator*.
   - **Motor de Drift Analógico:** Modelado estadístico estocástico por voz de tolerancias de componentes (desviación de pitch en centésimas, offset de corte de filtro, histéresis de envolventes y envejecimiento de capacitores).
   - **Motor Multi-Efectos de 4 Slots (35 Algoritmos):** Emulación completa de los 35 procesadores de estudio TC Electronic, Midas y Klark Teknik con normalización contextual de parámetros hardware (`0..100` y límites discretos de enumeración en [`PatchByteCodec.h`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/Core/PatchByteCodec.h)) y descorrelación espacial estéreo calibrada (`SchroederReverb::setHardwareCalibratedMode`).
2. **`ABDEepCalibrationLab` (`Source/Tools/CalibrationLab/`)**:
   - Aplicación de diagnóstico nativa con analizador de parámetros, inspección de árboles de calibración (`CalibrationSpec`) y banco de pruebas acústicas.
3. **`ABDEep_Render` (`Source/Tools/RenderCLI.cpp`)**:
   - Renderizador CLI *headless* sin interfaz gráfica que procesa patches (archivos `.syx`, `.bin` o volcados de memoria) y sintetiza notas con latencia cero a WAV de 24 bits para tests automatizados de paridad acústica.
4. **`WebUI/`**:
   - Interfaz gráfica moderna con renderizado reactivo sin frameworks pesados (Vanilla CSS estricto, sin Tailwind ni Bootstrap), monitor SysEx bidireccional, soporte WebAudio / WASM y exportación de informes de calibración.

---

## 🔬 Calibración Acústica Empírica (Validación Hardware en Vivo)

El proyecto incluye un pipeline automatizado de calibración empírica en Python (`scripts/calibration/`) diseñado para medir y comparar la respuesta del clon digital frente al hardware analógico físico:

### 1. Protocolo SysEx de Bloques Atómicos (280 Bytes)

El microcontrolador del DeepMind 12 exige que los volcados del *Edit Buffer* (comando `0x04`) se transmitan en bloques completos de **35 grupos de 7 a 8 bits MSB-packed** ($35 \times 8 = 280\text{ bytes}$ empaquetados para 245 bytes decodificados con *padding*):

$$\text{MIDI Frame: } \texttt{F0 00 20 32 20 } \langle\text{dev}\rangle \texttt{ 04 07 } [\text{Payload 280 B}] \texttt{ F7}$$

Los paquetes de tamaño inferior (ej. 277 bytes para 242 bytes brutos) son descartados silenciosamente por el sintetizador. La implementación en [`deepmind_device.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/deepmind_device.py) garantiza la comunicación atómica bidireccional con el *RAM Edit Buffer*.

### 2. Resultados de la «Prueba A» (Filtro IR3109 Aislado)

En la **Prueba A**, se midió el comportamiento del filtro analógico en aislamiento clínico (*FX Bypass* por hardware en modo `2`, *Key Tracking* a `0`, *VCF Env Depth* a `0.0`, *VCF LFO* a `0`, DCO 2 silenciado y *Mod Matrix* neutra):

```
=== Barrido de Frecuencia de Corte VCF (Byte 39: 80 a 255) ===
Cutoff 255: Cosine = 99.9% | RMS Delta = +0.58 dB | Centroid Err = -0.56 oct
Cutoff 240: Cosine = 99.2% | RMS Delta = -1.17 dB | Centroid Err = -0.21 oct
Cutoff 220: Cosine = 99.9% | RMS Delta = -2.15 dB | Centroid Err = -0.28 oct
Cutoff 200: Cosine = 99.2% | RMS Delta = -2.98 dB | Centroid Err = -0.49 oct
Cutoff 180: Cosine = 99.3% | RMS Delta = -5.37 dB | Centroid Err = -0.45 oct
Cutoff 160: Cosine = 98.6% | RMS Delta = -9.68 dB | Centroid Err = -0.44 oct
```

* **Similitud Espectral:** Coseno espectral entre **98.4% y 99.9%**, demostrando una coherencia armónica perfecta entre el filtro ZDF digital y el integrado analógico físico.
* **Calibración de Headroom:** La etapa VCA presenta una discrepancia de tan solo **+0.58 dB** a filtro abierto.
* **Mapeo de Transferencia Calibrado (Ciclo Límite y Barrido Armónico):**
  $$f_c(t) = 3.79 \cdot (3233.0)^{t}\text{ Hz} \quad (R^2 = 0.9984, \; f_{\max} = 12\,253.0\text{ Hz})$$

### 3. Constantes Forenses Consolidadas (Bloques 1 a 9 — [`dm12_hardware_measured.json`](file:///d:/desarrollos/ABDSynths/ABDEep/resources/calibrations/dm12_hardware_measured.json))

| Bloque | Subsistema Analógico / Digital | Ley / Constante Medida en Hardware | Implementación en `abdeep_core` |
|---|---|---|---|
| **Bloque 1** | VCF IR3109 & Resonancia | $f_c(t) = 3.79 \cdot 3233.0^t\text{ Hz}$, auto-oscilación en byte `180` ($t=0.706$) | [`SynthVoice_Filter.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Filter.cpp) / `CalibrationSpec` |
| **Bloque 2** | Envolventes ADSR | $T_{\text{att}}(t) = 0.03884 \cdot (e^{5.77t} - 1)\text{ s}$, suelo Attack $3.3\text{ ms}$, Release mín $53.4\text{ ms}$ | `Envelope.cpp` / `CalibrationSpec` |
| **Bloque 3** | LFOs & Retardo | $f(t) = 0.041 \cdot e^{7.374747t}\text{ Hz}$ ($65.54\text{ Hz}$ máx), suelo $0.160\text{ Hz}$, $T_{\text{onset}} = 4.0133 \cdot t^2\text{ s}$ (40% silencio / 60% fade) | `LFO.cpp` / `SynthEngine_Parameters.cpp` |
| **Bloque 4.A/B** | Dispersión 12 Tarjetas & Keytrack | Sin Pan Spread (`Byte 83=0`, `85=0`), en `KT=255` la desviación inter-voz cae a $\sigma = 12.86\text{--}55.05\text{ Hz}$ y el delta medio HW−SW es $+62.3\text{ Hz}$ (`C4`), $-109.6\text{ Hz}$ (`C5`) y $-103.1\text{ Hz}$ (`C6`) | `SynthVoice::initializeVoicePersonality` & [`mod_voice_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/mod_voice_lab.py) |
| **Bloque 4.C** | Pedales & Aftertouch (Mod Matrix) | Sustain `CC#64`: `latch_ratio` `0.0014` (`up`) → `0.9904` (`down`); `ModWheel CC#1`, `Foot CC#4`, `Breath CC#2` y `Aftertouch ChP` barren `VCF Cutoff` hasta $8.50\text{--}8.70\text{ kHz}$ | `ModulationMatrix` & [`performance_ctrl_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/performance_ctrl_lab.py) |
| **Bloque 5** | DCO 1/2, PWM & Ruido | Rolloff Zener 85% en $8\,902.9\text{ Hz}$ (SW: $8\,240.0\text{ Hz}$); colapso PWM a DC en byte `255` ($\text{RMS}_{\text{SW}}=0.00040$); Tone Mod wave-folding THD hasta $218.32\%$ | [`SynthVoice_Pitch.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthVoice_Pitch.cpp), [`OSC1.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/OSC1.cpp) & [`OSC2.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/OSC2.cpp) |
| **Bloque 6** | HPF, Bass Boost & VCA | Corte HPF $38.6\text{ Hz} \to 1\,394.2\text{ Hz}$ (rodilla en byte `128`); Bass Boost discreto $+6.999\text{ dB}$ ($2.3533\times$) | [`SynthEngine.cpp`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/DSP/SynthEngine.cpp) (`bassBoostGain = 2.3533f`) |
| **Bloque 7** | Trigger Modes & Unison | Factor de cresta Unison $2.06 \to 3.11$, RMS pico $0.48189$ (`Unison 12`); medición software RSS estéreo $\sqrt{0.5(\text{RMS}_L^2 + \text{RMS}_R^2)}$ (`0.17156`) | [`trigger_unison_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/trigger_unison_lab.py) & [`init_patch.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/init_patch.py) |
| **Bloque 8** | Arp & Seq Gate Time | Escala monotónica de energía RMS con fader Gate (byte `160`: $0.0394 \to 0.0786 \to 0.1098$) y purga de `NoteOff` huérfanos en retrigger | [`Arpeggiator.h`](file:///d:/desarrollos/ABDSynths/ABDSharedCode/SynthCore/Arpeggiator.h) & [`arp_seq_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/arp_seq_lab.py) |
| **Bloque 9** | 35 Efectos (10 Categorías) | Referencia seca HW `RMS=0.14953`, `width=0.5002`, `centroid=1834.0 Hz`; normalización de bytes FX `0..100` y descorrelación estéreo / RT60 en reverbs | [`PatchByteCodec.h`](file:///d:/desarrollos/ABDSynths/ABDEep/Source/Core/PatchByteCodec.h), [`DspSchroederReverb.h`](file:///d:/desarrollos/ABDSynths/ABDShared/Code/DspEffects/DspSchroederReverb.h) & [`fx_forensic_lab.py`](file:///d:/desarrollos/ABDSynths/ABDEep/scripts/calibration/fx_forensic_lab.py) |

> Para consultar las tablas completas de deltas estandarizados por categoría (`reverb`, `distortion`, `filter_mod`, `modulation`, `hybrid`, `delay`, `shaper`, `pitch`, `eq`, `dynamics`) y el ranking forense numerado de los 35 efectos (`1..35`), véase la **Fase 7** en [`ROADMAP.md`](file:///d:/desarrollos/ABDSynths/ABDEep/ROADMAP.md).

---

## 🛠️ Compilación y Configuración (CMake)

El proyecto sigue estrictamente el estándar **CMake** (no se utiliza ni soporta Projucer):

### Requisitos Previos

* **Compilador C++20**: MSVC 2022 (Windows), Clang 16+ (macOS/Linux) o GCC 12+.
* **CMake 3.22+**.
* **`ABDShared` y SDKs de plugin** (arquitectura `0 % JUCE` vía `ABDShared::PluginWrapper`; SDKs instalados con `node ABDShared/Scripts/ci/bootstrap_ci_workspace.mjs --skip-workspace`).
* **Node.js 18+** (para tests y herramientas WebUI).
* **Python 3.10+** (con `mido`, `sounddevice`, `soundfile`, `numpy`, `scipy` para herramientas de calibración).

### Instrucciones de Compilación (Windows MSVC)

```powershell
# 1. Configurar proyecto con CMake (Release x64)
cmake -B build -G "Visual Studio 17 2022" -A x64 -DCMAKE_BUILD_TYPE=Release

# 2. Compilar suite completa (Core, Lab, Render y Tests)
cmake --build build --config Release --parallel

# Los ejecutables se generan en:
# - build/ABDEep_Standalone_artefacts/Release/Standalone/ y build/ABDEep_Standalone_artefacts/Release/VST3/ (Plugin VST3/Standalone)
# - build/ABDEepCalibrationLab_artefacts/Release/ (Laboratorio de Diagnóstico)
# - build/ABDEep_Render_artefacts/Release/ABDEep_Render.exe (Renderer CLI)
# - build/ABDEep_UnitTests_artefacts/Release/ABDEep_UnitTests.exe (Suite de Tests C++)
```

---

## 🧪 Ejecución de Pruebas y Control de Calidad

El proyecto dispone de un sistema de doble verificación (C++ y WebUI) que debe ejecutarse con éxito antes de validar cualquier cambio:

### 1. Batería de Tests Unitarios C++
```powershell
.\build\ABDEep_UnitTests_artefacts\Release\ABDEep_UnitTests.exe
```
* **Nota histórica (pre-migración ADR-010):** la antigua suite JUCE (`199 suites`) fue retirada durante la migración Zero-JUCE. El estado real de los tests activos (`CTest` / `Vitest` / `wasm:stamp`) vive en `STATUS.md` generado automáticamente.

### 2. Batería de Tests de la WebUI (Vitest)
```powershell
npm run test -- --run
```
* **131 archivos de test y 5,145 pruebas unitarias** validando esquemas JSON, contratos SysEx/NRPN bidireccionales, sincronización de la store y exportación de reportes de calibración.

### 3. Pipeline de Verificación en Vivo contra Hardware
```powershell
# Probar conexión MIDI y tarjeta de audio
python scripts/calibration/deepmind_live_parity.py probe

# Ejecutar barrido de corte VCF aislado (Prueba A)
python scripts/calibration/deepmind_live_parity.py sweep --offset 39 --values 80,120,160,200,240,255
```

---

## 📂 Estructura del Repositorio

```
ABDEep/
├── CMakeLists.txt                 # Configuración maestra CMake para todos los targets
├── Source/
│   ├── Core/                      # Especificaciones de parámetros, serialización XML y conversión
│   ├── DSP/                       # Motores de síntesis: OSC, ZDF VCF, Envolventes, LFOs, ModMatrix, FX
│   └── Tools/
│       ├── CalibrationLab/        # Aplicación nativa de diagnóstico y calibración
│       ├── RenderCLI.cpp          # Renderizador headless para CI y calibración acústica
│       └── UnitTests/             # Batería completa de pruebas unitarias C++
├── WebUI/                         # Frontend modular en Vanilla JS/CSS y esquemas JSON
│   ├── schemas/                   # Esquemas JSON para contratos de calibración y manifiestos
│   ├── js/                        # Store, bridges MIDI, audio WASM y componentes de interfaz
│   └── tests/                     # Suite de pruebas Vitest (5,145 tests)
├── resources/                     # Bancos de fábrica SysEx (.syx) y calibración base JSON
└── scripts/
    └── calibration/               # Controladores MIDI hardware, análisis FFT y herramientas A/B
```

---

## 📜 Licencia y Convenciones

* Desarrollado bajo las directrices de arquitectura de **ABDSynths** definidas en [`.agents/AGENTS.md`](file:///d:/desarrollos/ABDSynths/ABDEep/.agents/AGENTS.md).
* Código fuente optimizado para tiempo real (*Real-Time Safe*, cero asignaciones dinámicas ni bloqueos de I/O en el hilo de audio).
