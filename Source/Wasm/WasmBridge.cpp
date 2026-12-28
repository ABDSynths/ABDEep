#include "WasmBridge.h"
#include "SynthEngines/AbyssMind/Core/DeepMindEngineConfig.h"
#include "SynthEngines/AbyssMind/Core/ParameterRegistry.gen.h"
#include "SynthEngines/AbyssMind/DSP/DmFlatParamStore.h"
#include "SynthEngines/AbyssMind/DSP/SynthEngine.h"

#include <SynthCore/EngineTypes.h>

#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstring>
#include <memory>
#include <string_view>

namespace
{
constexpr std::size_t kNoSlot = ABD::FlatParamStore::kNoSlot;
constexpr std::size_t kMaxMidiEvents = 256;

std::unique_ptr<ABD::SynthEngine> gSynthEngine;
ABD::FlatParamStore gParamStore;
std::array<float, ABD::Registry::kParameterCount> gNormValues {};
abd::synth::AudioBlockStorage gAudioStorage;
std::array<abd::synth::MidiEvent, kMaxMidiEvents> gMidiEvents {};
int gMidiCount = 0;

double gSampleRate = 44100.0;
int gBlockSize = 512;
bool gInitialized = false;

std::atomic<bool> gParamsDirty {false};
// 0 = dm12_hardware, 1 = abyssmind_pro
std::atomic<int> gModelIndex {1};

void applyCurrentEngineConfig()
{
    if (!gSynthEngine)
        return;
    const bool isDm12 = (gModelIndex.load(std::memory_order_relaxed) == 0);
    gSynthEngine->setEngineConfig({
        isDm12 ? ABD::DeepMindModel::Dm12Hardware : ABD::DeepMindModel::AbyssMindPro,
        ABD::DeepMindFxProfile::FullRack,
        12,
    });
}

void ensureEngineInitialized()
{
    if (gInitialized)
        return;

    gSynthEngine = std::make_unique<ABD::SynthEngine>();
    applyCurrentEngineConfig();
    gSynthEngine->prepare(gSampleRate, gBlockSize);
    gAudioStorage.setSize(2, gBlockSize);
    gMidiCount = 0;
    gSynthEngine->updateParameters(gParamStore);
    gParamsDirty.store(false, std::memory_order_release);
    gInitialized = true;
}

void resetParameterStore()
{
    gParamStore.resetToDefaults();
    for (std::size_t i = 0; i < ABD::Registry::kParameterCount; ++i)
    {
        const float def = ABD::Registry::kParameters[i].defaultValue;
        gNormValues[i] = (def >= 0.0f) ? def : 0.0f;
    }
    gParamsDirty.store(true, std::memory_order_release);
}

void pushMidiEvent(const abd::synth::MidiEvent &ev) noexcept
{
    if (gMidiCount < static_cast<int>(kMaxMidiEvents))
        gMidiEvents[static_cast<std::size_t>(gMidiCount++)] = ev;
}
}  // namespace

extern "C"
{

    WASM_EXPORT void wasm_init_engine(double sampleRate, int blockSize)
    {
        gSampleRate = sampleRate > 0.0 ? sampleRate : 44100.0;
        gBlockSize = blockSize > 0 ? blockSize : 512;
        gInitialized = false;
        resetParameterStore();
        ensureEngineInitialized();
    }

    WASM_EXPORT void wasm_process_audio(float *outL, float *outR, int numSamples)
    {
        ensureEngineInitialized();
        if (!outL || !outR || numSamples <= 0)
            return;

        if (gAudioStorage.getNumSamples() < numSamples)
            gAudioStorage.setSize(2, numSamples, false, false, true);
        gAudioStorage.clear();

        if (gSynthEngine && gParamsDirty.exchange(false, std::memory_order_acquire))
            gSynthEngine->updateParameters(gParamStore);

        auto view = gAudioStorage.view(numSamples);
        gSynthEngine->processBlock(view, gMidiCount > 0 ? gMidiEvents.data() : nullptr, gMidiCount);
        gMidiCount = 0;

        std::memcpy(outL, view.getReadPointer(0), static_cast<std::size_t>(numSamples) * sizeof(float));
        std::memcpy(outR, view.getReadPointer(1), static_cast<std::size_t>(numSamples) * sizeof(float));
    }

    WASM_EXPORT void wasm_set_parameter(const char *paramId, float value)
    {
        ensureEngineInitialized();
        if (!paramId)
            return;

        const std::string_view sv(paramId);
        const std::size_t slot = ABD::FlatParamStore::resolveSlot(sv);
        if (slot == kNoSlot)
            return;

        if (slot < ABD::Registry::kParameterCount)
        {
            gNormValues[slot] = std::clamp(value, 0.0f, 1.0f);
            gParamStore.setNormalized(paramId, value);
        }
        else
        {
            float stored = value;
            if ((sv == "lfo1_sync_div" || sv == "lfo2_sync_div") && value >= 0.0f && value <= 1.0f)
                stored = std::round(value * 19.0f);
            else if ((sv == "lfo1_keysync_mode" || sv == "lfo2_keysync_mode") && value >= 0.0f && value <= 1.0f)
                stored = std::round(value * 2.0f);
            else if (sv == "vcf_oversample" && value >= 0.0f && value <= 1.0f)
                stored = std::round(value * 2.0f);
            else if (sv == "vca_mode" && value >= 0.0f && value <= 1.0f)
                stored = std::round(value * 1.0f);
            gParamStore.setSlot(slot, stored);
        }
        gParamsDirty.store(true, std::memory_order_release);
    }

    WASM_EXPORT void wasm_set_parameter_index(int paramIndex, float value)
    {
        ensureEngineInitialized();
        if (paramIndex < 0 || paramIndex >= static_cast<int>(ABD::Registry::kParameterCount))
            return;

        const std::size_t idx = static_cast<std::size_t>(paramIndex);
        gNormValues[idx] = std::clamp(value, 0.0f, 1.0f);
        gParamStore.setNormalized(ABD::Registry::kParameters[idx].id, value);
        gParamsDirty.store(true, std::memory_order_release);
    }

    WASM_EXPORT float wasm_get_parameter_index(int paramIndex)
    {
        if (paramIndex < 0 || paramIndex >= static_cast<int>(ABD::Registry::kParameterCount))
            return 0.0f;
        return gNormValues[static_cast<std::size_t>(paramIndex)];
    }

    WASM_EXPORT void wasm_set_model(int model)
    {
        gModelIndex.store((model == 0) ? 0 : 1, std::memory_order_relaxed);
        applyCurrentEngineConfig();
    }

    WASM_EXPORT int wasm_get_model()
    {
        return gModelIndex.load(std::memory_order_relaxed);
    }

    WASM_EXPORT void wasm_note_on(int midiNote, float velocity)
    {
        ensureEngineInitialized();
        const int note = std::clamp(midiNote, 0, 127);
        const float vel = std::clamp(velocity, 0.0f, 1.0f);
        pushMidiEvent(abd::synth::MidiEvent::noteOn(1, note, vel, 0));
    }

    WASM_EXPORT void wasm_note_off(int midiNote)
    {
        ensureEngineInitialized();
        const int note = std::clamp(midiNote, 0, 127);
        pushMidiEvent(abd::synth::MidiEvent::noteOff(1, note, 0));
    }

    WASM_EXPORT void wasm_pitch_bend(float value)
    {
        ensureEngineInitialized();
        const int bendVal = std::clamp(static_cast<int>((value * 0.5f + 0.5f) * 16383.0f), 0, 16383);
        pushMidiEvent(abd::synth::MidiEvent::pitchWheel(1, bendVal, 0));
    }

    WASM_EXPORT void wasm_panic()
    {
        if (gSynthEngine)
            gSynthEngine->panic();
        gMidiCount = 0;
    }
}
