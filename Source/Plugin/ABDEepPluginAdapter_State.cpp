#include "Plugin/ABDEepPluginEngine.h"

#include <SynthCore/MiniJsonParser.h>

#include <algorithm>
#include <cctype>
#include <cstdio>

namespace abd::plugin
{

std::string ABDEepPluginEngine::serializeStateJson() const
{
    std::string out = "{";
    for (std::size_t i = 0; i < ABD::Registry::kParameterCount; ++i)
    {
        if (i > 0)
            out += ',';
        out += '"';
        out += ABD::Registry::kParameters[i].id;
        out += "\":";
        char buf[32];
        std::snprintf(buf, sizeof(buf), "%.6g", static_cast<double>(normValues_[i]));
        out += buf;
    }
    out += ",\"presetName\":\"" + presetName_ + "\",\"midiLearnJson\":\"{}\"}";
    return out;
}

bool ABDEepPluginEngine::deserializeStateJson(std::string_view jsonText)
{
    abd::synth::json::JsonValue root;
    if (!abd::synth::json::parseJson(jsonText, root) || !root.isObject())
        return false;
    const auto *paramsObj = root.find("params");
    const auto &obj = (paramsObj && paramsObj->isObject()) ? *paramsObj : root;

    for (std::size_t i = 0; i < ABD::Registry::kParameterCount; ++i)
    {
        if (const auto *val = obj.find(ABD::Registry::kParameters[i].id))
        {
            if (val->isNumber())
                setParamByIndex(static_cast<std::uint32_t>(i), static_cast<float>(val->numVal));
        }
    }
    return true;
}

std::string ABDEepPluginEngine::handleCustomBridgeCall(std::string_view method, std::string_view argsJson)
{
    if (method == "readFactoryBankFile")
    {
        abd::synth::json::JsonValue args;
        if (abd::synth::json::parseJson(argsJson, args) && args.type == abd::synth::json::JsonValue::Type::Array
            && !args.arrVal.empty())
        {
            std::string letter = args.arrVal[0].strVal;
            for (char &c : letter)
                c = static_cast<char>(std::toupper(static_cast<unsigned char>(c)));
            const std::string targetPath = "/resources/Banks/Factory Banks V1.1.2/Synth Bank " + letter + ".syx";
            for (const auto &res : getEmbeddedWebResources())
            {
                if (res.path && targetPath == res.path && res.data && res.size > 0)
                {
                    std::string hex;
                    hex.reserve(res.size * 3 + 2);
                    hex.push_back('"');
                    static constexpr char kHex[] = "0123456789abcdef";
                    for (std::size_t i = 0; i < res.size; ++i)
                    {
                        if (i > 0)
                            hex.push_back(' ');
                        hex.push_back(kHex[(res.data[i] >> 4) & 0x0F]);
                        hex.push_back(kHex[res.data[i] & 0x0F]);
                    }
                    hex.push_back('"');
                    return hex;
                }
            }
        }
        return "\"\"";
    }
    if (method == "getBuildInfo")
    {
        return "{\"version\":\"1.0.0\",\"backend\":\"PluginWrapper\",\"platform\":\"native\"}";
    }
    if (method == "setPresetName")
    {
        abd::synth::json::JsonValue args;
        if (abd::synth::json::parseJson(argsJson, args) && args.type == abd::synth::json::JsonValue::Type::Array
            && !args.arrVal.empty())
            presetName_ = args.arrVal[0].strVal;
        return "null";
    }
    if (method == "getMidiLearnState")
    {
        return "\"" + midiLearnJson_ + "\"";
    }
    if (method == "setMidiLearnState")
    {
        abd::synth::json::JsonValue args;
        if (abd::synth::json::parseJson(argsJson, args) && args.type == abd::synth::json::JsonValue::Type::Array
            && !args.arrVal.empty())
            midiLearnJson_ = args.arrVal[0].strVal;
        return "null";
    }
    return "{}";
}

void ABDEepPluginEngine::setNormByKey(const char *key, float norm01) noexcept
{
    if (const auto *entry = ABD::Registry::findParameterById(key))
    {
        const auto idx = static_cast<std::uint32_t>(entry->index);
        normValues_[idx] = std::clamp(norm01, 0.0f, 1.0f);
        store_.setNormalized(entry->id, normValues_[idx]);
    }
}

void ABDEepPluginEngine::resetToInitPatch() noexcept
{
    store_.resetToDefaults();
    for (std::size_t i = 0; i < ABD::Registry::kParameterCount; ++i)
    {
        const auto &p = ABD::Registry::kParameters[i];
        normValues_[i] = (p.defaultValue >= 0.0f) ? std::clamp(p.defaultValue, 0.0f, 1.0f) : 0.0f;
        store_.setNormalized(p.id, normValues_[i]);
    }

    // Audible Init Patch defaults
    setNormByKey("osc1_saw_enable", 1.0f);
    setNormByKey("osc1_range", 0.5f);
    setNormByKey("osc2_range", 0.5f);
    setNormByKey("vcf_cutoff", 1.0f);
    setNormByKey("vcf_env_polarity", 1.0f);
    setNormByKey("vca_level", 0.8f);
    setNormByKey("vca_env_depth", 1.0f);
    setNormByKey("env1_sustain", 1.0f);
    setNormByKey("env1_release", 0.25f);
    setNormByKey("env2_sustain", 1.0f);
    setNormByKey("env2_release", 0.25f);
    setNormByKey("global_volume", 0.8f);
    paramsDirty_ = true;
}

void ABDEepPluginEngine::initDescriptors()
{
    for (std::size_t i = 0; i < ABD::Registry::kParameterCount; ++i)
    {
        const auto &p = ABD::Registry::kParameters[i];
        auto &d = descriptors_[i];
        d.id = static_cast<std::uint32_t>(i);
        d.key = p.id;
        d.name = p.id;
        d.module = p.region ? p.region : "";
        d.minValue = 0.0f;
        d.maxValue = 1.0f;
        d.defaultValue = (p.defaultValue >= 0.0f) ? std::clamp(p.defaultValue, 0.0f, 1.0f) : 0.0f;
        d.flags = kParamAutomatable;
        if (p.codecType == 2)
            d.flags |= (p.enumMax <= 1 ? kParamBoolean : kParamStepped);
    }
}

}  // namespace abd::plugin
