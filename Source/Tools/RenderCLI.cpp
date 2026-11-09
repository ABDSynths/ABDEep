/**
 * @file Source/Tools/RenderCLI.cpp
 * @brief Offline / CLI Audio Renderer for ABDEep SynthEngine.
 *
 * Renders notes and presets through the ABDEep SynthEngine to WAV and .bin
 * for automated acoustical parity testing and calibration against the physical
 * Behringer DeepMind 12 hardware.
 *
 * Modes of loading patch:
 *   --bank <A-H> --program <0-127>    Load from Factory Banks
 *   --syx <path.syx>                  Load from SysEx file (Edit Buffer or Program Dump)
 *   --raw-bin <path.bin>              Load 242 bytes raw patch binary
 *   --raw-hex <hex>                   Load 242 bytes from hex string (484 chars)
 *   --patch OFF=VAL                   Override single parameter bytes (repeatable)
 *
 * Audio & MIDI parameters:
 *   --note N                          MIDI note (default: 60 = C4)
 *   --vel V                           Velocity (default: 100)
 *   --hold S                          Hold duration in seconds (default: 1.5)
 *   --tail S                          Tail release duration in seconds (default: 1.0)
 *   --sr HZ                           Sample rate (default: 44100.0)
 *   --block N                         Block size (default: 256)
 *   --calib <path>                    Load custom CalibrationSpec (XML or JSON)
 *   --out BASE                        Output base path (creates <BASE>.wav and <BASE>.bin)
 *   --json-meta                       Print JSON metadata to stdout
 */

#include <JuceHeader.h>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>

#include "Core/BankFileReader.h"
#include "Core/CalibrationSpec.h"
#include "Core/MidiTranslationEngine.h"
#include "Core/ParametersSpec.h"
#include "Core/PatchByteCodec.h"
#include "DSP/SynthEngine.h"

namespace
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

void printUsage()
{
    std::cout << "ABDEep_Render — Offline Audio Renderer for ABDEep SynthEngine\n\n"
              << "Uso:\n"
              << "  ABDEep_Render [options]\n\n"
              << "Patch Input Options:\n"
              << "  --bank <A-H>         Bank letter (e.g. A, B, ... H)\n"
              << "  --program <0-127>    Program number in bank\n"
              << "  --syx <file.syx>     Load from SysEx file\n"
              << "  --raw-bin <file.bin> Load 242-byte unpacked raw patch binary\n"
              << "  --raw-hex <hex>      Load 242-byte unpacked patch as hex string\n"
              << "  --patch OFF=VAL      Override byte offset (0-241) with value (0-255)\n\n"
              << "Performance & Timing:\n"
              << "  --note <N>           MIDI note number (default: 60)\n"
              << "  --vel <V>            MIDI velocity (default: 100)\n"
              << "  --hold <sec>         Hold time in seconds (default: 1.5)\n"
              << "  --tail <sec>         Tail release time in seconds (default: 1.0)\n"
              << "  --sr <Hz>            Sample rate (default: 44100)\n"
              << "  --block <N>          Block size (default: 256)\n"
              << "  --calib <file>       Custom CalibrationSpec (XML or JSON)\n"
              << "  --out <base>         Output base path (writes <base>.wav and <base>.bin)\n"
              << "  --json-meta          Print JSON metadata to stdout\n"
              << std::endl;
}

bool writeBin(const std::string &path, const std::vector<float> &left, const std::vector<float> &right)
{
    FILE *f = nullptr;
    if (fopen_s(&f, path.c_str(), "wb") != 0 || f == nullptr)
        return false;
    const uint32_t n = static_cast<uint32_t>(left.size());
    std::fwrite(&n, sizeof(uint32_t), 1, f);
    std::fwrite(left.data(), sizeof(float), n, f);
    std::fwrite(right.data(), sizeof(float), n, f);
    std::fclose(f);
    return true;
}

}  // namespace

int main(int argc, char *argv[])
{
    juce::ScopedJuceInitialiser_GUI juceInit;

    Options opt;

    for (int i = 1; i < argc; ++i)
    {
        std::string arg = argv[i];
        auto getNext = [&]() -> std::string
        {
            if (i + 1 >= argc)
            {
                std::cerr << "Error: " << arg << " requires an argument.\n";
                std::exit(2);
            }
            return argv[++i];
        };

        if (arg == "--help" || arg == "-h")
        {
            printUsage();
            return 0;
        }
        else if (arg == "--bank")
        {
            std::string b = getNext();
            if (!b.empty())
                opt.bankLetter = static_cast<char>(std::toupper(b[0]));
        }
        else if (arg == "--program")
            opt.program = std::stoi(getNext());
        else if (arg == "--syx")
            opt.syxPath = getNext();
        else if (arg == "--raw-bin")
            opt.rawBinPath = getNext();
        else if (arg == "--raw-hex")
            opt.rawHex = getNext();
        else if (arg == "--calib")
            opt.calibPath = getNext();
        else if (arg == "--out")
            opt.outBase = getNext();
        else if (arg == "--note")
            opt.note = std::stoi(getNext());
        else if (arg == "--vel")
            opt.vel = std::stoi(getNext());
        else if (arg == "--hold")
            opt.hold = std::stod(getNext());
        else if (arg == "--tail")
            opt.tail = std::stod(getNext());
        else if (arg == "--sr")
            opt.sr = std::stod(getNext());
        else if (arg == "--block")
            opt.blockSize = std::stoi(getNext());
        else if (arg == "--json-meta")
            opt.jsonMeta = true;
        else if (arg == "--patch")
        {
            std::string spec = getNext();
            auto eq = spec.find('=');
            if (eq == std::string::npos)
            {
                std::cerr << "Error: --patch expects OFF=VAL, got: " << spec << "\n";
                return 2;
            }
            int off = std::stoi(spec.substr(0, eq), nullptr, 0);
            int val = std::stoi(spec.substr(eq + 1), nullptr, 0);
            if (off < 0 || off >= 242 || val < 0 || val > 255)
            {
                std::cerr << "Error: --patch out of range: off=" << off << " val=" << val << "\n";
                return 2;
            }
            opt.patches.emplace_back(off, val);
        }
        else if (arg == "--cc-at")
        {
            // Format: T:CC=VAL (e.g. 0.0:1=127 or 0.4:64=127)
            std::string spec = getNext();
            auto colon = spec.find(':');
            auto eq = spec.find('=');
            if (colon == std::string::npos || eq == std::string::npos || colon >= eq)
            {
                std::cerr << "Error: --cc-at expects T:CC=VAL, got: " << spec << "\n";
                return 2;
            }
            double t = std::stod(spec.substr(0, colon));
            int cc = std::stoi(spec.substr(colon + 1, eq - colon - 1));
            int val = std::stoi(spec.substr(eq + 1));
            opt.timedEvents.push_back({t, "cc", cc, val});
        }
        else if (arg == "--aftertouch-at")
        {
            // Format: T:VAL (e.g. 0.0:127)
            std::string spec = getNext();
            auto colon = spec.find(':');
            if (colon == std::string::npos)
            {
                std::cerr << "Error: --aftertouch-at expects T:VAL, got: " << spec << "\n";
                return 2;
            }
            double t = std::stod(spec.substr(0, colon));
            int val = std::stoi(spec.substr(colon + 1));
            opt.timedEvents.push_back({t, "at", val, 0});
        }
        else if (arg == "--pitchbend-at")
        {
            // Format: T:VAL (e.g. 0.0:16383, 8192=center)
            std::string spec = getNext();
            auto colon = spec.find(':');
            if (colon == std::string::npos)
            {
                std::cerr << "Error: --pitchbend-at expects T:VAL, got: " << spec << "\n";
                return 2;
            }
            double t = std::stod(spec.substr(0, colon));
            int val = std::stoi(spec.substr(colon + 1));
            opt.timedEvents.push_back({t, "pb", val, 0});
        }
        else
        {
            std::cerr << "Unknown option: " << arg << "\n";
            printUsage();
            return 2;
        }
    }

    std::array<uint8_t, 242> patchBytes {};
    std::string patchName = "Custom Patch";
    bool patchLoaded = false;

    // 1. Try loading from bank + program
    if (opt.bankLetter >= 'A' && opt.bankLetter <= 'H' && opt.program >= 0 && opt.program < 128)
    {
        ABD::BankFileReader::BankData bankData;
        if (ABD::BankFileReader::loadBankFile(opt.bankLetter, bankData))
        {
            patchBytes = bankData.patches[opt.program];
            patchName = bankData.names[opt.program].toStdString();
            patchLoaded = true;
        }
        else
        {
            std::cerr << "Error: Failed to load bank " << opt.bankLetter << "\n";
            return 1;
        }
    }
    // 2. Try loading from .syx
    else if (!opt.syxPath.empty())
    {
        juce::File f(opt.syxPath);
        if (!f.existsAsFile())
        {
            std::cerr << "Error: SysEx file does not exist: " << opt.syxPath << "\n";
            return 1;
        }
        juce::MemoryBlock mb;
        f.loadFileAsData(mb);
        const auto *rawData = static_cast<const uint8_t *>(mb.getData());
        const size_t sz = mb.getSize();

        // Check if raw sysex starting with F0
        if (sz >= 287 && rawData[0] == 0xF0)
        {
            // Edit buffer response (cmd 0x04) or Program dump (cmd 0x02)
            const size_t headerLen = (sz >= 10 && rawData[6] == 0x02) ? 10 : 8;
            if (sz > headerLen + 1)
            {
                auto unpacked = MidiTranslationEngine::unpackDeepMindSysEx(rawData + headerLen, sz - headerLen - 1);
                if (unpacked.getSize() >= 242)
                {
                    unpacked.copyTo(patchBytes.data(), 0, 242);
                    char nameBuf[17] = {};
                    std::memcpy(nameBuf, patchBytes.data() + 223, 16);
                    patchName = juce::String(nameBuf).trim().toStdString();
                    patchLoaded = true;
                }
            }
        }
        else if (sz == 242)
        {
            std::memcpy(patchBytes.data(), rawData, 242);
            patchLoaded = true;
        }
        else
        {
            std::cerr << "Error: Unrecognized SysEx file format (size: " << sz << " bytes)\n";
            return 1;
        }
    }
    // 3. Try loading from raw binary
    else if (!opt.rawBinPath.empty())
    {
        std::ifstream bf(opt.rawBinPath, std::ios::binary);
        if (!bf)
        {
            std::cerr << "Error: Cannot open raw binary: " << opt.rawBinPath << "\n";
            return 1;
        }
        bf.read(reinterpret_cast<char *>(patchBytes.data()), 242);
        if (bf.gcount() == 242)
            patchLoaded = true;
        else
        {
            std::cerr << "Error: Raw binary must be 242 bytes (got " << bf.gcount() << ")\n";
            return 1;
        }
    }
    // 4. Try loading from raw hex
    else if (!opt.rawHex.empty())
    {
        if (opt.rawHex.length() == 484)
        {
            for (size_t i = 0; i < 242; ++i)
            {
                std::string byteStr = opt.rawHex.substr(i * 2, 2);
                patchBytes[i] = static_cast<uint8_t>(std::stoul(byteStr, nullptr, 16));
            }
            patchLoaded = true;
        }
        else
        {
            std::cerr << "Error: Raw hex must be 484 hex characters (242 bytes)\n";
            return 1;
        }
    }
    else
    {
        // Default: INIT Patch (Bank A, Program 0 or default preset)
        ABD::BankFileReader::BankData bankData;
        if (ABD::BankFileReader::loadBankFile('A', bankData))
        {
            patchBytes = bankData.patches[0];
            patchName = bankData.names[0].toStdString();
            patchLoaded = true;
        }
        else
        {
            // Minimal INIT fallback
            patchBytes[39] = 255;  // VCF Cutoff open
            patchBytes[40] = 0;    // VCF Reso 0
            patchBytes[18] = 255;  // VCA Level
            patchBytes[49] = 0;    // VCA Attack
            patchBytes[50] = 0;    // VCA Decay
            patchBytes[51] = 255;  // VCA Sustain
            patchBytes[52] = 20;   // VCA Release
            patchLoaded = true;
        }
    }

    // Apply any explicit command-line patch overrides
    for (const auto &[off, val] : opt.patches)
        patchBytes[off] = static_cast<uint8_t>(val);

    // Prepare Host & APVTS
    RenderHost host;
    juce::AudioProcessorValueTreeState apvts(host, nullptr, "Parameters", ParametersSpec::createLayout());

    // Prepare SynthEngine
    ABD::SynthEngine engine;
    engine.prepare(opt.sr, opt.blockSize);

    // Apply custom calibration if specified
    if (!opt.calibPath.empty())
    {
        juce::File calFile(opt.calibPath);
        if (calFile.existsAsFile())
        {
            juce::String content = calFile.loadFileAsString();
            engine.loadCalibrationFromJson(content);
        }
    }

    // Load patch into engine
    const int appliedParams = engine.loadPatchBytes(patchBytes.data(), apvts);

    // Setup rendering loop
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

    // Compute metrics
    double peakL = 0.0, peakR = 0.0;
    double sumSqL = 0.0, sumSqR = 0.0;
    int onsetSample = -1;

    for (int i = 0; i < nFrames; ++i)
    {
        const double l = left[static_cast<size_t>(i)];
        const double r = right[static_cast<size_t>(i)];
        const double mono = 0.5 * (l + r);

        peakL = std::max(peakL, std::abs(l));
        peakR = std::max(peakR, std::abs(r));
        sumSqL += l * l;
        sumSqR += r * r;

        if (onsetSample < 0 && std::abs(mono) > 1e-3)
            onsetSample = i;
    }

    auto toDb = [](double val) { return 20.0 * std::log10(std::max(val, 1e-9)); };
    const double rmsL = std::sqrt(sumSqL / std::max(1, nFrames));
    const double rmsR = std::sqrt(sumSqR / std::max(1, nFrames));
    const double peakDb = toDb(std::max(peakL, peakR));
    const double rmsDb = toDb(std::max(rmsL, rmsR));

    // Ensure output directory exists
    juce::File outFile(juce::File::getCurrentWorkingDirectory().getChildFile(juce::String(opt.outBase)));
    outFile.getParentDirectory().createDirectory();
    std::string basePath = outFile.getFullPathName().toStdString();

    // Write WAV (24-bit PCM)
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

    // Write BIN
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
