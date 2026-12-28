#include "Plugin/ABDEepPluginEngine.h"

#include <algorithm>
#include <cstring>
#include <memory>

namespace abd::plugin
{

ABDEepPluginEngine::ABDEepPluginEngine()
{
    engine_.setEngineConfig({ABD::DeepMindModel::AbyssMindPro, ABD::DeepMindFxProfile::FullRack, 12});
    initDescriptors();
    resetToInitPatch();
}

void ABDEepPluginEngine::prepare(double sampleRate, int maxBlockSize) noexcept
{
    sampleRate_ = sampleRate;
    maxBlockSize_ = std::max(maxBlockSize, 64);
    audioStorage_.setSize(2, maxBlockSize_);
    engine_.prepare(sampleRate_, maxBlockSize_);
    engine_.updateParameters(store_);
    paramsDirty_ = false;
}

void ABDEepPluginEngine::reset() noexcept
{
    engine_.panic();
    pendingMidiCount_ = 0;
}

void ABDEepPluginEngine::setTransportContext(const abd::engines::EngineTransportContext &ctx) noexcept
{
    if (ctx.bpm > 0.0)
        store_.setRaw("arp_rate", static_cast<float>(ctx.bpm));
}

void ABDEepPluginEngine::noteOn(int midiNote, float velocity01, float /*accent01*/) noexcept
{
    pushMidi(abd::synth::MidiEvent::noteOn(1, midiNote, velocity01, 0));
}

void ABDEepPluginEngine::noteOff(int midiNote) noexcept
{
    pushMidi(abd::synth::MidiEvent::noteOff(1, midiNote, 0));
}

void ABDEepPluginEngine::allNotesOff() noexcept
{
    engine_.panic();
    pendingMidiCount_ = 0;
}

void ABDEepPluginEngine::setSustainPedal(bool down) noexcept
{
    pushMidi(abd::synth::MidiEvent::controller(1, 64, down ? 127 : 0, 0));
}

void ABDEepPluginEngine::handleRawMidi(const std::uint8_t *data, std::size_t size) noexcept
{
    if (!data || size < 1)
        return;
    if (size == 3)
    {
        const std::uint8_t status = data[0] & 0xF0u;
        const int ch = (data[0] & 0x0Fu) + 1;
        if (status == 0xE0u)
        {
            const int val14 = static_cast<int>(data[1]) | (static_cast<int>(data[2]) << 7);
            pushMidi(abd::synth::MidiEvent::pitchWheel(ch, val14, 0));
        }
        else if (status == 0xB0u)
        {
            pushMidi(abd::synth::MidiEvent::controller(ch, data[1], data[2], 0));
        }
    }
    else if (size == 2 && (data[0] & 0xF0u) == 0xD0u)
    {
        const int ch = (data[0] & 0x0Fu) + 1;
        pushMidi(abd::synth::MidiEvent::channelPressure(ch, data[1], 0));
    }
    else if (size >= 242 && data[0] == 0xF0u)
    {
        engine_.loadPatchBytes(data, store_);
        paramsDirty_ = true;
    }
}

bool ABDEepPluginEngine::renderBlock(float *outL, float *outR, int numSamples) noexcept
{
    if (!outL || !outR || numSamples <= 0)
        return false;

    if (paramsDirty_)
    {
        engine_.updateParameters(store_);
        paramsDirty_ = false;
    }

    const int block = std::min(numSamples, maxBlockSize_);
    audioStorage_.clear();
    engine_.processBlock(
        audioStorage_.view(block), pendingMidiCount_ > 0 ? pendingMidi_.data() : nullptr, pendingMidiCount_);
    pendingMidiCount_ = 0;

    auto view = audioStorage_.view(block);
    std::memcpy(outL, view.getReadPointer(0), static_cast<std::size_t>(block) * sizeof(float));
    std::memcpy(outR, view.getReadPointer(1), static_cast<std::size_t>(block) * sizeof(float));
    return true;
}

// IPluginEngine indexed parameter API (0..1 normalized, matching ABDEep WebUI & APVTS)
std::size_t ABDEepPluginEngine::getParamCount() const noexcept
{
    return ABD::Registry::kParameterCount;
}

const ParamDescriptor *ABDEepPluginEngine::getParamDescriptors() const noexcept
{
    return descriptors_.data();
}

float ABDEepPluginEngine::getParamByIndex(std::uint32_t index) const noexcept
{
    if (index >= ABD::Registry::kParameterCount)
        return 0.0f;
    return normValues_[index];
}

void ABDEepPluginEngine::setParamByIndex(std::uint32_t index, float norm01) noexcept
{
    if (index >= ABD::Registry::kParameterCount)
        return;
    const float clamped = std::clamp(norm01, 0.0f, 1.0f);
    normValues_[index] = clamped;
    store_.setNormalized(ABD::Registry::kParameters[index].id, clamped);
    paramsDirty_ = true;
}

bool ABDEepPluginEngine::setParamByKey(std::string_view key, float value) noexcept
{
    if (const auto *entry = ABD::Registry::findParameterById(key))
    {
        setParamByIndex(static_cast<std::uint32_t>(entry->index), value);
        return true;
    }
    return false;
}

bool ABDEepPluginEngine::getParamByKey(std::string_view key, float &outValue) const noexcept
{
    if (const auto *entry = ABD::Registry::findParameterById(key))
    {
        outValue = getParamByIndex(static_cast<std::uint32_t>(entry->index));
        return true;
    }
    return false;
}

void ABDEepPluginEngine::pushMidi(const abd::synth::MidiEvent &ev) noexcept
{
    if (pendingMidiCount_ < static_cast<int>(pendingMidi_.size()))
        pendingMidi_[static_cast<std::size_t>(pendingMidiCount_++)] = ev;
}

const PluginDescriptor &getPluginDescriptor()
{
    static const PluginDescriptor kDesc {"com.abdsynths.abdeep",
                                         "ABDEep",
                                         "ABD Synths",
                                         "https://abdsynths.com",
                                         "1.0.0",
                                         "ABDEep Analog Modeling Synthesizer",
                                         'DEEP',
                                         1280,
                                         800,
                                         true,
                                         true};
    return kDesc;
}

std::unique_ptr<IPluginEngine> createPluginEngine()
{
    return std::make_unique<ABDEepPluginEngine>();
}

}  // namespace abd::plugin
