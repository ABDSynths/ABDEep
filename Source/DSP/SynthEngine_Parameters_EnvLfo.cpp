#include <algorithm>
#include <cmath>
#include "SynthEngine.h"

namespace ABD
{
namespace
{
// Piecewise log-linear interpolation calibrated directly against physical DM12 HW
float evalHardwareEnvTimeSec(float paramIdTimeSec) noexcept
{
    const float t = std::clamp(paramIdTimeSec / 10.0f, 0.0f, 1.0f);
    static constexpr float kAnchorT[] = {0.0f,
                                         15.0f / 255.0f,
                                         32.0f / 255.0f,
                                         48.0f / 255.0f,
                                         64.0f / 255.0f,
                                         80.0f / 255.0f,
                                         103.0f / 255.0f,
                                         128.0f / 255.0f,
                                         160.0f / 255.0f,
                                         180.0f / 255.0f,
                                         197.0f / 255.0f,
                                         220.0f / 255.0f,
                                         1.0f};
    static constexpr float kAnchorLog[] = {-6.0323f,
                                           -4.0174f,
                                           -1.8326f,
                                           -1.1394f,
                                           -0.7985f,
                                           -0.5108f,
                                           -0.1625f,
                                           0.0198f,
                                           0.4947f,
                                           1.0716f,
                                           1.9416f,
                                           2.7701f,
                                           3.0910f};
    for (int i = 0; i < 12; ++i)
    {
        if (t <= kAnchorT[i + 1])
        {
            const float u = (t - kAnchorT[i]) / (kAnchorT[i + 1] - kAnchorT[i]);
            return std::clamp(std::exp(kAnchorLog[i] + u * (kAnchorLog[i + 1] - kAnchorLog[i])), 0.001f, 30.0f);
        }
    }
    return 22.0f;
}

struct EnvParamIds
{
    const char *att, *dec, *sus, *rel;
    const char *attC, *decC, *susC, *relC;
};

static constexpr EnvParamIds kEnvIds[3] = {{"env1_attack",
                                            "env1_decay",
                                            "env1_sustain",
                                            "env1_release",
                                            "env1_attack_curve",
                                            "env1_decay_curve",
                                            "env1_sustain_curve",
                                            "env1_release_curve"},
                                           {"env2_attack",
                                            "env2_decay",
                                            "env2_sustain",
                                            "env2_release",
                                            "env2_attack_curve",
                                            "env2_decay_curve",
                                            "env2_sustain_curve",
                                            "env2_release_curve"},
                                           {"env3_attack",
                                            "env3_decay",
                                            "env3_sustain",
                                            "env3_release",
                                            "env3_attack_curve",
                                            "env3_decay_curve",
                                            "env3_sustain_curve",
                                            "env3_release_curve"}};
}  // namespace

void SynthEngine::updateEnvAndLfoParameters(juce::AudioProcessorValueTreeState &apvts, LfoBlockSyncState &syncState)
{
    // Hardware DM12 Decay/Release (D=165, R=165 -> ~1.60 s vs 1.894 s Attack table).
    constexpr float kEnvDecayReleaseScale = 0.845f;

    for (int idx = 0; idx < 3; ++idx)
    {
        const auto &ids = kEnvIds[idx];
        const float rawAtt = getApvtsFloat(apvts, ids.att);
        const float rawDec = getApvtsFloat(apvts, ids.dec);
        const float rawSus = getApvtsFloat(apvts, ids.sus);
        const float rawRel = getApvtsFloat(apvts, ids.rel);
        const float rawAttC = getApvtsFloat(apvts, ids.attC);
        const float rawDecC = getApvtsFloat(apvts, ids.decC);
        const float rawSusC = getApvtsFloat(apvts, ids.susC);
        const float rawRelC = getApvtsFloat(apvts, ids.relC);

        auto &entry = lastEnvs[static_cast<size_t>(idx)];
        const bool changed = !envCacheInitialized || rawAtt != entry.att || rawDec != entry.dec || rawSus != entry.sus
                             || rawRel != entry.rel || rawAttC != entry.attC || rawDecC != entry.decC
                             || rawSusC != entry.susC || rawRelC != entry.relC;
        syncState.envChanged[idx] = changed;

        if (changed)
        {
            entry.att = rawAtt;
            entry.dec = rawDec;
            entry.sus = rawSus;
            entry.rel = rawRel;
            entry.attC = rawAttC;
            entry.decC = rawDecC;
            entry.susC = rawSusC;
            entry.relC = rawRelC;
            entry.attSec = evalHardwareEnvTimeSec(domainOfCached(apvts, ids.att, rawAtt));
            entry.decSec = evalHardwareEnvTimeSec(domainOfCached(apvts, ids.dec, rawDec)) * kEnvDecayReleaseScale;
            entry.susLvl = rawSus;
            entry.relSec = evalHardwareEnvTimeSec(domainOfCached(apvts, ids.rel, rawRel)) * kEnvDecayReleaseScale;
            entry.attCurve = domainOfCached(apvts, ids.attC, rawAttC);
            entry.decCurve = domainOfCached(apvts, ids.decC, rawDecC);
            entry.susCurve = domainOfCached(apvts, ids.susC, rawSusC);
            entry.relCurve = domainOfCached(apvts, ids.relC, rawRelC);
        }
    }
    envCacheInitialized = true;

    // LFOs: ley física canónica DM12 unificada en spec y Classic: 0.041*e^(7.374747t).
    syncState.rawRate1 = getApvtsFloat(apvts, "lfo1_rate");
    syncState.rawRate2 = getApvtsFloat(apvts, "lfo2_rate");
#if DEEP_TARGET_MODEL >= 2
    syncState.rateHz1 = domainOfCached(apvts, "lfo1_rate", syncState.rawRate1);
    syncState.rateHz2 = domainOfCached(apvts, "lfo2_rate", syncState.rawRate2);
#else
    static constexpr float kDefaultRateScale = 0.041f;
    static constexpr float kDefaultRateExp = 7.374747f;
    static constexpr float kHardwareRateFloorHz = 0.160f;  // Bloque 3: Suelo de seguridad analógico DM12
    syncState.rateHz1 =
        std::max(kHardwareRateFloorHz, kDefaultRateScale * std::exp(kDefaultRateExp * syncState.rawRate1));
    syncState.rateHz2 =
        std::max(kHardwareRateFloorHz, kDefaultRateScale * std::exp(kDefaultRateExp * syncState.rawRate2));
#endif
    syncState.delaySec1 = domainOfCached(apvts, "lfo1_delay", getApvtsFloat(apvts, "lfo1_delay"));
    syncState.delaySec2 = domainOfCached(apvts, "lfo2_delay", getApvtsFloat(apvts, "lfo2_delay"));
    syncState.slew1 = getApvtsFloat(apvts, "lfo1_slew");
    syncState.slew2 = getApvtsFloat(apvts, "lfo2_slew");
    syncState.shape1 = getApvtsInt(apvts, "lfo1_shape");
    syncState.shape2 = getApvtsInt(apvts, "lfo2_shape");
    syncState.keySync1 = getApvtsBool(apvts, "lfo1_key_sync");
    syncState.keySync2 = getApvtsBool(apvts, "lfo2_key_sync");
#if DEEP_TARGET_MODEL >= 2
    syncState.extMode1 = getApvtsBool(apvts, "lfo1_ext_mode");
    syncState.extMode2 = getApvtsBool(apvts, "lfo2_ext_mode");
    syncState.tempoSync1 = getApvtsBool(apvts, "lfo1_tempo_sync");
    syncState.tempoSync2 = getApvtsBool(apvts, "lfo2_tempo_sync");
    syncState.syncDiv1 = std::clamp(getApvtsInt(apvts, "lfo1_sync_div"), 0, 19);
    syncState.syncDiv2 = std::clamp(getApvtsInt(apvts, "lfo2_sync_div"), 0, 19);
    syncState.keySyncMode1 = std::clamp(getApvtsInt(apvts, "lfo1_keysync_mode"), 0, 2);
    syncState.keySyncMode2 = std::clamp(getApvtsInt(apvts, "lfo2_keysync_mode"), 0, 2);
    syncState.pulse25_1 = getApvtsBool(apvts, "lfo1_pulse25");
    syncState.pulse25_2 = getApvtsBool(apvts, "lfo2_pulse25");
    syncState.bipolar1 = (getApvtsInt(apvts, "lfo1_polarity") == 0);
    syncState.bipolar2 = (getApvtsInt(apvts, "lfo2_polarity") == 0);
    syncState.depth1 = std::clamp(getApvtsFloat(apvts, "lfo1_depth"), 0.0f, 1.0f);
    syncState.depth2 = std::clamp(getApvtsFloat(apvts, "lfo2_depth"), 0.0f, 1.0f);
#endif

    // Leer modo Mono/Spread para LFOs globales (se aplica tras calcular masterBpm)
    lfo1MonoMode = getApvtsFloat(apvts, "lfo1_mono_mode");
    lfo2MonoMode = getApvtsFloat(apvts, "lfo2_mono_mode");
}

void SynthEngine::syncExtendedLfosToTransport(int chunkStart) noexcept
{
#if DEEP_TARGET_MODEL >= 2
    if (!hostIsPlaying || sampleRate <= 1.0)
        return;

    const double beatAtChunk =
        hostPpqPosition + (static_cast<double>(chunkStart) / sampleRate) * (static_cast<double>(masterBpm) / 60.0);

    if (lfo1ExtMode && lfo1TempoSync && lfo1KeySyncMode == 1)
    {
        globalLfo1.syncToSongPosition(beatAtChunk);
        for (int i = 0; i < kNumVoices; ++i)
            voices[i].lfo1.syncToSongPosition(beatAtChunk);
    }
    if (lfo2ExtMode && lfo2TempoSync && lfo2KeySyncMode == 1)
    {
        globalLfo2.syncToSongPosition(beatAtChunk);
        for (int i = 0; i < kNumVoices; ++i)
            voices[i].lfo2.syncToSongPosition(beatAtChunk);
    }
#else
    juce::ignoreUnused(chunkStart);
#endif
}

}  // namespace ABD
