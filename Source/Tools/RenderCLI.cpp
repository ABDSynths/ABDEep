/**
 * @file Source/Tools/RenderCLI.cpp
 * @brief Offline / CLI Audio Renderer for ABDEep SynthEngine.
 */

#include "RenderCLI_Types.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <iostream>

#include "Core/CalibrationSpec.h"
#include "Core/ParametersSpec.h"
#include "DSP/SynthEngine.h"

namespace
{
bool writeBin(const std::string &path, const std::vector<float> &left, const std::vector<float> &right)
{
    FILE *f = nullptr;
    if (fopen_s(&f, path.c_str(), "wb") != 0 || f == nullptr)
        return false;
    const std::uint32_t n = static_cast<std::uint32_t>(left.size());
    std::fwrite(&n, sizeof(std::uint32_t), 1, f);
    std::fwrite(left.data(), sizeof(float), n, f);
    std::fwrite(right.data(), sizeof(float), n, f);
    std::fclose(f);
    return true;
}
}  // namespace

int main(int argc, char *argv[])
{
    juce::ScopedJuceInitialiser_GUI juceInit;

    abdeep::render_cli::Options opt;
    bool helpRequested = false;
    const int parseStatus = abdeep::render_cli::parseRenderCliArgs(argc, argv, opt, helpRequested);
    if (parseStatus != 0 || helpRequested)
        return parseStatus;

    std::array<std::uint8_t, 242> patchBytes {};
    std::string patchName = "Custom Patch";
    const int loadStatus = abdeep::render_cli::loadPatchFromOptions(opt, patchBytes, patchName);
    if (loadStatus != 0)
        return loadStatus;

    for (const auto &[off, val] : opt.patches)
        patchBytes[off] = static_cast<std::uint8_t>(val);

    abdeep::render_cli::RenderHost host;
    juce::AudioProcessorValueTreeState apvts(host, nullptr, "Parameters", ParametersSpec::createLayout());

    ABD::SynthEngine engine;
    engine.prepare(opt.sr, opt.blockSize);

    if (!opt.calibPath.empty())
    {
        juce::File calFile(opt.calibPath);
        if (calFile.existsAsFile())
            engine.loadCalibrationFromJson(calFile.loadFileAsString());
    }

    const int appliedParams = engine.loadPatchBytes(patchBytes.data(), apvts);
    const int nFrames = static_cast<int>(std::llround((opt.hold + opt.tail) * opt.sr));
    const int noteOffFrame = static_cast<int>(std::llround(opt.hold * opt.sr));

    std::vector<float> left(static_cast<size_t>(nFrames), 0.0f);
    std::vector<float> right(static_cast<size_t>(nFrames), 0.0f);

    juce::AudioBuffer<float> block(2, opt.blockSize);
    juce::MidiBuffer midi;

    int done = 0;
    bool noteOnSent = false;
    bool noteOffSent = false;

    while (done < nFrames)
    {
        const int chunk = std::min(opt.blockSize, nFrames - done);
        midi.clear();

        if (!noteOnSent)
        {
            midi.addEvent(juce::MidiMessage::noteOn(1, opt.note, static_cast<juce::uint8>(opt.vel)), 0);
            noteOnSent = true;
        }
        for (const auto &ev : opt.timedEvents)
        {
            const int evFrame = static_cast<int>(std::llround(ev.timeSec * opt.sr));
            if (done <= evFrame && evFrame < done + chunk)
            {
                const int offset = evFrame - done;
                if (ev.type == "cc")
                    midi.addEvent(juce::MidiMessage::controllerEvent(1, ev.arg1, std::clamp(ev.arg2, 0, 127)), offset);
                else if (ev.type == "at")
                    midi.addEvent(juce::MidiMessage::channelPressureChange(1, std::clamp(ev.arg1, 0, 127)), offset);
                else if (ev.type == "pb")
                    midi.addEvent(juce::MidiMessage::pitchWheel(1, std::clamp(ev.arg1, 0, 16383)), offset);
            }
        }
        if (!noteOffSent && done <= noteOffFrame && noteOffFrame < done + chunk)
        {
            midi.addEvent(juce::MidiMessage::noteOff(1, opt.note, static_cast<juce::uint8>(0)), noteOffFrame - done);
            noteOffSent = true;
        }

        block.setSize(2, chunk, false, true, true);
        block.clear();
        engine.processBlock(block, midi);

        std::memcpy(left.data() + done, block.getReadPointer(0), sizeof(float) * static_cast<size_t>(chunk));
        std::memcpy(right.data() + done, block.getReadPointer(1), sizeof(float) * static_cast<size_t>(chunk));
        done += chunk;
    }

    double peakL = 0.0, peakR = 0.0, sumSqL = 0.0, sumSqR = 0.0;
    int onsetSample = -1;
    for (int i = 0; i < nFrames; ++i)
    {
        const double l = left[static_cast<size_t>(i)];
        const double r = right[static_cast<size_t>(i)];
        peakL = std::max(peakL, std::abs(l));
        peakR = std::max(peakR, std::abs(r));
        sumSqL += l * l;
        sumSqR += r * r;
        if (onsetSample < 0 && std::abs(0.5 * (l + r)) > 1e-3)
            onsetSample = i;
    }

    auto toDb = [](double val) { return 20.0 * std::log10(std::max(val, 1e-9)); };
    const double rmsL = std::sqrt(sumSqL / std::max(1, nFrames));
    const double rmsR = std::sqrt(sumSqR / std::max(1, nFrames));
    const double peakDb = toDb(std::max(peakL, peakR));
    const double rmsDb = toDb(std::max(rmsL, rmsR));

    juce::File outFile(juce::File::getCurrentWorkingDirectory().getChildFile(juce::String(opt.outBase)));
    outFile.getParentDirectory().createDirectory();
    std::string basePath = outFile.getFullPathName().toStdString();

    juce::File wavFile(juce::String(basePath + ".wav"));
    wavFile.deleteFile();
    juce::WavAudioFormat wavFormat;
    {
        juce::AudioBuffer<float> outputBuffer(2, nFrames);
        outputBuffer.copyFrom(0, 0, left.data(), nFrames);
        outputBuffer.copyFrom(1, 0, right.data(), nFrames);
        std::unique_ptr<juce::AudioFormatWriter> writer(
            wavFormat.createWriterFor(new juce::FileOutputStream(wavFile), opt.sr, 2, 24, {}, 0));
        if (writer != nullptr)
            writer->writeFromAudioSampleBuffer(outputBuffer, 0, nFrames);
    }

    writeBin(basePath + ".bin", left, right);

    if (opt.jsonMeta)
    {
        std::cout << "{\n"
                  << "  \"patchName\": \"" << patchName << "\",\n"
                  << "  \"appliedParams\": " << appliedParams << ",\n"
                  << "  \"sampleRate\": " << opt.sr << ",\n"
                  << "  \"nFrames\": " << nFrames << ",\n"
                  << "  \"durationSec\": " << (nFrames / opt.sr) << ",\n"
                  << "  \"note\": " << opt.note << ",\n"
                  << "  \"velocity\": " << opt.vel << ",\n"
                  << "  \"peakDb\": " << peakDb << ",\n"
                  << "  \"rmsDb\": " << rmsDb << ",\n"
                  << "  \"peakL_Db\": " << toDb(peakL) << ",\n"
                  << "  \"peakR_Db\": " << toDb(peakR) << ",\n"
                  << "  \"rmsL_Db\": " << toDb(rmsL) << ",\n"
                  << "  \"rmsR_Db\": " << toDb(rmsR) << ",\n"
                  << "  \"onsetSample\": " << onsetSample << ",\n"
                  << "  \"wavPath\": \"" << wavFile.getFullPathName().replace("\\", "/").toStdString() << "\",\n"
                  << "  \"binPath\": \"" << (basePath + ".bin") << "\"\n"
                  << "}\n";
    }
    else
    {
        std::cout << "[ABDEep_Render] Patch: \"" << patchName << "\" (applied " << appliedParams << " params)\n"
                  << "  Frames: " << nFrames << " (" << (nFrames / opt.sr) << " s) @ " << opt.sr << " Hz\n"
                  << "  Note: " << opt.note << " (vel: " << opt.vel << ")\n"
                  << "  Peak: " << peakDb << " dBFS (L: " << toDb(peakL) << " dBFS, R: " << toDb(peakR) << " dBFS)\n"
                  << "  RMS:  " << rmsDb << " dBFS (L: " << toDb(rmsL) << " dBFS, R: " << toDb(rmsR) << " dBFS)\n"
                  << "  Onset sample: " << onsetSample << "\n"
                  << "  Output WAV: " << basePath << ".wav\n"
                  << "  Output BIN: " << basePath << ".bin\n";
    }

    return 0;
}
