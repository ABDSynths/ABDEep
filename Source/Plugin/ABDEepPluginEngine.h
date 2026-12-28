#pragma once

#include <PluginWrapper/IPluginEngine.h>

#include "SynthEngines/AbyssMind/Core/DeepMindEngineConfig.h"
#include "SynthEngines/AbyssMind/Core/ParameterRegistry.gen.h"
#include "SynthEngines/AbyssMind/DSP/DmFlatParamStore.h"
#include "SynthEngines/AbyssMind/DSP/SynthEngine.h"

#include <SynthCore/EngineTypes.h>

#include <array>
#include <cstdint>
#include <string>
#include <string_view>

namespace abd::plugin
{

class ABDEepPluginEngine final : public IPluginEngine
{
  public:
    ABDEepPluginEngine();

    void prepare(double sampleRate, int maxBlockSize) noexcept override;
    void reset() noexcept override;

    const char *getEngineTypeId() const noexcept override
    {
        return "abdeep";
    }
    const char *getEngineDisplayName() const noexcept override
    {
        return "ABDEep";
    }
    bool supportsDrumMode() const noexcept override
    {
        return false;
    }

    const abd::engines::EngineControlInputDescriptor *
    getControlInputDescriptors(std::size_t &outCount) const noexcept override
    {
        outCount = 0;
        return nullptr;
    }

    void setControlInputs(const float *, std::size_t) noexcept override {}
    void clearControlInputs() noexcept override {}

    void setTransportContext(const abd::engines::EngineTransportContext &ctx) noexcept override;
    void noteOn(int midiNote, float velocity01, float accent01) noexcept override;
    void noteOff(int midiNote) noexcept override;
    void allNotesOff() noexcept override;
    void setSustainPedal(bool down) noexcept override;
    void handleRawMidi(const std::uint8_t *data, std::size_t size) noexcept override;
    bool renderBlock(float *outL, float *outR, int numSamples) noexcept override;

    std::size_t getParamCount() const noexcept override;
    const ParamDescriptor *getParamDescriptors() const noexcept override;
    float getParamByIndex(std::uint32_t index) const noexcept override;
    void setParamByIndex(std::uint32_t index, float norm01) noexcept override;
    bool setParamByKey(std::string_view key, float value) noexcept override;
    bool getParamByKey(std::string_view key, float &outValue) const noexcept override;

    std::string serializeStateJson() const override;
    bool deserializeStateJson(std::string_view jsonText) override;
    std::string handleCustomBridgeCall(std::string_view method, std::string_view argsJson) override;

  private:
    void setNormByKey(const char *key, float norm01) noexcept;
    void resetToInitPatch() noexcept;
    void initDescriptors();
    void pushMidi(const abd::synth::MidiEvent &ev) noexcept;

    ABD::SynthEngineCore engine_;
    ABD::FlatParamStore store_;
    abd::synth::AudioBlockStorage audioStorage_;
    std::array<float, ABD::Registry::kParameterCount> normValues_ {};
    std::array<ParamDescriptor, ABD::Registry::kParameterCount> descriptors_ {};
    std::array<abd::synth::MidiEvent, 256> pendingMidi_ {};
    int pendingMidiCount_ {0};
    double sampleRate_ {44100.0};
    int maxBlockSize_ {512};
    bool paramsDirty_ {true};
    std::string presetName_ {"Init Patch 1"};
    std::string midiLearnJson_ {"{}"};
};

}  // namespace abd::plugin
