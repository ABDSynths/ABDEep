# 🗺️ Mapa de Parámetros, Direccionamiento MIDI/NRPN/SysEx y Ruteo de Conexiones DSP (DeepMind 12 vs ABDEep)

> **Fecha:** 2026-11-10  
> **Propósito:** Documento de referencia técnica y guía de validación para la sesión de calibración con hardware real DeepMind 12.  
> **Alcance:** Mapa completo de parámetros de síntesis, direccionamiento MIDI (CC, NRPN, Offset SysEx de 242/291 bytes), matriz de modulación (fuentes y destinos) y conexiones de flujo de señal en el motor DSP C++.

---

## 🎛️ 1. Mapa de Parámetros de Síntesis y Enrutamiento MIDI

> **Estructura del Mensaje SysEx del DeepMind 12 (291 bytes total):**
> - Cabecera: `F0 00 20 32 20 [DevID] [Cmd] [Ver] [Bank] [Program]` (bytes 0–9).
> - Payload de Parámetros: 242 bytes empaquetados en formato 7-bit MIDI (bytes 10–289).
> - Cierre: `F7` (byte 290).

### 1.1 DCO 1 & DCO 2 (Osciladores y Portamento)

| Parámetro | SysEx Offset (242 B) | NRPN | CC (si aplica) | Tipo / Rango | Rango Físico / Comportamiento | Conexión en DSP (`SynthVoice_Pitch.cpp`) |
|---|---|---|---|---|---|---|
| **OSC 1 Saw Enable** | 19 | 19 | — | toggle (0-1) | 0=Saw Off, 1=Saw On | Habilita rampa DCO1 PolyBLEP |
| **OSC 1 Pulse Enable** | 18 | 18 | — | toggle (0-1) | 0=Pulse Off, 1=Pulse On | Habilita pulso DCO1 PolyBLEP |
| **OSC 1 Pulse Width** | 12 | 12 | CC 102 | value (0-255) | 0..100% PWM base | Modula fase del pulso PolyBLEP |
| **OSC 1 PWM Source** | 16 | 16 | — | enum (0-5) | 0=Manual, 1=LFO1, 2=LFO2, 3=Env1, 4=Env2, 5=Env3 | Fuente moduladora de ancho de pulso |
| **OSC 1 Range** | 14 | 14 | — | enum (0-2) | 0=16', 1=8', 2=4' | Octava base de DCO1 |
| **OSC 1 Pitch Mod Depth** | 21 | 21 | — | value (0-255) | 0..100% profundidad | Escala LFO/Env modulando frecuencia DCO1 (`kOscPitchModFullRangeSemitones = 4.92f`, ±0.41 octavas) |
| **OSC 1 Pitch Mod Select** | 22 | 22 | — | enum (0-6) | 0=LFO1, 1=LFO2, 2=Env1, 3=Env2, 4=Env3, 5=LFO1Uni, 6=LFO2Uni | Selector de fuente interna de modulación de pitch |
| **OSC 1 PWM Depth** | 25 | 25 | CC 103 | value (0-255) | 0..100% excursión PWM | Modula ancho de pulso con LFO/Env asignado |
| **OSC 2 Range** | 15 | 15 | — | enum (0-2) | 0=16', 1=8', 2=4' | Octava base de DCO2 |
| **OSC 2 Level** | 26 | 26 | CC 104 | value (0-255) | 0..100% volumen | Ganancia de entrada a suma DCO2 |
| **OSC 2 Pitch (Coarse)** | 27 | 27 | CC 105 | value (0-255) | ±12 / ±24 semitonos | Afinación relativa respecto a DCO1 |
| **OSC 2 Tone Mod Depth** | 28 | 28 | CC 106 | value (0-255) | 0..100% onda compleja | Control de onda pulsada y sincronización suave |
| **OSC 2 Tone Mod Source**| 17 | 17 | — | enum (0-5) | 0=Manual, 1=LFO1, 2=LFO2, 3=Env1, 4=Env2, 5=Env3 | Fuente de modulación de tono DCO2 |
| **OSC 2 Pitch Mod Depth** | 29 | 29 | — | value (0-255) | 0..100% profundidad | Modulación de pitch DCO2 (`kOscPitchModFullRangeSemitones = 4.92f`) |
| **OSC 2 Pitch Mod Select** | 32 | 32 | — | enum (0-6) | Idem OSC 1 (0..6) | Selector de fuente modulación DCO2 |
| **Sub Level** | 11 | 11 | CC 107 | value (0-255) | 0..100% sub-oscilador | Onda cuadrada -1 octava añadida al bus |
| **Noise Level** | 33 | 33 | CC 108 | value (0-255) | 0..100% ruido analógico | Generador pseudo-aleatorio filtrado (RC Zener 8.9 kHz) |
| **Portamento Time** | 34 | 34 | CC 5 | value (0-255) | 0 ms .. 10 s | Tiempo de deslizamiento entre notas consecutivas |
| **Portamento Mode** | 35 | 35 | CC 65 | enum (0-13) | Fixed Rate / Fixed Time, Fingered/Normal | Curva de portamento en `SynthVoice_Pitch.cpp` |
| **OSC 1 PM Mode** | 38 | 38 | — | toggle (0-1) | 0=OSC 1+2, 1=OSC 1 Only | Aplica Pitch Mod a ambos o solo DCO1 |

---

### 1.2 VCF & HPF (Filtros Analógicos)

| Parámetro | SysEx Offset | NRPN | CC | Tipo / Rango | Rango Físico / Comportamiento | Conexión en DSP (`SynthVoice_Filter.cpp`, `SynthEngine.cpp`) |
|---|---|---|---|---|---|---|
| **VCF Cutoff** | 39 | 39 | CC 74 | value (0-255) | ~21.5 Hz .. ~22.0 kHz (Curva OTA IR3109 cuártica calibrada) | `targetCutoffLvl` suavizado exponencialmente; matriz dst 17 escala por `0.83f` (pendiente HIL); LFO modula en octavas (`evalVcfLfoDepthOctaves`) |
| **HPF Cutoff** | 40 | 40 | CC 75 | value (0-255) | 38.6 Hz .. 2383.1 Hz (LUT de 256 puntos medida en HW; techo a raw 255) | HPF estéreo post-VCA (Global común) |
| **VCF Resonance** | 41 | 41 | CC 71 | value (0-255) | 0 .. Auto-oscilación analógica pura | Ganancia de retroalimentación 4-Pole / 2-Pole |
| **VCF Env Depth** | 42 | 42 | CC 79 | unipolar (0-255) + INVERT (50) | 0..100% profundidad unipolar (0..1.0); el signo lo da Byte 50 INVERT (0=-1, 1=+1) | `velScaledEnvDepth` modulando frecuencia de corte |
| **VCF Env Velocity Sens** | 43 | 43 | — | value (0-255) | 0..100% sensibilidad | Escala dinámica: `(1 - velSens + velSens * vel)` |
| **VCF Pitch Bend Depth** | 44 | 44 | — | bipolar (0-255) | Centro 128 (±0.25 en unidades de fader OTA) | Pitch Bend modula directamente frecuencia de corte |
| **VCF LFO Depth** | 45 | 45 | CC 76 | value (0-255) | 0..100% (LUT empírica `kVcfLfoDepthOctavesTable`, hasta 1.088 oct) | Excursión logarítmica moduladora del LFO seleccionado |
| **VCF LFO Select** | 46 | 46 | — | toggle (0-1) | 0=LFO1, 1=LFO2 | Fuente que alimenta `vcfLfoDepth` |
| **VCF Key Tracking** | 49 | 49 | — | value (0-255) | 0..100% seguimiento de teclado | Offset CV OTA (`keytrackCvOffset`) + tracking multiplicativo 1:1/oct respecto a C4 |
| **VCF Env Polarity** | 50 | 50 | — | toggle (0-1) | 0=Invertida (-1), 1=Normal (+1) | Invierte la dirección de modulación de Env 2 |
| **VCF 2/4 Pole Mode** | 51 | 51 | — | toggle (0-1) | 0=4-Pole (24 dB/oct), 1=2-Pole (12 dB/oct) | Modos de cascada OTA (IR3109) |
| **HPF Boost Enable** | 52 | 52 | — | toggle (0-1) | 0=Off, 1=Bass Boost On (+12 dB a 50 Hz) | Refuerzo analógico tipo Juno-106 en paso-altos |

---

### 1.2.1 Piso del VCF y zona muerta del OTA (medido)

El VCF del DM12 es un OTA (IR3109). Por debajo de cierto umbral de polarización el OTA no conduce: la salida cae a ruido de fondo y no hay auto-oscilación, aunque la resonancia esté al máximo. Medido con osciladores y ruido a 0% y resonancia 235 (`scratch/live/hardware_freeze_session/ANALYSIS_REPORT.md`, §2):

| Modo | Cutoff raw | Hardware | Software |
|---|:---:|---|---|
| 4-Pole | 0 | auto-oscila 21.5 Hz (−36.7 dBFS) | — |
| 4-Pole | 10–40 | **OTA bloqueado**, −72.6…−72.8 dBFS | sigue auto-oscilando: 21.5 / 24.2 / 26.9 Hz |
| 4-Pole | 60 | auto-oscila 35.0 Hz (−22.7 dBFS) | 35.0 Hz (Δ +0.0 Hz) |
| 2-Pole | 0 | auto-oscila 21.5 Hz (−42.9 dBFS) | — |
| 2-Pole | 10–40 | **OTA bloqueado**, −70.3…−72.0 dBFS | — |
| 2-Pole | 60 | auto-oscila 32.3 Hz (−45.3 dBFS) | — |

- **Esquina inferior = 21.5 Hz** (`kVcfFloorHz` en `Source/DSP/SynthVoice_Filter.cpp`). Es el valor medido de auto-oscilación a cutoff 0, idéntico en 4-pole y 2-pole. Antes el clamp era un 19.5 Hz sin respaldo de medición.
- La ley polinómica del OTA vale 18.5 Hz en x=0, es decir *por debajo* del piso físico: el clamp es lo que fija la esquina, no la ley. Por eso el cutoff se queda clavado en 21.5 Hz hasta raw ≈ 25, donde la ley ya supera el piso.
- **Zona muerta (raw 10–40)**: el hardware queda mudo a −66…−73 dBFS porque la polarización del OTA no alcanza el umbral de conducción. El software todavía no la reproduce — sigue auto-oscilando en ese tramo (21.5–26.9 Hz) — y el clamp de piso no la modela: solo garantiza que, cuando el filtro sí oscila, lo haga en la frecuencia medida.
- El keytracking también respeta `kVcfFloorHz`: tocar por debajo de C4 con cutoff a 0 ya no baja el filtro a 10 Hz.

### 1.3 Envolventes 1 (VCA), 2 (VCF) y 3 (Mod)

| Parámetro (Env 1 / 2 / 3) | SysEx Offsets | NRPN (1/2/3) | CC (Env1 / Env2) | Tipo | Rango Físico | Conexión DSP (`SynthVoice_Lifecycle.cpp`, `Envelope.h`) |
|---|---|---|---|---|---|---|
| **Attack Time** | 53 / 62 / 71 | 53 / 62 / 71 | CC 73 (Env1) | value (0-255) | 2 ms .. 10 s | Tiempo de rampa inicial hacia 1.0 |
| **Decay Time** | 54 / 63 / 72 | 54 / 63 / 72 | CC 80 (Env2) | value (0-255) | 2 ms .. 10 s | Tiempo de caída hacia nivel de Sustain |
| **Sustain Level** | 55 / 64 / 73 | 55 / 64 / 73 | CC 81 (Env2) | value (0-255) | 0.0 .. 1.0 (Amplitud) | Nivel sostenido mientras Gate = ON |
| **Release Time** | 56 / 65 / 74 | 56 / 65 / 74 | CC 72 (Env1) | value (0-255) | 2 ms .. 10 s | Tiempo de caída hacia 0.0 tras Note Off |
| **Trigger Mode** | 57 / 66 / 75 | 57 / 66 / 75 | — | enum (0-4) | Key (0), LFO1 (1), LFO2 (2), Loop (3), Seq (4) | Modo de disparo y re-trigger automático |
| **Attack Curve** | 58 / 67 / 76 | 58 / 67 / 76 | — | value (0-255) | 0=RC Exp (`1-(1-p)^e`), 128=Lin, 255=Slow/Log (`p^e`) | Curva de transferencia de ataque en `EnvelopeAnalog.cpp` |
| **Decay Curve** | 59 / 68 / 77 | 59 / 68 / 77 | — | value (0-255) | 0=Steep/Exp (`1-(1-p)^e`), 128=Lin, 255=Slow/Log | Curva de transferencia de caída |
| **Sustain Curve** | 60 / 69 / 78 | 60 / 69 / 78 | — | value (0-255) | <128=Decay hacia 0 (Sustain Slope), 128=Plano, >128=Swell hacia 1.0 | Pendiente continua durante `Stage::kSustain` (verificado en HIL 3B) |
| **Release Curve** | 61 / 70 / 79 | 61 / 70 / 79 | — | value (0-255) | 0=Steep/Exp (`1-(1-p)^e`), 128=Lin, 255=Slow/Log | Curva de caída de relajación |

---

### 1.4 LFO 1 y LFO 2

| Parámetro (LFO 1 / 2) | SysEx Offsets | NRPN (1/2) | CC (LFO1 / LFO2) | Tipo | Rango Físico | Conexión DSP (`LFO.h`, `SynthEngine.cpp`) |
|---|---|---|---|---|---|---|
| **Rate** | 0 / 7 | 0 / 7 | CC 77 (LFO1) | value (0-255) | 0.041 Hz .. 65 Hz (o sincro Arp/BPM) | Frecuencia del oscilador de modulación (Byte 0 = LFO1 Rate, Byte 7 = LFO2 Rate) |
| **Delay Time** | 1 / 8 | 1 / 8 | — | value (0-255) | 0 ms .. 10 s | Retardo antes de la entrada del LFO |
| **Waveform Shape** | 2 / 9 | 2 / 9 | — | enum (0-6) | Sine, Tri, Square, Ramp Up, Ramp Down, S&H, S&G | Generador de forma de onda pura |
| **Key Sync** | 3 / 10 | 3 / 10 | — | toggle (0-1) | 0=Off (Free Run), 1=On (Reset en Note On) | Resetea fase del oscilador al pulsar tecla |
| **Arp Sync** | 4 / 11 | 4 / 11 | — | toggle (0-1) | 0=Manual Hz, 1=Sincronizado a divisiones BPM | Divide reloj según tabla de 20 ratios oficiales |
| **Mono Mode** | 5 / 12 | 5 / 12 | — | value (0-255) | 0=Poly, 1=Mono, 2..255=Spread | Distribución de fase entre voces |
| **Slew Rate** | 6 / 13 | 6 / 13 | — | value (0-255) | 0..100% suavizado | Filtro pasobajos aplicado a la onda del LFO |

---

### 1.5 Asignación de Voz, Unison, Drift y VCA

| Parámetro | SysEx Offset | NRPN | CC | Tipo | Rango | Conexión DSP (`SynthEngine_MIDI.cpp`, `SynthVoice_Process.cpp`) |
|---|---|---|---|---|---|---|
| **Voice Mode** | 85 | 85 | — | enum (0-12) | Poly (0), Uni 2..12 (1-5), Mono (6), Mono 2..6 (7-10), Poly 6/8 (11-12) | Configuración de robo y asignación polifónica/monofónica |
| **Note Priority** | 84 | 84 | — | enum (0-2) | 0=Lowest, 1=Highest, 2=Last | Prioridad de ejecución de notas en modos mono |
| **Trigger Mode** | 86 | 86 | — | enum (0-3) | 0=Mono, 1=Retrigger, 2=Legato, 3=One-shot | Comportamiento del Gate y reinicio de envolventes |
| **Unison Detune** | 87 | 87 | — | value (0-255) | 0 .. ±50 Cents (según tabla Unison) | Detuning estático simétrico entre capas de voces |
| **Voice Drift** | 88 | 88 | — | value (0-255) | 0..100% inestabilidad analógica | Variación errática de pitch en cada oscilador |
| **Parameter Drift**| 89 | 89 | — | value (0-255) | 0..100% fluctuación térmica | Drift aplicado a VCF Cutoff y Resonancia |
| **Drift Rate** | 90 | 90 | — | value (0-255) | 0.01 Hz .. 2.0 Hz | Velocidad de deriva aleatoria del modelo térmico |
| **VCA Level** | 80 | 80 | CC 7 | value (0-255) | 0.0 .. 1.0 (Ganancia) | Volumen base del amplificador de la voz |
| **VCA Env Depth** | 81 | 81 | — | value (0-255) | 0..100% modulación Env 1 | Cantidad de Env 1 aplicada a la amplitud |
| **VCA Vel Sens** | 82 | 82 | — | value (0-255) | 0..100% respuesta a velocidad | Escala dinámica de ganancia por velocidad MIDI |
| **VCA Pan Spread** | 83 | 83 | CC 10 | bipolar (0-255) | Centro en 128 (Estrecho .. Amplio) | Apertura estéreo de las voces en el campo estéreo |

---

## 🔀 2. Matriz de Modulación: Direccionamiento Oficial (Hardware DM12)

La matriz dispone de **8 ranuras independientes**, configuradas cada una por **3 bytes de control** en el SysEx (Offsets 93–116):
- `Byte 0 (93 + 3*n)`: **Fuente de Modulación** (`0..22`).
- `Byte 1 (94 + 3*n)`: **Destino de Modulación** (`0..129`).
- `Byte 2 (95 + 3*n)`: **Profundidad Bipolar** (`0..255`, donde 128 = 0.0 neutral).

### 2.1 Fuentes de Modulación Oficiales (`ModSource`)

| Código HW | Nombre Oficial | Tipo de Señal | Comportamiento en DSP |
|---|---|---|---|
| **0** | `None` | Nula | Sin modulación (0.0) |
| **1** | `Pitch Bend` | Bipolar (-1.0 .. +1.0) | Rueda de Pitch Bend |
| **2** | `Mod Wheel` | Unipolar (0.0 .. 1.0) | CC 1 |
| **3** | `Foot Ctrl` | Unipolar (0.0 .. 1.0) | CC 4 |
| **4** | `BreathCtrl` | Unipolar (0.0 .. 1.0) | CC 2 |
| **5** | `Pressure` | Unipolar (0.0 .. 1.0) | Aftertouch de Canal o Polifónico |
| **6** | `Expression` | Unipolar (0.0 .. 1.0) | Pedal de Expresión (CC 11 en manual; en firmware DM12 v1.1.2 mapeado como LFO 1 en tabla compacta de 23 fuentes) |
| **7** | `LFO 1` | Bipolar (-1.0 .. +1.0) | Señal simétrica de LFO 1 |
| **8** | `LFO 2` | Bipolar (-1.0 .. +1.0) | Señal simétrica de LFO 2 |
| **9** | `Env 1` | Unipolar (0.0 .. 1.0) | Envolvente VCA |
| **10** | `Env 2` | Unipolar (0.0 .. 1.0) | Envolvente VCF |
| **11** | `Env 3` | Unipolar (0.0 .. 1.0) | Envolvente Mod |
| **12** | `Note Num` | Unipolar (0.0 .. 1.0) | Seguimiento de nota de teclado (0..127 / 127) |
| **13** | `Note Vel` | Unipolar (0.0 .. 1.0) | Velocidad de ataque Note On |
| **14** | `Note Off Vel / Ctrl Seq` | Bipolar (-1.0 .. +1.0) | En manual: Note Off Vel (14), Ctrl Seq (15). En byte firmware DM12: 13=Ctrl Seq |
| **15** | `LFO 1 (Uni)` | Unipolar (0.0 .. 1.0) | Rectificación unipolar `(LFO1 * 0.5 + 0.5)` |
| **16** | `LFO 2 (Uni)` | Unipolar (0.0 .. 1.0) | Rectificación unipolar `(LFO2 * 0.5 + 0.5)` |
| **17** | `LFO 1 (Fade)`| Bipolar (-1.0 .. +1.0) | LFO 1 escalado por su rampa de Delay |
| **18** | `LFO 2 (Fade)`| Bipolar (-1.0 .. +1.0) | LFO 2 escalado por su rampa de Delay |
| **19** | `Voice Num` | Unipolar (0.0 .. 1.0) | Índice normalizado de la voz (0..11 / 11) |
| **20** | `Uni Voice` | Bipolar (-1.0 .. +1.0) | Distribución simétrica de capa Unison |
| **21** | `CC X (115)` | Unipolar (0.0 .. 1.0) | Controlador continuo MIDI CC 115 |
| **22** | `CC Y (116)` | Unipolar (0.0 .. 1.0) | Controlador continuo MIDI CC 116 |
| **23** | `CC Z (117)` | Unipolar (0.0 .. 1.0) | Controlador continuo MIDI CC 117 |

> ⚠️ **Nota Histórica / Discrepancia Manual vs Firmware Real (SysEx):**  
> El manual impreso del DeepMind 12 (§8.9 p. 92–94) describe una lista teórica de **24 fuentes (1–24 + 0=None)** incluyendo *Expression (6)* y *Note Off Vel (14)* de forma independiente. Sin embargo, en la ROM y firmware real (v1.1.2) y en todos los 1024 volcados oficiales del hardware (`resources/hardware_dumps/2026-08-10`), el byte de fuente en SysEx viaja en el rango compacto **0–22** (23 fuentes efectivas), saltándose las fuentes que el hardware no implementó en el motor físico (como se detalla y verifica en `docs/mod_matrix_hardware_fidelity.md`). Tanto el motor C++ como la WebUI y los tests de Vitest implementan la correspondencia exacta con el byte del firmware.

---

### 2.2 Destinos de Modulación Clave (0..129)

```
0: None
1..8:   LFO 1/2 Rate, Delay, Slew, Shape
9..16:  OSC 1+2 Pitch (9), OSC 1 Pitch (10), OSC 2 Pitch (11), PWM Depth (13), ToneMod (14), Porta Time (16)
17..20: VCF Freq (17), VCF Res (18), VCF Env (19), VCF LFO (20)
21..55: Env Rates (21), All Attack..Rel (22..25), Env 1..3 Attacks/Decays/Sustains/Releases & Curves (26..55)
56..60: VCA All (56), VCA Active (57), VCA EnvDep (58), Pan Spread (59), VCA Pan (60)
61..69: OSC 2 Level (61), Noise Level (62), HP Freq (63), Unison Detune (64), Drifts (65-67), Arp Gate (68), Seq Slew (69)
71..72: Arp Gate (71), Seq Slew (72)
74..77: FX 1..4 Parameters (modula simultáneamente los 2 parámetros configurados del slot de FX)
78..81: FX 1..4 Levels (modula la ganancia/envío de mezcla de cada efecto muestra a muestra)
```

---

## 🚏 3. Diagrama de Flujo y Conexiones DSP (Signal Chain Architecture)

A continuación se muestra el esquema topológico exacto implementado en el motor C++ (`ABDEep`):

```mermaid
flowchart TD
    subgraph MIDI_ENGINE ["Entrada MIDI & Asignación de Voces"]
        MIDI_IN[Mensajes MIDI / SysEx / CC / NRPN] --> ROUTER[SynthEngine::processBlock]
        ROUTER --> SAMPLES_ACCURATE[Renderizado Sample-Accurate por Segmentos]
        SAMPLES_ACCURATE --> VOICE_ALLOC[VoiceAllocator: Poly / Unison / Mono]
        SAMPLES_ACCURATE --> ARP[Arpeggiator / Poly Chord Engine]
        SAMPLES_ACCURATE --> SEQ[Control Sequencer: 32 Steps Buffer]
    end

    subgraph GLOBAL_MOD ["Moduladores Globales del Motor"]
        LFO1_G[LFO 1 Global Buffer]
        LFO2_G[LFO 2 Global Buffer]
        COMM_SRC[Controladores Comunes: Wheel, AT, Pedales]
    end

    subgraph VOICE_DSP ["Procesamiento por Voz (x12 Voces Paralelas)"]
        DCO1[DCO 1: Saw + PWM PolyBLEP]
        DCO2[DCO 2: Square + ToneMod PolyBLEP]
        SUB[Sub-Oscilador: -1 Octava Cuadrada]
        NOISE[Generador de Ruido Analógico Filtrado]
        
        DCO1 & DCO2 & SUB & NOISE -->|Suma Directa Unitaria| PRE_VCF_SUM[Mezcla Pre-Filtro]
        
        MOD_VOICE[Envolventes 1..3 + LFOs Locales + Thermal Drift] --> MOD_MATRIX[Matriz de Modulación 8 Slots]
        MOD_MATRIX -->|Pitch / PWM| DCO1 & DCO2
        MOD_MATRIX -->|Cutoff / Res / EnvDepth| VCF_OTA
        
        PRE_VCF_SUM --> VCF_OTA[VCF OTA IR3109 ZDF/TPT 2-Pole / 4-Pole]
        VCF_OTA --> VCA_VOICE[VCA por Voz: Ballsy / Transparent]
        MOD_MATRIX -->|VCA Level / Pan / Spread| VCA_VOICE
    end

    subgraph BUS_SUM ["Sumador Master y Filtrado Común"]
        VCA_VOICE -->|Acumulación Estéreo Paneo L/R| STEREO_BUS[Bus Master Estéreo]
        STEREO_BUS --> HPF_GLOBAL[HPF Analógico Continuo 38.6-2383.1 Hz + Bass Boost]
        MOD_MATRIX -->|HP Freq / Arp Gate / Seq Slew| HPF_GLOBAL & ARP & SEQ
    end

    subgraph FX_PROCESSOR ["Procesador Multiefectos (4 Slots en Cadena/Paralelo)"]
        HPF_GLOBAL --> FX_BUS[FX Engine: 4 Slots Configurables]
        MOD_MATRIX -->|FX Param & Level Modulación Muestra a Muestra| FX_BUS
    end

    subgraph MASTER_OUT ["Etapa Final de Salida"]
        FX_BUS --> MASTER_VOL[Master Volume Ramp]
        MASTER_VOL --> SOFTCLIP[Master Soft-Clip Tanh / Headroom]
        SOFTCLIP --> ANALOG_OUT_FILTER[Filtro Analógico Salida 5050 Hz Butterworth 2º Orden]
        ANALOG_OUT_FILTER --> AUDIO_OUT[Salida de Audio Estéreo Final]
    end
```

---

## 🔬 4. Lista de Puntos de Verificación para la Sesión Hardware de Esta Tarde/Noche

1. **Test A/B de Impedancia y Salida Analógica (Filtro 5050 Hz):**
   - Comparar el contenido en frecuencias altas (>8 kHz) entre el Jack TRS Físico del DM12 y el streaming de Audio USB digital.
   - Confirmar si el filtro de 5050 Hz debe mantenerse activo exclusivamente para salidas de línea TRS.
2. **Punto de Saturación OTA en la Suma de Osciladores:**
   - Comprobar con osciloscopio FFT si activar DCO1 + DCO2 + Sub + Noise al 100% genera armónicos de saturación no lineal en la entrada del filtro OTA real o si existe compresión previa.
3. **Calibración de la Sensibilidad a la Velocidad en el VCF (`vcf_env_vel`):**
   - Medir frecuencias de corte resultantes enviando notas C3 a velocidades 30, 64, 100 y 127 para derivar la curva matemática exacta del DAC de control.
4. **Verificación de Envolvente Invertida (`vcf_env_polarity = 0`):**
   - Registrar la respuesta transitoria con cutoff medio para confirmar que el corte de frecuencias inferiores a 4 Hz actúa de forma asintótica.
5. **Alineamiento de Pre-roll de Grabación:**
   - Confirmar que el umbral de disparo de -45 dBFS implementado en `scripts/test_offline_hardware_parity.py` elimina con precisión de submilisegundo el silencio de buffers de audio USB.

---

## 🏆 5. Bitácora de Hallazgos Empíricos Confirmados (Sesión HIL 10/11/2026)

### 5.1 Calibración del LFO (Tasa, Forma y Profundidad)
* **Precisión de Frecuencia (Rate):** De byte 40 a 210 el motor emulado clava la velocidad del hardware con un error medio de solo **0.006 octavas (0.4%)**.
* **Comportamiento no monótono del HW:** El DeepMind 12 presenta ligeras irregularidades en los bordes debido al cuantizado del timer del microcontrolador (b0=0.256 Hz → b40=0.388 Hz → b60=0.250 Hz); el SW mantiene una curva exponencial suave continua.
* **Profundidad de Vibrato (Pitch Mod):** Medido factor $\times 2.44$ de exceso en SW. Corregido fijando `kOscPitchModFullRangeSemitones = 4.92f` (HW 0.141 oct vs SW 0.151 oct, delta +0.07 oct).
* **Profundidad LFO → VCF Cutoff:** El software anterior sobre-modulaba con $14.4\text{ octavas}$ (provocando cortes a $-72\text{ dBFS}$). En el hardware el fader físico modula con un recorrido musical de $3.0\text{ octavas}$ ($10\text{ dB}$ en banda $700\text{--}5000\text{ Hz}$). Corregido aplicando modulación logarítmica multiplicativa en octavas (`kVcfLfoOctPerDepth = 0.70f`).

### 5.2 Desmitificación Forense del Preset A008 y la Ruta Env3
* **Byte 11 = `Note Num`, no `Env 3` (medido 11/11/2026).** La lectura anterior de A008 como "Env 3 → VCF Freq" era un error de la tabla de fuentes que este documento traía desplazada. Medido sobre el equipo: el byte 11 ruteado al destino 9 (OSC 1+2 Pitch) con profundidad 190 da **0 cents en C3** (nota 48), **+581 cents en C4** y **+1163 cents en C5**, es decir vale `(nota - 48) / 12` — octavas desde C3, no `nota / 127`. El motor usaba `nota / 127` (+228/+271/+331 cents) y se corrigió en `SynthVoice_Lifecycle.cpp`. La tabla compacta de 23 fuentes (`6 = LFO 1`, `7 = LFO 2`, `8..10 = Env 1..3`, `11 = Note Num`) queda confirmada: con LFO 1 a 0,99 Hz y LFO 2 a 7,91 Hz, el byte 6 modula a 0,99 Hz y el byte 7 a 7,94 Hz.
* **Ruta `src=11` (Note Num) → `dest=17` (VCF Freq):** activa en HW (abre el filtro; pico 386 Hz frente a 131 Hz de A008 sin ruta), pero **el valor de Note Num en C4 es 1,0 y no 0,47**, así que la modulación de corte es mucho mayor de lo que se creía. El corte base físico en fader 1 sigue teniendo un suelo de ~50–65 Hz.
* **Desmitificación de los 130.5 Hz vs 70 Hz:**
  * En SW, $130.5\text{ Hz}$ es la **fundamental de los osciladores** (nota C4 a 16' con Unison detune).
  * En HW, $64\text{--}74\text{ Hz}$ es el **pico de auto-oscilación resonante del VCF** (excitado por el generador de ruido analógico a nivel 145), que al tener el corte en $\sim 65\text{ Hz}$, supera el HPF ($42\text{ Hz}$) y se vuelve audible.
  * En SW, el corte a fader 1 bajaba hasta $7.7\text{ Hz}$, por lo que el HPF engullía la resonancia y solo dejaba pasar la fundamental del oscilador.
* **Suelo físico del VCF OTA:** A fader 0–1 el filtro analógico físico IR3109 no baja de $\sim 50\text{--}65\text{ Hz}$, mientras que el modelo matemático en SW cerraba hasta $7.7\text{ Hz}$ (3 octavas por debajo del suelo analógico real).
