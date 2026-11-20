#pragma once

#include <JuceHeader.h>
#include <array>
#include <atomic>
#include <cstdint>

namespace ABD
{
    namespace Registry::Conversion
    {
        struct Entry;
    }

    /**
     * Cache de punteros `std::atomic<float>*` de APVTS (y entradas de conversión)
     * indexado por literal `const char*` sin asignaciones ni búsquedas por string
     * en el hilo de audio.
     */
    template <std::size_t Capacity>
    struct ApvtsParamCache
    {
        static_assert((Capacity & (Capacity - 1)) == 0, "Capacity must be a power of 2");

        struct Slot
        {
            const char* id = nullptr;
            std::atomic<float>* rawPtr = nullptr;
            const Registry::Conversion::Entry* convEntry = nullptr;
            bool convLookedUp = false;
        };

        const juce::AudioProcessorValueTreeState* boundApvts = nullptr;
        std::array<Slot, Capacity> slots {};

        void bindIfNeeded(const juce::AudioProcessorValueTreeState& apvts) noexcept
        {
            if (boundApvts != &apvts)
            {
                slots.fill(Slot {});
                boundApvts = &apvts;
            }
        }

        Slot* findOrInsert(juce::AudioProcessorValueTreeState& apvts, const char* id) noexcept
        {
            bindIfNeeded(apvts);
            const std::size_t mask = Capacity - 1;
            std::size_t idx = (reinterpret_cast<std::uintptr_t>(id) >> 3) & mask;

            for (std::size_t probe = 0; probe < Capacity; ++probe)
            {
                auto& s = slots[idx];
                if (s.id == id)
                    return &s;
                if (s.id == nullptr)
                {
                    s.id = id;
                    s.rawPtr = apvts.getRawParameterValue(id);
                    return &s;
                }
                idx = (idx + 1) & mask;
            }
            return nullptr;
        }
    };
} // namespace ABD
