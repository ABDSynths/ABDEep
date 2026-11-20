/**
 * @purpose Unit tests para Fase 9: Modo Extendido de LFO (abd::synth::LfoAnalog ampliado).
 * Verifica paridad estricta con ext_mode=0, BPM Sync (20 divisiones), KeySyncMode (Voice/Beat/Free),
 * forma Pulse 25%, polaridad Unipolar/Bipolar, Depth/bypass 0% CPU e independencia LFO1/LFO2.
 */
#include <JuceHeader.h>
#include "ParametersSpec.h"
#include "SynthEngine.h"

#if DEEP_TARGET_MODEL >= 2

#include <cmath>

namespace ABD
{
namespace
{

constexpr double kLfoTestSr = 44100.0;
constexpr int kLfoTestBlock = 512;

class LfoExtDummyProcessor final : public juce::AudioProcessor
{
  public:
    const juce::String getName() const override
    {
        return "ABD LfoExt Test";
    }
    void prepareToPlay(double, int) override {}
    void releaseResources() override {}
    void processBlock(juce::AudioBuffer<float> &, juce::MidiBuffer &) override {}
    bool isBusesLayoutSupported(const BusesLayout &) const override
    {
        return true;
    }
    juce::AudioProcessorEditor *createEditor() override
    {
        return nullptr;
    }
    bool hasEditor() const override
    {
        return false;
    }
    bool acceptsMidi() const override
    {
        return false;
    }
    bool producesMidi() const override
    {
        return false;
    }
    bool isMidiEffect() const override
    {
        return false;
    }
    double getTailLengthSeconds() const override
    {
        return 0.0;
    }
    int getNumPrograms() override
    {
        return 0;
    }
    int getCurrentProgram() override
    {
        return 0;
    }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override
    {
        return {};
    }
    void changeProgramName(int, const juce::String &) override {}
    void getStateInformation(juce::MemoryBlock &) override {}
    void setStateInformation(const void *, int) override {}
    void reset() override {}
};

void setChoice(juce::AudioProcessorValueTreeState &apvts, const char *id, int idx)
{
    if (auto *c = dynamic_cast<juce::AudioParameterChoice *>(apvts.getParameter(id)))
        *c = idx;
}

void setFloat(juce::AudioProcessorValueTreeState &apvts, const char *id, float val)
{
    if (auto *p = apvts.getParameter(id))
        p->setValueNotifyingHost(val);
}

}  // namespace

class SynthEngineLfoExtendedTests : public juce::UnitTest
{
  public:
    SynthEngineLfoExtendedTests() : juce::UnitTest("SynthEngine LFO Extended Mode Tests (Phase 9)", "ABD") {}

    void runTest() override
    {
        beginTest("Strict DM12 parity when lfo1_ext_mode=0 despite extended settings");
        {
            LfoExtDummyProcessor p1, p2;
            juce::AudioProcessorValueTreeState a1(p1, nullptr, "t1", ParametersSpec::createLayout());
            juce::AudioProcessorValueTreeState a2(p2, nullptr, "t2", ParametersSpec::createLayout());

            setFloat(a1, "osc1_pitch_mod", 0.4f);
            setFloat(a2, "osc1_pitch_mod", 0.4f);
            setChoice(a2, "lfo1_ext_mode", 0);
            setChoice(a2, "lfo1_tempo_sync", 1);
            setChoice(a2, "lfo1_sync_div", 10);
            setChoice(a2, "lfo1_pulse25", 1);
            setChoice(a2, "lfo1_polarity", 1);
            setFloat(a2, "lfo1_depth", 0.0f);

            SynthEngine e1, e2;
            e1.prepare(kLfoTestSr, kLfoTestBlock);
            e2.prepare(kLfoTestSr, kLfoTestBlock);
            e1.updateParameters(a1);
            e2.updateParameters(a2);

            juce::AudioBuffer<float> b1(2, kLfoTestBlock), b2(2, kLfoTestBlock);
            juce::MidiBuffer m1, m2;
            m1.addEvent(juce::MidiMessage::noteOn(1, 60, 0.8f), 0);
            m2.addEvent(juce::MidiMessage::noteOn(1, 60, 0.8f), 0);
            float maxDiff = 0.0f;
            for (int blk = 0; blk < 4; ++blk)
            {
                e1.processBlock(b1, m1);
                e2.processBlock(b2, m2);
                m1.clear();
                m2.clear();
                for (int s = 0; s < kLfoTestBlock; ++s)
                    maxDiff = std::max(maxDiff, std::abs(b1.getSample(0, s) - b2.getSample(0, s)));
            }
            expectLessThan(maxDiff, 1.0e-6f, "ext_mode=0 must preserve 1:1 DM12 audio parity");
        }

        beginTest("BPM Sync: 20 divisions and host-tempo phase rate at 120 BPM");
        {
            expectEquals(LFO::getBeatsForDivision(LFO::SyncDivision::Div32_1), 128.0f);
            expectEquals(LFO::getBeatsForDivision(LFO::SyncDivision::Div1_4), 1.0f);
            expectEquals(LFO::getBeatsForDivision(LFO::SyncDivision::Div1_8), 0.5f);
            expectWithinAbsoluteError(LFO::getBeatsForDivision(LFO::SyncDivision::Div1_8T), 1.0f / 3.0f, 1.0e-5f);
            expectEquals(LFO::getBeatsForDivision(LFO::SyncDivision::Div1_4D), 1.5f);

            LfoExtDummyProcessor proc;
            juce::AudioProcessorValueTreeState apvts(proc, nullptr, "t3", ParametersSpec::createLayout());
            setChoice(apvts, "lfo1_ext_mode", 1);
            setChoice(apvts, "lfo1_tempo_sync", 1);
            setChoice(apvts, "lfo1_sync_div", 8);  // Div1_8 -> 0.5 beats = 4 Hz at 120 BPM
            setChoice(apvts, "lfo1_shape", 2);     // Square

            SynthEngine eng;
            eng.prepare(kLfoTestSr, kLfoTestBlock);
            eng.setHostTransport(120.0f, true, 0.0);
            eng.updateParameters(apvts);

            juce::AudioBuffer<float> buf(2, kLfoTestBlock);
            juce::MidiBuffer midi;
            int negToPos = 0;
            float prev = 0.0f;
            for (int blk = 0; blk < 86; ++blk)
            {
                eng.processBlock(buf, midi);
                for (int s = 0; s < kLfoTestBlock; ++s)
                {
                    const float cur = eng.globalLfo1Buffer[s];
                    if (prev < 0.0f && cur >= 0.0f)
                        ++negToPos;
                    prev = cur;
                }
            }
            expect(negToPos == 3 || negToPos == 4, "Expected ~4 Hz (3-4 cycles in 1s), got " + juce::String(negToPos));
        }

        beginTest("KeySyncMode: Voice resets, Beat locks to PPQ, Free runs continuously");
        {
            LfoExtDummyProcessor proc;
            juce::AudioProcessorValueTreeState apvts(proc, nullptr, "t4", ParametersSpec::createLayout());
            setChoice(apvts, "lfo1_ext_mode", 1);
            setChoice(apvts, "lfo1_tempo_sync", 1);
            setChoice(apvts, "lfo1_sync_div", 7);  // Div1_4 (1 beat)
            setChoice(apvts, "lfo1_keysync_mode", 1);

            SynthEngine engBeat, engFree, engVoice;
            engBeat.prepare(kLfoTestSr, kLfoTestBlock);
            engBeat.setHostTransport(120.0f, true, 1.25);
            engBeat.updateParameters(apvts);

            juce::AudioBuffer<float> buf(2, kLfoTestBlock);
            juce::MidiBuffer midi;
            engBeat.processBlock(buf, midi);
            const double inc512 = kLfoTestBlock * (2.0 / kLfoTestSr);
            expectWithinAbsoluteError(engBeat.globalLfo1.getPhase(), 0.25 + inc512, 0.01);

            setChoice(apvts, "lfo1_tempo_sync", 0);
            setChoice(apvts, "lfo1_keysync_mode", 2);  // Free
            setFloat(apvts, "lfo1_rate", 0.5f);
            engFree.prepare(kLfoTestSr, kLfoTestBlock);
            engFree.updateParameters(apvts);
            engFree.voices[0].lfo1.setPhase(0.42);
            midi.addEvent(juce::MidiMessage::noteOn(1, 60, 0.9f), 0);
            engFree.processBlock(buf, midi);
            expect(engFree.voices[0].lfo1.getPhase() >= 0.41, "Free mode must preserve phase on noteOn");

            setChoice(apvts, "lfo1_keysync_mode", 0);  // Voice
            engVoice.prepare(kLfoTestSr, kLfoTestBlock);
            engVoice.updateParameters(apvts);
            engVoice.voices[0].lfo1.setPhase(0.65);
            engVoice.processBlock(buf, midi);
            expect(engVoice.voices[0].lfo1.getPhase() < 0.05, "Voice mode must reset phase on noteOn");
        }

        beginTest("Pulse 25% waveform duty cycle (~25% positive, ~75% negative)");
        {
            LfoExtDummyProcessor proc;
            juce::AudioProcessorValueTreeState apvts(proc, nullptr, "t5", ParametersSpec::createLayout());
            setChoice(apvts, "lfo1_ext_mode", 1);
            setChoice(apvts, "lfo1_pulse25", 1);
            setFloat(apvts, "lfo1_rate", 0.80f);

            SynthEngine eng;
            eng.prepare(kLfoTestSr, kLfoTestBlock);
            eng.updateParameters(apvts);
            eng.globalLfo1.setPhase(0.0);

            juce::AudioBuffer<float> buf(2, kLfoTestBlock);
            juce::MidiBuffer midi;
            int pos = 0, total = 0;
            for (int blk = 0; blk < 80; ++blk)
            {
                eng.processBlock(buf, midi);
                for (int s = 0; s < kLfoTestBlock; ++s)
                {
                    if (eng.globalLfo1Buffer[s] > 0.0f)
                        ++pos;
                    ++total;
                }
            }
            const double duty = static_cast<double>(pos) / static_cast<double>(total);
            expect(duty > 0.20 && duty < 0.30, "Pulse 25% duty cycle expected ~0.25, got " + juce::String(duty, 4));
        }

        beginTest("Unipolar [0..+1], depth scaling, 0% CPU bypass & LFO1/LFO2 isolation");
        {
            LfoExtDummyProcessor proc;
            juce::AudioProcessorValueTreeState apvts(proc, nullptr, "t6", ParametersSpec::createLayout());
            setChoice(apvts, "lfo1_ext_mode", 1);
            setChoice(apvts, "lfo1_shape", 0);     // Sine
            setChoice(apvts, "lfo1_polarity", 1);  // Unipolar
            setFloat(apvts, "lfo1_depth", 0.5f);
            setFloat(apvts, "lfo1_rate", 0.75f);
            setChoice(apvts, "lfo2_ext_mode", 0);  // Classic Bipolar
            setFloat(apvts, "lfo2_rate", 0.75f);

            SynthEngine eng;
            eng.prepare(kLfoTestSr, kLfoTestBlock);
            eng.updateParameters(apvts);

            juce::AudioBuffer<float> buf(2, kLfoTestBlock);
            juce::MidiBuffer midi;
            float lfo1Min = 10.0f, lfo1Max = -10.0f, lfo2Min = 10.0f, lfo2Max = -10.0f;
            for (int blk = 0; blk < 20; ++blk)
            {
                eng.processBlock(buf, midi);
                for (int s = 0; s < kLfoTestBlock; ++s)
                {
                    lfo1Min = std::min(lfo1Min, eng.globalLfo1Buffer[s]);
                    lfo1Max = std::max(lfo1Max, eng.globalLfo1Buffer[s]);
                    lfo2Min = std::min(lfo2Min, eng.globalLfo2Buffer[s]);
                    lfo2Max = std::max(lfo2Max, eng.globalLfo2Buffer[s]);
                }
            }
            expect(lfo1Min >= -0.001f && lfo1Max <= 0.505f && lfo1Max > 0.45f,
                   "LFO1 Unipolar at 0.5 must span [0..0.5]");
            expect(lfo2Min < -0.9f && lfo2Max > 0.9f, "LFO2 with ext_mode=0 must remain full Bipolar [-1..+1]");

            setFloat(apvts, "lfo1_depth", 0.0f);
            eng.updateParameters(apvts);
            const double phaseBefore = eng.globalLfo1.getPhase();
            eng.processBlock(buf, midi);
            float maxAbs = 0.0f;
            for (int s = 0; s < kLfoTestBlock; ++s)
                maxAbs = std::max(maxAbs, std::abs(eng.globalLfo1Buffer[s]));
            expectEquals(maxAbs, 0.0f);
            expectEquals(eng.globalLfo1.getPhase(), phaseBefore);
        }
    }
};

static SynthEngineLfoExtendedTests synthEngineLfoExtendedTests;

}  // namespace ABD

#endif  // DEEP_TARGET_MODEL >= 2
