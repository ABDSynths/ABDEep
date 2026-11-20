#pragma once

#include <JuceHeader.h>
#include <array>
#include <cstdint>
#include <string>
#include <utility>
#include <vector>

namespace abdeep::render_cli
{

struct RenderHost : public juce::AudioProcessor
{
    RenderHost() : AudioProcessor(BusesProperties().withOutput("Output", juce::AudioChannelSet::stereo(), true)) {}
    const juce::String getName() const override
    {
        return "ABDEepRenderHost";
    }
    void prepareToPlay(double, int) override {}
    void releaseResources() override {}
    void processBlock(juce::AudioBuffer<float> &, juce::MidiBuffer &) override {}
    double getTailLengthSeconds() const override
    {
        return 0.0;
    }
    bool acceptsMidi() const override
    {
        return true;
    }
    bool producesMidi() const override
    {
        return false;
    }
    juce::AudioProcessorEditor *createEditor() override
    {
        return nullptr;
    }
    bool hasEditor() const override
    {
        return false;
    }
    int getNumPrograms() override
    {
        return 1;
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
};

struct TimedMidiEvent
{
    double timeSec = 0.0;
    std::string type;  // "cc", "at", "pb"
    int arg1 = 0;      // ccNumber or pressure or pitchbend
    int arg2 = 0;      // ccValue
};

struct Options
{
    char bankLetter = '\0';
    int program = -1;
    std::string syxPath;
    std::string rawBinPath;
    std::string rawHex;
    std::string calibPath;
    std::string outBase = "scratch/render_output";

    int note = 60;
    int vel = 100;
    double hold = 1.5;
    double tail = 1.0;
    double sr = 44100.0;
    int blockSize = 256;
    bool jsonMeta = false;

    std::vector<std::pair<int, int>> patches;
    std::vector<TimedMidiEvent> timedEvents;
};

void printUsage();
int parseRenderCliArgs(int argc, char *argv[], Options &opt, bool &helpRequested);
int loadPatchFromOptions(const Options &opt, std::array<std::uint8_t, 242> &patchBytes, std::string &patchName);

}  // namespace abdeep::render_cli
