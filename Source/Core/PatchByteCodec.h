#pragma once

#include <algorithm>
#include <cstdint>

#include <JuceHeader.h>

#include "ParameterRegistry.gen.h"

namespace ABD
{
namespace PatchByteCodec
{

/**
 * Convierte un byte físico del preset DM12 (0-255) al valor normalizado 0-1
 * que espera el parámetro APVTS. Réplica exacta de registry.gen.js:29-35
 * (rawToNormalized): bipolar → Fórmula C por tramos (raw < 128 ? (raw/128)*0.5 : 0.5+((raw-128)/127)*0.5);
 * enum → raw/enumMax; value → raw/255. Los offsets sin entrada en el registro caen a raw/255.
 */
inline float rawToNormalized(std::uint16_t byteOffset, std::uint8_t raw) noexcept
{
    const auto *p = Registry::findParameterByOffset(byteOffset);
    if (p == nullptr)
        return static_cast<float>(raw) / 255.0f;

    switch (p->codecType)
    {
    case 1:  // bipolar (Fórmula C por tramos / piecewise)
        if (raw < 128)
            return (static_cast<float>(raw) / 128.0f) * 0.5f;
        return 0.5f + ((static_cast<float>(raw) - 128.0f) / 127.0f) * 0.5f;
    case 2:  // enum
        if (p->enumMax > 0)
            return std::min(1.0f, static_cast<float>(raw) / static_cast<float>(p->enumMax));
        return static_cast<float>(raw) / 255.0f;
    default:  // value
        return static_cast<float>(raw) / 255.0f;
    }
}

/**
 * Devuelve el valor máximo nativo en el dump de hardware DeepMind 12 para el
 * parámetro `paramIndex` (0..11) del algoritmo de efecto `fxType` (1..35),
 * conforme a `docs/deepmind_fx.md`. Los parámetros continuos de FX en el
 * hardware operan en la escala `0..100` (donde `50` representa el centro o
 * ganancia unidad `0 dB` en controles bipolares como EQ, niveles por banda,
 * balance, tono o semitonos), mientras que los selectores discretos usan su
 * tope de enumeración exacto.
 */
inline float fxParamHardwareMax(std::uint8_t fxType, int paramIndex) noexcept
{
    switch (fxType)
    {
    case 7:  // RackAmp
        if (paramIndex == 8)
            return 1.0f;  // cabinet (0..1)
        return 100.0f;
    case 8:  // MoodFilter
        if (paramIndex == 4)
            return 3.0f;  // type (0..3)
        if (paramIndex == 6)
            return 6.0f;  // wave (0..6)
        if (paramIndex == 11)
            return 1.0f;  // poles (0..1)
        return 100.0f;
    case 12:  // ModDlyRev
        if (paramIndex == 1)
            return 3.0f;  // factor (0..3)
        if (paramIndex == 6)
            return 1.0f;  // mode (0..1)
        if (paramIndex == 7)
            return 2.0f;  // rType (0..2)
        return 100.0f;
    case 13:  // Delay
        if (paramIndex == 2)
            return 3.0f;  // mode (0..3)
        if (paramIndex == 3 || paramIndex == 4)
            return 8.0f;  // factorL/R (0..8)
        return 100.0f;
    case 14:  // 3TapDelay
        if (paramIndex == 4 || paramIndex == 7)
            return 8.0f;  // factorA/B (0..8)
        if (paramIndex == 10)
            return 1.0f;  // x-feed (0..1)
        return 100.0f;
    case 15:  // 4TapDelay
        if (paramIndex == 3)
            return 6.0f;  // spread (0..6)
        if (paramIndex == 4 || paramIndex == 6 || paramIndex == 8)
            return 8.0f;  // factorA/B/C (0..8)
        if (paramIndex == 10)
            return 1.0f;  // x-feed (0..1)
        return 100.0f;
    case 16:  // RotarySpkr
        if (paramIndex == 6 || paramIndex == 7)
            return 1.0f;  // motor/speed (0..1)
        return 100.0f;
    case 17:  // Chorus-D
        if (paramIndex == 2)
            return 100.0f;  // mix (0..100)
        return 1.0f;        // on, mode, sw1..sw4 (0..1)
    case 18:                // Enhancer
        if (paramIndex == 8)
            return 1.0f;  // solo (0..1)
        return 100.0f;
    case 19:  // EdisonEX1
        if (paramIndex <= 2)
            return 1.0f;  // on, inMode, outMode (0..1)
        return 100.0f;
    case 22:  // tcDeepRvrb
        if (paramIndex == 0)
            return 10.0f;  // preset (0..10)
        return 100.0f;
    case 25:  // delayVerb
        if (paramIndex == 1)
            return 13.0f;  // pattern (0..13)
        return 100.0f;
    case 28:  // vintageRev
        if (paramIndex == 11)
            return 1.0f;  // freeze (0..1)
        return 100.0f;
    case 30:  // midasEQ
        if (paramIndex == 10)
            return 1.0f;  // eq in/out (0..1)
        return 100.0f;
    case 31:  // fairComp
        if (paramIndex == 0)
            return 3.0f;  // mode (0..3)
        return 100.0f;
    case 32:  // mulBndDist
        if (paramIndex == 1)
            return 5.0f;  // distType (0..5)
        if (paramIndex == 10)
            return 11.0f;  // cabinet (0..11)
        return 100.0f;
    case 33:  // noiseGate
        if (paramIndex == 6)
            return 2.0f;  // mode (0..2)
        if (paramIndex == 7)
            return 1.0f;  // power (0..1)
        return 100.0f;
    case 34:  // decimDelay
        if (paramIndex == 3 || paramIndex == 4)
            return 8.0f;  // factorL/R (0..8)
        if (paramIndex == 8)
            return 3.0f;  // filter type (0..3)
        if (paramIndex == 11)
            return 1.0f;  // decimate pre/post (0..1)
        return 100.0f;
    default:
        return 100.0f;
    }
}

/**
 * Convierte un byte de un dump completo de 242 bytes del DeepMind 12 a `0..1`
 * teniendo en cuenta el tipo de efecto activo de cada slot (`bytes 166, 179,
 * 192, 205`) para los parámetros de inserción (`bytes 167..217`) y las ganancias
 * de salida de slot (`bytes 218..221`, donde `100` equivale a ganancia unidad).
 */
inline float rawPatchByteToNormalized(const std::uint8_t *patch242, std::uint16_t byteOffset) noexcept
{
    if (patch242 == nullptr)
        return 0.0f;

    const std::uint8_t raw = patch242[byteOffset];

    // FX1..FX4 slot output gains (bytes 218..221): hardware nominal unity is 100
    if (byteOffset >= 218 && byteOffset <= 221)
        return std::clamp(static_cast<float>(raw) / 100.0f, 0.0f, 1.0f);

    // FX1 params (bytes 167..178, type at 166)
    if (byteOffset >= 167 && byteOffset <= 178)
    {
        const float maxVal = fxParamHardwareMax(patch242[166], static_cast<int>(byteOffset - 167));
        return std::clamp(static_cast<float>(raw) / maxVal, 0.0f, 1.0f);
    }
    // FX2 params (bytes 180..191, type at 179)
    if (byteOffset >= 180 && byteOffset <= 191)
    {
        const float maxVal = fxParamHardwareMax(patch242[179], static_cast<int>(byteOffset - 180));
        return std::clamp(static_cast<float>(raw) / maxVal, 0.0f, 1.0f);
    }
    // FX3 params (bytes 193..204, type at 192)
    if (byteOffset >= 193 && byteOffset <= 204)
    {
        const float maxVal = fxParamHardwareMax(patch242[192], static_cast<int>(byteOffset - 193));
        return std::clamp(static_cast<float>(raw) / maxVal, 0.0f, 1.0f);
    }
    // FX4 params (bytes 206..217, type at 205)
    if (byteOffset >= 206 && byteOffset <= 217)
    {
        const float maxVal = fxParamHardwareMax(patch242[205], static_cast<int>(byteOffset - 206));
        return std::clamp(static_cast<float>(raw) / maxVal, 0.0f, 1.0f);
    }

    return rawToNormalized(byteOffset, raw);
}

}  // namespace PatchByteCodec
}  // namespace ABD

namespace ABD
{
namespace PatchByteCodec
{

/**
 * Escribe un patch DM12 completo (242 bytes) en la APVTS: recorre el registro
 * de parámetros, convierte cada byte físico a normalizado con rawPatchByteToNormalized()
 * y lo mete en el parámetro homónimo vía getRawParameterValue().
 *
 * No toca el host (sin setValueNotifyingHost): el caller re-sincroniza el
 * motor con SynthEngine::updateParameters(), que es quien lee los raw values.
 * Devuelve el número de parámetros escritos (0 si el registro no coincide
 * con el árbol, p. ej. layout distinto).
 */
inline int applyToApvts(const std::uint8_t *patch242, juce::AudioProcessorValueTreeState &apvts)
{
    jassert(patch242 != nullptr);
    if (patch242 == nullptr)
        return 0;

    int escritos = 0;
    for (const auto &p : Registry::kParameters)
    {
        if (p.byteOffset >= Registry::kByteMapSize)
            continue;

        const float normalizado = rawPatchByteToNormalized(patch242, p.byteOffset);
        if (auto *raw = apvts.getRawParameterValue(p.id))
        {
            float domainVal = normalizado;
            if (auto *param = apvts.getParameter(p.id))
                domainVal = param->convertFrom0to1(normalizado);
            raw->store(domainVal, std::memory_order_relaxed);
            ++escritos;
        }
    }
    return escritos;
}

}  // namespace PatchByteCodec
}  // namespace ABD
