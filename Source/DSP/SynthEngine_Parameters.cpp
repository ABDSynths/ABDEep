#include <algorithm>
#include <cmath>
#include "SynthEngine.h"

// El códec de bytes del preset. Vive en Core porque lo usan tambien el
// plugin (PatchController) y el banco de pruebas.
#include "PatchByteCodec.h"

// La capa de traduccion wire <-> dominio.
#include "ParameterConversion.gen.h"

namespace ABD
{
namespace
{
float domainOf(const char *id, float normalizedValue) noexcept
{
    if (const auto *e = Registry::Conversion::findConversionById(id))
        return Registry::Conversion::normalizedToDomain(*e, normalizedValue);
    return normalizedValue;
}
}  // namespace

float SynthEngine::lfoArpSyncHzFromRate(float rateNorm, float bpm)
{
    // Tabla de Clock Divide del hardware DM12 (docs lfos.md:23-48): 20 divisiones
    static const float clockDivisions[20] = {4.0f,         3.0f,         2.0f,          1.0f,         0.5f,
                                             3.0f / 8.0f,  1.0f / 3.0f,  1.0f / 4.0f,   3.0f / 16.0f, 1.0f / 6.0f,
                                             1.0f / 8.0f,  3.0f / 32.0f, 1.0f / 12.0f,  1.0f / 16.0f, 3.0f / 64.0f,
                                             1.0f / 24.0f, 1.0f / 32.0f, 3.0f / 128.0f, 1.0f / 48.0f, 1.0f / 64.0f};
    static const int tableSize = (int) (sizeof(clockDivisions) / sizeof(clockDivisions[0]));

    int raw = std::clamp((int) (rateNorm * 255.0f + 0.5f), 8, 255);
    int index = std::min((int) ((raw - 8) / 247.0f * (tableSize - 1) + 0.5f), tableSize - 1);
    const float division = clockDivisions[index];
    return std::max(bpm, 20.0f) / 60.0f / (division * 4.0f);
}

void SynthEngine::setVoiceMode(int mode)
{
    voiceMode = std::clamp(mode, 0, 12);
}

void SynthEngine::setEnv1Times(float attack, float decay, float sustain, float release)
{
    for (int i = 0; i < kNumVoices; ++i)
        voices[i].env1VCA.setParameters(attack, decay, sustain, release);
}

void SynthEngine::setUnisonDetune(float detune)
{
    unisonDetune = juce::jlimit(0.0f, 1.0f, detune);
}

void SynthEngine::setVcaPanSpread(float spread)
{
    vcaPanSpread = juce::jlimit(0.0f, 1.0f, spread);
    for (int i = 0; i < kNumVoices; ++i)
        voices[i].voicePanSpread = vcaPanSpread;
}

void SynthEngine::setVcfModel(int model)
{
#if DEEP_TARGET_MODEL >= 2
    const int m = std::clamp(model, 0, 2);
    for (int i = 0; i < kNumVoices; ++i)
    {
        voices[i].params.vcfModel = m;
        voices[i].cachedVcfModel = m;
    }
#else
    juce::ignoreUnused(model);
#endif
}

void SynthEngine::setVcfOversample(int oversample)
{
    const int os = std::clamp(oversample, 0, 2);
    for (int i = 0; i < kNumVoices; ++i)
        voices[i].params.vcfOversample = os;
}

void SynthEngine::setVcfCutoff(float cutoff)
{
    const float c = juce::jlimit(0.0f, 1.0f, cutoff);
    for (int i = 0; i < kNumVoices; ++i)
    {
        voices[i].params.vcfCutoff = c;
        voices[i].smoothedCutoffLvl = c;
    }
}

int SynthEngine::loadPatchBytes(const std::uint8_t *patch242, juce::AudioProcessorValueTreeState &apvts)
{
    jassert(patch242 != nullptr);
    if (patch242 == nullptr)
        return 0;

    const int escritos = PatchByteCodec::applyToApvts(patch242, apvts);
    updateParameters(apvts);
    return escritos;
}

float SynthEngine::domainOfCached(juce::AudioProcessorValueTreeState &apvts,
                                    const char *id,
                                    float normalizedValue) noexcept
{
    if (auto *slot = paramCache.findOrInsert(apvts, id))
    {
        if (!slot->convLookedUp)
        {
            slot->convEntry = Registry::Conversion::findConversionById(id);
            slot->convLookedUp = true;
        }
        if (slot->convEntry != nullptr)
            return Registry::Conversion::normalizedToDomain(*slot->convEntry, normalizedValue);
        return normalizedValue;
    }
    return domainOf(id, normalizedValue);
}

float SynthEngine::getApvtsFloat(juce::AudioProcessorValueTreeState &apvts, const char *id) noexcept
{
    if (auto *slot = paramCache.findOrInsert(apvts, id))
    {
        if (slot->rawPtr != nullptr)
            return slot->rawPtr->load(std::memory_order_relaxed);
    }
    jassertfalse;
    return 0.0f;
}

bool SynthEngine::getApvtsBool(juce::AudioProcessorValueTreeState &apvts, const char *id) noexcept
{
    if (auto *slot = paramCache.findOrInsert(apvts, id))
    {
        if (slot->rawPtr != nullptr)
            return slot->rawPtr->load(std::memory_order_relaxed) > 0.5f;
    }
    jassertfalse;
    return false;
}

int SynthEngine::getApvtsInt(juce::AudioProcessorValueTreeState &apvts, const char *id) noexcept
{
    if (auto *slot = paramCache.findOrInsert(apvts, id))
    {
        if (slot->rawPtr != nullptr)
            return static_cast<int>(std::round(slot->rawPtr->load(std::memory_order_relaxed)));
    }
    if (auto *param = apvts.getParameter(id))
        if (auto *choice = dynamic_cast<juce::AudioParameterChoice *>(param))
            return choice->getIndex();
    return 0;
}

void SynthEngine::updateModMatrixAndFxParameters(juce::AudioProcessorValueTreeState &apvts)
{
    static constexpr const char *kSlotSrcIds[32] = {
        "mod_matrix_slot1_src",  "mod_matrix_slot2_src",  "mod_matrix_slot3_src",  "mod_matrix_slot4_src",
        "mod_matrix_slot5_src",  "mod_matrix_slot6_src",  "mod_matrix_slot7_src",  "mod_matrix_slot8_src",
        "mod_matrix_slot9_src",  "mod_matrix_slot10_src", "mod_matrix_slot11_src", "mod_matrix_slot12_src",
        "mod_matrix_slot13_src", "mod_matrix_slot14_src", "mod_matrix_slot15_src", "mod_matrix_slot16_src",
        "mod_matrix_slot17_src", "mod_matrix_slot18_src", "mod_matrix_slot19_src", "mod_matrix_slot20_src",
        "mod_matrix_slot21_src", "mod_matrix_slot22_src", "mod_matrix_slot23_src", "mod_matrix_slot24_src",
        "mod_matrix_slot25_src", "mod_matrix_slot26_src", "mod_matrix_slot27_src", "mod_matrix_slot28_src",
        "mod_matrix_slot29_src", "mod_matrix_slot30_src", "mod_matrix_slot31_src", "mod_matrix_slot32_src"};
    static constexpr const char *kSlotDestIds[32] = {
        "mod_matrix_slot1_dest",  "mod_matrix_slot2_dest",  "mod_matrix_slot3_dest",  "mod_matrix_slot4_dest",
        "mod_matrix_slot5_dest",  "mod_matrix_slot6_dest",  "mod_matrix_slot7_dest",  "mod_matrix_slot8_dest",
        "mod_matrix_slot9_dest",  "mod_matrix_slot10_dest", "mod_matrix_slot11_dest", "mod_matrix_slot12_dest",
        "mod_matrix_slot13_dest", "mod_matrix_slot14_dest", "mod_matrix_slot15_dest", "mod_matrix_slot16_dest",
        "mod_matrix_slot17_dest", "mod_matrix_slot18_dest", "mod_matrix_slot19_dest", "mod_matrix_slot20_dest",
        "mod_matrix_slot21_dest", "mod_matrix_slot22_dest", "mod_matrix_slot23_dest", "mod_matrix_slot24_dest",
        "mod_matrix_slot25_dest", "mod_matrix_slot26_dest", "mod_matrix_slot27_dest", "mod_matrix_slot28_dest",
        "mod_matrix_slot29_dest", "mod_matrix_slot30_dest", "mod_matrix_slot31_dest", "mod_matrix_slot32_dest"};
    static constexpr const char *kSlotDepthIds[32] = {
        "mod_matrix_slot1_depth",  "mod_matrix_slot2_depth",  "mod_matrix_slot3_depth",  "mod_matrix_slot4_depth",
        "mod_matrix_slot5_depth",  "mod_matrix_slot6_depth",  "mod_matrix_slot7_depth",  "mod_matrix_slot8_depth",
        "mod_matrix_slot9_depth",  "mod_matrix_slot10_depth", "mod_matrix_slot11_depth", "mod_matrix_slot12_depth",
        "mod_matrix_slot13_depth", "mod_matrix_slot14_depth", "mod_matrix_slot15_depth", "mod_matrix_slot16_depth",
        "mod_matrix_slot17_depth", "mod_matrix_slot18_depth", "mod_matrix_slot19_depth", "mod_matrix_slot20_depth",
        "mod_matrix_slot21_depth", "mod_matrix_slot22_depth", "mod_matrix_slot23_depth", "mod_matrix_slot24_depth",
        "mod_matrix_slot25_depth", "mod_matrix_slot26_depth", "mod_matrix_slot27_depth", "mod_matrix_slot28_depth",
        "mod_matrix_slot29_depth", "mod_matrix_slot30_depth", "mod_matrix_slot31_depth", "mod_matrix_slot32_depth"};

    for (int slot = 0; slot < ModulationMatrix::kNumSlots; ++slot)
    {
        int srcVal = getApvtsInt(apvts, kSlotSrcIds[slot]);
        int destVal = getApvtsInt(apvts, kSlotDestIds[slot]);
        float amount = getApvtsFloat(apvts, kSlotDepthIds[slot]);

        auto& cached = lastModSlots[static_cast<size_t>(slot)];
        if (srcVal == cached.src && destVal == cached.dest && amount == cached.amount)
            continue;

        cached.src = srcVal;
        cached.dest = destVal;
        cached.amount = amount;

        modMatrix.setRoute(slot, mapHwSourceToModSource(srcVal), mapHwDestToModDestination(destVal), amount);
    }

    fxEngine.updateParameters(apvts);
}

void SynthEngine::updateParameters(juce::AudioProcessorValueTreeState &apvts)
{
#if JUCE_DEBUG
    {
        static bool logged = false;
        if (!logged)
        {
            logged = true;
            auto *cutoffP = apvts.getRawParameterValue("vcf_cutoff");
            auto *vcaP = apvts.getRawParameterValue("vca_level");
            auto *volP = apvts.getRawParameterValue("global_volume");
            DBG("[DSP] updateParameters FIRST CALL:"
                + juce::String(" vcf_cutoff raw=" + juce::String(cutoffP ? cutoffP->load() : -1.0f))
                + " vca_level raw=" + juce::String(vcaP ? vcaP->load() : -1.0f)
                + " global_volume raw=" + juce::String(volP ? volP->load() : -1.0f));
        }
    }
#endif

    SynthVoice::VoiceParams commonParams;
    readCommonSynthParams(apvts, commonParams);

    LfoBlockSyncState syncState;
    updateEnvAndLfoParameters(apvts, syncState);
    updateVoiceGlobalAndArpSeqParameters(apvts, commonParams, syncState);
    updateModMatrixAndFxParameters(apvts);
}

}  // namespace ABD
