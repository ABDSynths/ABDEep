#include "RenderCLI_Types.h"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstring>
#include <fstream>
#include <iostream>

#include "Core/BankFileReader.h"
#include "Core/MidiTranslationEngine.h"

namespace abdeep::render_cli
{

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
              << "  --json-meta          Print JSON metadata to stdout\n\n"
              << "MIDI Automation:\n"
              << "  --cc-at T:CC=VAL     Single controller event (e.g. 0.0:1=127)\n"
              << "  --cc-ramp T0:T1:CC=V0>V1:STEPS   Linear controller ramp (e.g. 0:1.4:1=0>127:20)\n"
              << "  --aftertouch-at T:VAL            Channel pressure event (e.g. 0.0:127)\n"
              << "  --pitchbend-at T:VAL             Pitch wheel event (8192 = center)\n"
              << std::endl;
}

int parseRenderCliArgs(int argc, char *argv[], Options &opt, bool &helpRequested)
{
    helpRequested = false;
    for (int i = 1; i < argc; ++i)
    {
        std::string arg = argv[i];
        auto getNext = [&](const std::string &flag) -> bool
        {
            if (i + 1 >= argc)
            {
                std::cerr << "Error: " << flag << " requires an argument.\n";
                return false;
            }
            ++i;
            return true;
        };

        if (arg == "--help" || arg == "-h")
        {
            printUsage();
            helpRequested = true;
            return 0;
        }
        else if (arg == "--bank")
        {
            if (!getNext(arg))
                return 2;
            std::string b = argv[i];
            if (!b.empty())
                opt.bankLetter = static_cast<char>(std::toupper(static_cast<unsigned char>(b[0])));
        }
        else if (arg == "--program")
        {
            if (!getNext(arg))
                return 2;
            opt.program = std::stoi(argv[i]);
        }
        else if (arg == "--syx")
        {
            if (!getNext(arg))
                return 2;
            opt.syxPath = argv[i];
        }
        else if (arg == "--raw-bin")
        {
            if (!getNext(arg))
                return 2;
            opt.rawBinPath = argv[i];
        }
        else if (arg == "--raw-hex")
        {
            if (!getNext(arg))
                return 2;
            opt.rawHex = argv[i];
        }
        else if (arg == "--calib")
        {
            if (!getNext(arg))
                return 2;
            opt.calibPath = argv[i];
        }
        else if (arg == "--out")
        {
            if (!getNext(arg))
                return 2;
            opt.outBase = argv[i];
        }
        else if (arg == "--note")
        {
            if (!getNext(arg))
                return 2;
            opt.note = std::stoi(argv[i]);
        }
        else if (arg == "--vel")
        {
            if (!getNext(arg))
                return 2;
            opt.vel = std::stoi(argv[i]);
        }
        else if (arg == "--hold")
        {
            if (!getNext(arg))
                return 2;
            opt.hold = std::stod(argv[i]);
        }
        else if (arg == "--tail")
        {
            if (!getNext(arg))
                return 2;
            opt.tail = std::stod(argv[i]);
        }
        else if (arg == "--sr")
        {
            if (!getNext(arg))
                return 2;
            opt.sr = std::stod(argv[i]);
        }
        else if (arg == "--block")
        {
            if (!getNext(arg))
                return 2;
            opt.blockSize = std::stoi(argv[i]);
        }
        else if (arg == "--json-meta")
        {
            opt.jsonMeta = true;
        }
        else if (arg == "--patch")
        {
            if (!getNext(arg))
                return 2;
            std::string spec = argv[i];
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
            if (!getNext(arg))
                return 2;
            std::string spec = argv[i];
            auto colon = spec.find(':');
            auto eq = spec.find('=');
            if (colon == std::string::npos || eq == std::string::npos || colon >= eq)
            {
                std::cerr << "Error: --cc-at expects T:CC=VAL, got: " << spec << "\n";
                return 2;
            }
            opt.timedEvents.push_back({std::stod(spec.substr(0, colon)),
                                       "cc",
                                       std::stoi(spec.substr(colon + 1, eq - colon - 1)),
                                       std::stoi(spec.substr(eq + 1))});
        }
        else if (arg == "--cc-ramp")
        {
            if (!getNext(arg))
                return 2;
            std::string spec = argv[i];
            const auto c1 = spec.find(':');
            const auto c2 = (c1 == std::string::npos) ? c1 : spec.find(':', c1 + 1);
            const auto eq = (c2 == std::string::npos) ? c2 : spec.find('=', c2 + 1);
            const auto gt = (eq == std::string::npos) ? eq : spec.find('>', eq + 1);
            const auto c3 = (gt == std::string::npos) ? gt : spec.find(':', gt + 1);
            if (c1 == std::string::npos || c2 == std::string::npos || eq == std::string::npos || gt == std::string::npos
                || c3 == std::string::npos)
            {
                std::cerr << "Error: --cc-ramp expects T0:T1:CC=V0>V1:STEPS, got: " << spec << "\n";
                return 2;
            }
            const double t0 = std::stod(spec.substr(0, c1));
            const double t1 = std::stod(spec.substr(c1 + 1, c2 - c1 - 1));
            const int cc = std::stoi(spec.substr(c2 + 1, eq - c2 - 1));
            const int v0 = std::stoi(spec.substr(eq + 1, gt - eq - 1));
            const int v1 = std::stoi(spec.substr(gt + 1, c3 - gt - 1));
            const int steps = std::stoi(spec.substr(c3 + 1));
            if (cc < 0 || cc > 127 || v0 < 0 || v0 > 127 || v1 < 0 || v1 > 127 || steps < 2 || steps > 1024 || t1 < t0
                || t0 < 0.0)
            {
                std::cerr << "Error: --cc-ramp out of range: " << spec << "\n";
                return 2;
            }
            for (int sIdx = 0; sIdx < steps; ++sIdx)
            {
                const double u = static_cast<double>(sIdx) / static_cast<double>(steps - 1);
                opt.timedEvents.push_back({t0 + (t1 - t0) * u,
                                           "cc",
                                           cc,
                                           std::clamp(static_cast<int>(std::lround(v0 + (v1 - v0) * u)), 0, 127)});
            }
        }
        else if (arg == "--aftertouch-at" || arg == "--pitchbend-at")
        {
            if (!getNext(arg))
                return 2;
            std::string spec = argv[i];
            auto colon = spec.find(':');
            if (colon == std::string::npos)
            {
                std::cerr << "Error: " << arg << " expects T:VAL, got: " << spec << "\n";
                return 2;
            }
            opt.timedEvents.push_back({std::stod(spec.substr(0, colon)),
                                       (arg == "--aftertouch-at") ? "at" : "pb",
                                       std::stoi(spec.substr(colon + 1)),
                                       0});
        }
        else
        {
            std::cerr << "Unknown option: " << arg << "\n";
            printUsage();
            return 2;
        }
    }
    return 0;
}

int loadPatchFromOptions(const Options &opt, std::array<std::uint8_t, 242> &patchBytes, std::string &patchName)
{
    if (opt.bankLetter >= 'A' && opt.bankLetter <= 'H' && opt.program >= 0 && opt.program < 128)
    {
        ABD::BankFileReader::BankData bankData;
        if (!ABD::BankFileReader::loadBankFile(opt.bankLetter, bankData))
        {
            std::cerr << "Error: Failed to load bank " << opt.bankLetter << "\n";
            return 1;
        }
        patchBytes = bankData.patches[opt.program];
        patchName = bankData.names[opt.program].toStdString();
        return 0;
    }
    if (!opt.syxPath.empty())
    {
        juce::File f(opt.syxPath);
        if (!f.existsAsFile())
        {
            std::cerr << "Error: SysEx file does not exist: " << opt.syxPath << "\n";
            return 1;
        }
        juce::MemoryBlock mb;
        f.loadFileAsData(mb);
        const auto *rawData = static_cast<const std::uint8_t *>(mb.getData());
        const size_t sz = mb.getSize();
        if (sz >= 287 && rawData[0] == 0xF0)
        {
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
                    return 0;
                }
            }
        }
        if (sz == 242)
        {
            std::memcpy(patchBytes.data(), rawData, 242);
            return 0;
        }
        std::cerr << "Error: Unrecognized SysEx file format (size: " << sz << " bytes)\n";
        return 1;
    }
    if (!opt.rawBinPath.empty())
    {
        std::ifstream bf(opt.rawBinPath, std::ios::binary);
        if (!bf)
        {
            std::cerr << "Error: Cannot open raw binary: " << opt.rawBinPath << "\n";
            return 1;
        }
        bf.read(reinterpret_cast<char *>(patchBytes.data()), 242);
        if (bf.gcount() == 242)
            return 0;
        std::cerr << "Error: Raw binary must be 242 bytes (got " << bf.gcount() << ")\n";
        return 1;
    }
    if (!opt.rawHex.empty())
    {
        if (opt.rawHex.length() != 484)
        {
            std::cerr << "Error: Raw hex must be 484 hex characters (242 bytes)\n";
            return 1;
        }
        for (size_t i = 0; i < 242; ++i)
            patchBytes[i] = static_cast<std::uint8_t>(std::stoul(opt.rawHex.substr(i * 2, 2), nullptr, 16));
        return 0;
    }

    ABD::BankFileReader::BankData bankData;
    if (ABD::BankFileReader::loadBankFile('A', bankData))
    {
        patchBytes = bankData.patches[0];
        patchName = bankData.names[0].toStdString();
    }
    else
    {
        patchBytes[39] = 255;
        patchBytes[40] = 0;
        patchBytes[18] = 255;
        patchBytes[49] = 0;
        patchBytes[50] = 0;
        patchBytes[51] = 255;
        patchBytes[52] = 20;
    }
    return 0;
}

}  // namespace abdeep::render_cli
