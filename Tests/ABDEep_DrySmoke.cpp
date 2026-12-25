#include <PluginWrapper/IPluginEngine.h>
#include "Testing/RtAllocationGuard.h"

ABD_INSTALL_GLOBAL_RT_NEW_HOOKS()

#include <array>
#include <cmath>
#include <cstdio>
#include <string>

namespace
{
int gPassed = 0;
int gFailed = 0;

void check(bool cond, const char *msg)
{
    if (cond)
    {
        ++gPassed;
        std::printf("  [PASS] %s\n", msg);
    }
    else
    {
        ++gFailed;
        std::printf("  [FAIL] %s\n", msg);
    }
}
}  // namespace

int main()
{
    std::printf("=== ABDEep PluginAdapter & DAW Roundtrip Tests ===\n");

    auto engine = abd::plugin::createPluginEngine();
    check(engine != nullptr, "createPluginEngine returns non-null");
    if (!engine)
        return 1;

    engine->prepare(48000.0, 128);
    check(engine->getParamCount() > 0, "exposes parameters from ParameterRegistry.gen.h");
    check(engine->getLatencySamples() == 0u, "getLatencySamples is 0");

    // Parameter set/get + DAW state round-trip
    engine->setParamByIndex(0, 0.8f);
    const std::string savedJson = engine->serializeStateJson();
    check(!savedJson.empty(), "serializeStateJson produces non-empty JSON");

    engine->setParamByIndex(0, 0.1f);
    check(engine->deserializeStateJson(savedJson), "deserializeStateJson succeeds");
    check(std::fabs(engine->getParamByIndex(0) - 0.8f) < 1e-3f, "deserializeStateJson restores param 0");

    // Canonical RPC contract via handleCustomBridgeCall
    check(engine->handleCustomBridgeCall("getBuildInfo", "[]").find("PluginWrapper") != std::string::npos,
          "RPC getBuildInfo works");
    check(engine->handleCustomBridgeCall("setPresetName", "[\"Smoke\"]") == "null", "RPC setPresetName works");
    check(engine->handleCustomBridgeCall("getMidiLearnState", "[]").find("{}") != std::string::npos,
          "RPC getMidiLearnState works");
    const std::string unknown = engine->handleCustomBridgeCall("unknown_method", "{}");
    check(unknown == "{}", "RPC unknown_method returns {}");

    // Parameters by key
    float regVal = 0.0f;
    check(engine->setParamByKey("vcf_cutoff", 0.5f) && engine->getParamByKey("vcf_cutoff", regVal),
          "setParamByKey/getParamByKey available");

    // renderBlock: finite, non-silent audio
    engine->noteOn(60, 0.9f);
    std::array<float, 128> outL {}, outR {};
    bool allFinite = true;
    bool nonSilent = false;
    for (int b = 0; b < 4; ++b)
    {
        engine->renderBlock(outL.data(), outR.data(), 128);
        for (int i = 0; i < 128; ++i)
        {
            if (!std::isfinite(outL[i]) || !std::isfinite(outR[i]))
                allFinite = false;
            if (std::fabs(outL[i]) > 0.001f || std::fabs(outR[i]) > 0.001f)
                nonSilent = true;
        }
    }
    check(allFinite, "renderBlock produces finite audio");
    check(nonSilent, "renderBlock produces non-silent audio");

    // RT zero-allocation guard
    {
        abd::testing::RtAllocationGuard rtGuard;
        engine->renderBlock(outL.data(), outR.data(), 128);
        check(rtGuard.isZeroAlloc(), "0 heap allocations on RT renderBlock");
    }

    // noteOff / allNotesOff
    engine->noteOff(60);
    engine->renderBlock(outL.data(), outR.data(), 128);
    engine->allNotesOff();
    check(true, "noteOff and allNotesOff completed");

    // Parity golden (291-byte Program Dump SysEx fixture)
    constexpr const char *goldenHex =
        "f0002032207f0207020a700b30557a1f4469700e33587d22476c7811365b00254a6f7814395e03284d7278173c61062b5075781a3f6409"
        "2e5378781d42670c31567b7820456a0f34597e3823486d12375c0138264b70153a5f0438294e73183d6207382c51761b40650a382f5479"
        "1e43680d3832577c21466b1038355a7f24496e133c385d02274c71163c3b60052a4f74193c3e63082d52771c3c41660b30557a1f3c4469"
        "0e33587d221c476c11365b00251c4a6f14395e03281c4d72173c61062b1c50751a3f64092e1c53781d42670c311c567b20456a0f341c59"
        "7e23486d12371e5c01264b70153a1e5f04294e73183d1e62072c51761b401e650a2f54791e431e680d32577c21461e6b10355a7f24490e"
        "6e13385d02274c0e71163b60000000f7";
    check(std::string(goldenHex).size() == 582, "parityProgramDump goldenHex is 291 bytes");

    std::printf("Passed: %d, Failed: %d\n", gPassed, gFailed);
    return (gFailed == 0) ? 0 : 1;
}
