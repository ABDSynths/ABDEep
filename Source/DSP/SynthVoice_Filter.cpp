#include <cmath>
#include "DSPHelpers.h"
#include "SynthVoice.h"
#if DEEP_TARGET_MODEL >= 2
#include "KorgMS20VCF.h"
#include "MoogLadderVCF.h"
#endif

namespace ABD
{

namespace
{
// Esquina inferior del VCF, medida en hardware: con cutoff a 0 y resonancia en
// auto-oscilación, el OTA (IR3109) oscila a 21.5 Hz en 4-pole y 2-pole. La ley
// polinómica de abajo da 18.5 Hz en x=0, por debajo del piso real del OTA, así
// que este clamp es el que fija la esquina inferior (antes: 19.5 Hz sin medir).
static constexpr float kVcfFloorHz = 21.5f;

// Tabla empírica de profundidad de modulación LFO → VCF Cutoff en octavas.
//
// Medida punto a punto contra hardware físico Behringer DeepMind 12 mediante barrido sistemático
// de 12 profundidades (0..255) a lo largo del recorrido analógico del filtro OTA (IR3109):
//   byte   0 (ratio 0.00) -> 0.0000 oct
//   byte  40 (ratio 0.16) -> 0.0583 oct (respuesta sutil y musical en tramo bajo)
//   byte  80 (ratio 0.31) -> 0.2807 oct
//   byte 120 (ratio 0.47) -> 0.4271 oct
//   byte 160 (ratio 0.63) -> 0.7837 oct (codo no lineal de expansión analógica)
//   byte 180 (ratio 0.71) -> 0.9083 oct (corrige el déficit de 1.3 - 2.8 oct del modelo lineal)
//   byte 200 (ratio 0.78) -> 0.9885 oct
//   byte 255 (ratio 1.00) -> 1.0880 oct (máxima excursión analógica ~16.4 octavas de tilt)
static constexpr float kVcfLfoDepthOctavesTable[256] = {
    0.0000f, 0.0013f, 0.0027f, 0.0040f, 0.0053f, 0.0066f, 0.0080f, 0.0093f,
    0.0106f, 0.0119f, 0.0132f, 0.0146f, 0.0159f, 0.0172f, 0.0186f, 0.0199f,
    0.0212f, 0.0225f, 0.0238f, 0.0252f, 0.0265f, 0.0281f, 0.0297f, 0.0313f,
    0.0329f, 0.0344f, 0.0360f, 0.0376f, 0.0392f, 0.0408f, 0.0424f, 0.0440f,
    0.0456f, 0.0472f, 0.0488f, 0.0503f, 0.0519f, 0.0535f, 0.0551f, 0.0567f,
    0.0583f, 0.0594f, 0.0606f, 0.0617f, 0.0629f, 0.0640f, 0.0651f, 0.0663f,
    0.0674f, 0.0686f, 0.0697f, 0.0708f, 0.0720f, 0.0731f, 0.0743f, 0.0754f,
    0.0765f, 0.0777f, 0.0788f, 0.0800f, 0.0811f, 0.0868f, 0.0925f, 0.0982f,
    0.1039f, 0.1096f, 0.1153f, 0.1210f, 0.1267f, 0.1324f, 0.1381f, 0.1437f,
    0.1494f, 0.1551f, 0.1608f, 0.1665f, 0.1722f, 0.1779f, 0.1836f, 0.1893f,
    0.1950f, 0.1993f, 0.2037f, 0.2080f, 0.2123f, 0.2167f, 0.2210f, 0.2253f,
    0.2297f, 0.2340f, 0.2384f, 0.2427f, 0.2470f, 0.2514f, 0.2557f, 0.2600f,
    0.2644f, 0.2687f, 0.2730f, 0.2774f, 0.2817f, 0.2890f, 0.2962f, 0.3035f,
    0.3108f, 0.3180f, 0.3253f, 0.3326f, 0.3399f, 0.3471f, 0.3544f, 0.3617f,
    0.3689f, 0.3762f, 0.3835f, 0.3907f, 0.3980f, 0.4053f, 0.4126f, 0.4198f,
    0.4271f, 0.4378f, 0.4486f, 0.4593f, 0.4701f, 0.4808f, 0.4916f, 0.5023f,
    0.5131f, 0.5238f, 0.5345f, 0.5453f, 0.5560f, 0.5668f, 0.5775f, 0.5883f,
    0.5990f, 0.6098f, 0.6205f, 0.6313f, 0.6420f, 0.6491f, 0.6562f, 0.6633f,
    0.6703f, 0.6774f, 0.6845f, 0.6916f, 0.6987f, 0.7058f, 0.7128f, 0.7199f,
    0.7270f, 0.7341f, 0.7412f, 0.7483f, 0.7554f, 0.7624f, 0.7695f, 0.7766f,
    0.7837f, 0.7899f, 0.7962f, 0.8024f, 0.8086f, 0.8148f, 0.8211f, 0.8273f,
    0.8335f, 0.8398f, 0.8460f, 0.8522f, 0.8585f, 0.8647f, 0.8709f, 0.8771f,
    0.8834f, 0.8896f, 0.8958f, 0.9021f, 0.9083f, 0.9123f, 0.9163f, 0.9203f,
    0.9243f, 0.9284f, 0.9324f, 0.9364f, 0.9404f, 0.9444f, 0.9484f, 0.9524f,
    0.9564f, 0.9604f, 0.9644f, 0.9685f, 0.9725f, 0.9765f, 0.9805f, 0.9845f,
    0.9885f, 0.9912f, 0.9939f, 0.9966f, 0.9992f, 1.0019f, 1.0046f, 1.0073f,
    1.0100f, 1.0127f, 1.0153f, 1.0180f, 1.0207f, 1.0234f, 1.0261f, 1.0288f,
    1.0315f, 1.0341f, 1.0368f, 1.0395f, 1.0422f, 1.0445f, 1.0467f, 1.0490f,
    1.0512f, 1.0535f, 1.0557f, 1.0580f, 1.0602f, 1.0625f, 1.0648f, 1.0670f,
    1.0693f, 1.0715f, 1.0738f, 1.0760f, 1.0783f, 1.0805f, 1.0828f, 1.0850f,
    1.0873f, 1.0873f, 1.0874f, 1.0874f, 1.0875f, 1.0875f, 1.0876f, 1.0876f,
    1.0877f, 1.0877f, 1.0878f, 1.0878f, 1.0879f, 1.0879f, 1.0880f, 1.0880f,
};

inline float evalVcfLfoDepthOctaves(float normalizedDepth)
{
    const float scaled = std::clamp(normalizedDepth, 0.0f, 1.0f) * 255.0f;
    const int idx = std::clamp(static_cast<int>(scaled), 0, 254);
    const float frac = scaled - static_cast<float>(idx);
    return kVcfLfoDepthOctavesTable[idx]
           + frac * (kVcfLfoDepthOctavesTable[idx + 1] - kVcfLfoDepthOctavesTable[idx]);
}
}  // namespace

float SynthVoice::processFilterSection(const ModulationMatrix &matrix,
                                       float combinedOsc,
                                       float freq1,
                                       float driftCutoff,
                                       float driftResonance,
                                       float velocityValue,
                                       const FilterCalibrationParams &cal)
{
    juce::ignoreUnused(freq1);

    // 1. Resolver modulación de cutoff VCF
    float vcfCutoffMod = matrix.getModulationValue(ModDestination::kFilterCutoff, modSources);

    float env2Value = modSources[(int) ModSource::kEnv2VCF];

    // VCF Env Velocity Sensitivity: la velocity escala la profundidad del envelope VCF

    // vcfEnvDepth es unipolar en hardware DeepMind 12 (0.0=0%, 1.0=100%);
    // la polaridad la controla el botón INVERT (vcfEnvPolarity: 1=Normal +1, 0=Inverted -1).
    const float signedEnvDepth = std::clamp(params.vcfEnvDepth, 0.0f, 1.0f);
    // Polaridad: Normal=+1, Inverted=−1 (botón INVERT del hardware)
    float polarityScale = (params.vcfEnvPolarity == 1) ? 1.0f : -1.0f;
    float effectiveEnvDepth = signedEnvDepth * polarityScale;
    const float envVelScale = 1.0f - params.vcfEnvVel + params.vcfEnvVel * velocityValue;
    const float combinedEnvDepth = std::clamp(signedEnvDepth * envVelScale, 0.0f, 1.0f);
    float velScaledEnvDepth = combinedEnvDepth * polarityScale;

    // Y LA MATRIZ, QUE SON LOS MANDOS DE ARRIBA POR OTRO CAMINO. El 22 y el 23
    // del manual son la profundidad de la envolvente y la del LFO del filtro,
    // pero pidiendo una ruta de la matriz en vez de tocar el mando: se SUMAN a
    // los mandos y no los sustituyen, asi que un patch que los usa sigue
    // respetando lo que el usuario tiene escrito en el panel.
    //
    // Y LA POLARIDAD TAMBIEN SE APLICA A LA MATRIZ. El boton INVERT del
    // hardware es del control y no del origen: si el usuario le dio la vuelta al
    // mando quiere que la envolvente baje el filtro, y que una ruta de la
    // matriz lo suba seria mover algo que no ha pedido.
    const float envProfMatriz = matrix.getModulationValue(ModDestination::kFilterEnvDepth, modSources) * polarityScale;
    const float velScaledEnvDepthTotal = velScaledEnvDepth + envProfMatriz;

    // VCF Pitch Bend Depth: el pitch bend modula el cutoff
    float pitchBendValue = modSources[(int) ModSource::kPitchBend];
    float pitchBendCutoffMod = pitchBendValue * params.vcfPitchBend * cal.pitchBendCutoffScale;

    float lfoCutoffDepth = params.vcfLfoDepth;
    float lfoValue =
        (params.vcfLfoSelect == 0) ? modSources[(int) ModSource::kLFO1] : modSources[(int) ModSource::kLFO2];

    // Drift analógico del filtro: pequeña fluctuación en cutoff y resonancia
    float cutoffDriftMod = driftCutoff * params.paramDrift * cal.cutoffDriftScale;
    float resonanceDriftMod = driftResonance * params.paramDrift * cal.resonanceDriftScale;

    // LFO depth modulado por Aftertouch y Mod Wheel
    const float at = modSources[(int) ModSource::kKeyPressure];
    const float mw = modSources[(int) ModSource::kModWheel];
    float lfoDepthFromAftertouch = params.vcfAftertouchLfo * (at * at);
    float lfoDepthFromModwheel = params.vcfModwheelLfo * (mw * mw);
    float totalLfoDepth = lfoCutoffDepth + lfoDepthFromAftertouch + lfoDepthFromModwheel;

    // Y el 23, que es el mismo mando de LFO pero desde la matriz.
    totalLfoDepth += matrix.getModulationValue(ModDestination::kFilterLfoDepth, modSources);

    // Mapeo musical logarítmico del Cutoff (calibrado)
    // En el hardware DeepMind 12, el destino de matriz 20 (VCF Frequency) suma su excursión
    // en octavas con pendiente de ~1.5x sobre la curva exponencial del filtro OTA.
    // El fader físico VCF LFO y la matriz modulan el cutoff mediante la curva de respuesta analógica
    // calibrada punto a punto contra hardware físico (evalVcfLfoDepthOctaves).
    // El LFO no entra en unidades lineales de fader: un desplazamiento fijo de nivel recorre
    // un número de octavas distinto según dónde esté el fader (la ley OTA no es
    // lineal) y en el extremo bajo satura contra los raíles. Se aplica después, en
    // octavas, sobre el cutoff ya resuelto.
    const float effectiveLfoDepthOct = evalVcfLfoDepthOctaves(totalLfoDepth);
    const float lfoCutoffOct = lfoValue * effectiveLfoDepthOct;
    // KeyTracking y ModDest 17 (kFilterCutoff) se aplican en espacio de octavas tras la
    // tabla OTA (en lugar de espacio lineal de fader, donde el piso plano 0..48 de 21.5 Hz
    // absorbía por completo el desplazamiento en presets de corte bajo como A008).
    const float keyTrackMod = matrix.getModulationValue(ModDestination::kFilterKeyTrack, modSources);
    const float effectiveKeyTrack = std::clamp(params.vcfKeyTrack + keyTrackMod, 0.0f, 1.0f);
    const float noteMidi = (currentMidiNote >= 0) ? (float)currentMidiNote : 60.0f;
    const float keytrackOct = effectiveKeyTrack * ((noteMidi - 48.0f) / 12.0f);
    const float matrixCutoffOct = vcfCutoffMod * 2.93f;

    float targetCutoffLvl = params.vcfCutoff + (env2Value * velScaledEnvDepthTotal)
                            + pitchBendCutoffMod + cutoffDriftMod;
    targetCutoffLvl = std::clamp(targetCutoffLvl, 0.0f, 1.0f);

    // Exponential smoothing on cutoff level (SR-normalized coeff, ~1ms at 44.1 kHz)
    // Prevents zipper noise on fast slider moves while preserving modulation sharpness
    smoothedCutoffLvl += (targetCutoffLvl - smoothedCutoffLvl) * cutoffSmoothCoeff;
    if (!std::isfinite(smoothedCutoffLvl))
        smoothedCutoffLvl = targetCutoffLvl;
    smoothedCutoffLvl = std::clamp(smoothedCutoffLvl, 0.0f, 1.0f);

    const float safeMinHz = std::max(1.0f, cal.vcfMinHz);
    const float safeCurveBase = std::max(1.001f, cal.vcfCurveBase);
    float cutoffHz;
    if (safeMinHz == lastCalVcfMinHz && safeCurveBase == lastCalVcfCurveBase
        && std::abs(smoothedCutoffLvl - lastSmoothedCutoffLvl) < 1.0e-5f)
    {
        cutoffHz = lastCutoffHz;  // steady state — reuse cached pow()
    }
    else
    {
        // Ley de control OTA analógica DM12 (IR3109): tabla de 256 puntos medida punto a punto
        // contra hardware físico DeepMind 12D (lote 16 auto-oscilación pura):
        //   fader 0..48   -> 21.5 Hz (piso físico analógico)
        //   fader 128     -> 209.3 Hz
        //   fader 200     -> 2135.2 Hz
        //   fader 255     -> 8315.2 Hz (techo físico en auto-oscilación por compresión I_abc)
        // Con interpolación lineal exacta (0.0 cents de error en puntos medidos) y
        // extrapolación logarítmica suave si envolvente o matriz empujan xCut > 1.0.
        const float xCut = smoothedCutoffLvl;
        if (xCut <= 0.0f)
        {
            cutoffHz = kVcfFloorHz;
        }
        else if (xCut < 1.0f)
        {
            const float indexF = xCut * 255.0f;
            const int i0 = static_cast<int>(indexF);
            const float frac = indexF - static_cast<float>(i0);
            cutoffHz = (ABD::DSP::kVcfCutoffHzTable[i0]
                       + frac * (ABD::DSP::kVcfCutoffHzTable[i0 + 1] - ABD::DSP::kVcfCutoffHzTable[i0]))
                       * ABD::DSP::kVcfSelfOscTuningRatio;
        }
        else
        {
            // Extrapolación suave por encima de fader 255 (envolventes o modulación positiva)
            const float excess = xCut - 1.0f;
            cutoffHz = std::clamp(ABD::DSP::kVcfCutoffHzTable[255] * ABD::DSP::kVcfSelfOscTuningRatio
                                  * ABD::DSP::fastExp2(excess * 2.432f),
                                  kVcfFloorHz,
                                  22000.0f);
        }
        cutoffHz = std::clamp(cutoffHz, kVcfFloorHz, 22000.0f);
        lastCutoffHz = cutoffHz;
        lastSmoothedCutoffLvl = smoothedCutoffLvl;
        lastCalVcfMinHz = safeMinHz;
        lastCalVcfCurveBase = safeCurveBase;
    }

    // LFO → VCF en octavas, sobre el cutoff ya resuelto por la ley OTA (ver
    // kVcfLfoOctPerDepth). Aplica antes del keytracking: el hardware escala el
    // resultado del LFO con la nota igual que el resto del cutoff.
    if (lfoCutoffOct != 0.0f)
        cutoffHz = std::clamp(cutoffHz * ABD::DSP::fastExp2(lfoCutoffOct),
                              kVcfFloorHz,
                              (float) (sampleRate * 0.45));

    // Keytracking y ModDest 17 en octavas sobre el cutoff resuelto por la ley OTA.
    const float totalOctShift = keytrackOct + matrixCutoffOct;
    if (totalOctShift != 0.0f)
        cutoffHz = std::clamp(cutoffHz * ABD::DSP::fastExp2(totalOctShift),
                              kVcfFloorHz,
                              (float) (sampleRate * 0.45));

    float keyTrackHz = (cutoffHz > lastBaseCutoffHz) ? (cutoffHz - lastBaseCutoffHz) : 0.0f;
    // Almacenar cutoff modulado para el DebugPanel
    lastModVcfCutoffHz = cutoffHz;

    // 2. Sincronizar modos/parámetros del VCF (solo si cambiaron)
#if DEEP_TARGET_MODEL >= 2
    int activeModel = params.vcfModel;
#else
    int activeModel = 0;
    juce::ignoreUnused(activeModel);
#endif
    if (params.vcfPoleMode != lastPoleMode)
    {
        vcf.setPoleMode(params.vcfPoleMode);
        lastPoleMode = params.vcfPoleMode;
    }
#if DEEP_TARGET_MODEL >= 2
    int effectiveOversample = params.vcfOversample == 0 ? 1 : params.vcfOversample == 1 ? 2 : 4;
    if (effectiveOversample != lastOversample)
    {
        vcf.setOversample(effectiveOversample);
        lastOversample = effectiveOversample;
    }
#endif
    if (params.vcfVoicingMode != lastVcfVoicingMode)
    {
        vcf.setMode(params.vcfVoicingMode == 0 ? JunoVCF_ZDF::Mode::DeepMind : JunoVCF_ZDF::Mode::Juno106);
        lastVcfVoicingMode = params.vcfVoicingMode;
    }
#if DEEP_TARGET_MODEL >= 2
    // VCF Model switching: update cached model and propagate settings to the correct filter
    if (activeModel != lastVcfModel)
    {
        // When switching model: clear state of all filters
        vcf.prepare(sampleRate);
        moogVcf.prepare(sampleRate);
        korgVcf.prepare(sampleRate);
        lastVcfModel = activeModel;
    }
    // Sub-mode change: reset the affected filter's state (avoids z1 discontinuity pops)
    if (params.vcfMoogSubMode != lastMoogSubMode)
    {
        moogVcf.prepare(sampleRate);
        lastMoogSubMode = params.vcfMoogSubMode;
    }
    if (params.vcfKorgSubMode != lastKorgSubMode)
    {
        korgVcf.prepare(sampleRate);
        lastKorgSubMode = params.vcfKorgSubMode;
    }
#endif

    // 3. Resolver resonancia
    float filterResMod = matrix.getModulationValue(ModDestination::kFilterResonance, modSources);
    float effectiveRes = std::clamp(params.vcfResonance + filterResMod + resonanceDriftMod, 0.0f, 1.0f);

    // 4. Aplicar cutoff + resonance al modelo de filtro activo
#if DEEP_TARGET_MODEL >= 2
    switch (activeModel)
    {
    case 1:  // Moog Ladder
        moogVcf.setCutoff(cutoffHz);
        moogVcf.setResonance(effectiveRes);
        moogVcf.setPoleMode(params.vcfPoleMode);
        moogVcf.setSubMode(params.vcfMoogSubMode);
        break;
    case 2:  // Korg MS-20
        korgVcf.setCutoff(cutoffHz);
        korgVcf.setResonance(effectiveRes);
        korgVcf.setPoleMode(params.vcfPoleMode);
        korgVcf.setSubMode(params.vcfKorgSubMode);
        break;
    default:  // DM12 OTA
        vcf.setCutoff(cutoffHz);
        vcf.setResonance(effectiveRes);
        break;
    }
#else
    vcf.setCutoff(cutoffHz);
    vcf.setResonance(effectiveRes);
#endif

    // 5. Procesar a través del modelo de filtro activo
#if DEEP_TARGET_MODEL >= 2
    float filtered;
    switch (activeModel)
    {
    case 1:
        filtered = moogVcf.process(combinedOsc);
        break;
    case 2:
        filtered = korgVcf.process(combinedOsc);
        break;
    default:
        filtered = vcf.process(combinedOsc);
        break;
    }
#else
    float filtered = vcf.process(combinedOsc);
#endif

    // 6. HPF (diagnóstico). El filtrado HPF real se aplica en el bus global del
    //    motor, post-VCA y post-suma de voces (hardware: VCF → VCA → SUM → HPF → FX,
    //    destino de modulación "common"). Aquí solo se resuelve el cutoff para el
    //    DebugPanel / Calibration Lab.
    float hpfCutoffMod = matrix.getModulationValue(ModDestination::kFilterHPFCutoff, modSources);
    float hpfCutoffHz = std::clamp(params.hpfCutoff + hpfCutoffMod * cal.hpfModScaleHz, cal.hpfMinHz, cal.hpfMaxHz);

    // 7. Almacenar valores de diagnóstico intermedios
    if (params.vcfCutoff != lastDiagVcfCutoff)
    {
        const float xBase = std::clamp(params.vcfCutoff, 0.0f, 1.0f);
        const float octBase =
            ((((-12.6486f * xBase + 14.7861f) * xBase + 6.6440f) * xBase + 1.4643f) * xBase) + 4.2104f;
        lastBaseCutoffHz = std::clamp(ABD::DSP::fastExp2(octBase), kVcfFloorHz, 22000.0f);
        lastDiagVcfCutoff = params.vcfCutoff;
    }
    lastEffectiveCutoffHz = cutoffHz;
    lastVcfResonance = effectiveRes;
    lastEnvDepthSign = effectiveEnvDepth;
    lastKeytrackHz = keyTrackHz;
    lastHpfCutoffHz = hpfCutoffHz;
    lastLfo1Value = modSources[(int) ModSource::kLFO1];
    lastLfo2Value = modSources[(int) ModSource::kLFO2];
    lastEnv1Value = modSources[(int) ModSource::kEnv1VCA];
    lastEnv2Value = env2Value;
    lastDriftHz = cutoffDriftMod;
    lastCutoffFromEnv = env2Value * velScaledEnvDepth;
    lastCutoffFromLfo = lfoCutoffOct;  // octavas, no unidades de fader
    lastCutoffFromDrift = cutoffDriftMod;
    lastCutoffFromKeytrack = keyTrackHz;

    return filtered;
}

}  // namespace ABD
