#include "OSC1.h"
#include <algorithm>
#include <cmath>
#include "DSPHelpers.h"

namespace ABD
{
OSC1::OSC1() {}

void OSC1::prepare(double sampleRate)
{
    currentSampleRate = sampleRate;
    phase = 0.0;
    phaseInc = 0.0;
    currentPwmDuty = 0.5;
    pwmSlewCoeff = DSP::slewCoeffFromTimeConstant(DSP::kPwmSlewTauSec, sampleRate);
}

void OSC1::setFrequency(double hz)
{
    baseFrequency = hz;
}

void OSC1::setModulationValue(int destination, float value)
{
    if (destination == kPitchMod)
    {
        pitchModValue = value;
    }
    else if (destination == kPWM)
    {
        pwmModValue = value;
    }
}

void OSC1::setSawActive(bool active)
{
    sawActive = active;
}

void OSC1::setSquareActive(bool active)
{
    squareActive = active;
}

float OSC1::nextSample()
{
    if (currentSampleRate <= 0.0)
        return 0.0f;

    // --- Phase advance ---
    double modHz = (pitchModValue == 0.0f) ? baseFrequency : (baseFrequency * std::pow(2.0, pitchModValue / 12.0));
    double dt = modHz / currentSampleRate;
    phase += dt;
    bool phaseWrapped = (phase >= 1.0);
    if (phaseWrapped)
        phase -= 1.0;

    phaseInc = dt;

    float outSample = 0.0f;
    const float blepDt = static_cast<float>(dt);

    // --- Sawtooth with curvature + PolyBLEP ---
    if (sawActive)
    {
        float pos = DSP::sawCurvature(static_cast<float>(phase), sawCurve);
        float saw = 2.0f * pos - 1.0f;

        // PolyBLEP correction at phase wrap (saw jumps from +1 to -1, step = -2)
        // polyBlep2 handles both sides: t≈0 (after wrap) and t≈1 (before wrap)
        saw -= DSP::polyBlep2(static_cast<float>(phase), blepDt);

        outSample += saw;
    }

    // --- Pulse with PWM + slew limiting + PolyBLEP at both edges ---
    if (squareActive)
    {
        // Map PWM modulation [0..1] to duty cycle.
        // HW forensic (Bloque 5 / Battery 5.B): At fader byte 255 (pwmModValue >= 0.996f),
        // the DCO1 comparator threshold exceeds the ramp peak and the pulse wave
        // collapses completely to DC (0 AC output).
        float targetDuty = 0.5f + (pwmModValue - 0.5f) * 0.89f;
        if (pwmModValue >= 0.996f)
            targetDuty = 1.0f;
        else
            targetDuty = std::clamp(targetDuty, 0.055f, 0.945f);

        // Slew limit to smooth PWM transitions (prevents clicks)
        // SR-normalized coefficient: same physical response at any sample rate
        currentPwmDuty = DSP::slewLimit(currentPwmDuty, targetDuty, pwmSlewCoeff);

        if (currentPwmDuty >= 0.995f)
        {
            // Collapsed pulse (DC coupled out by analog high-pass / blocking caps -> 0 AC)
        }
        else
        {
            // Bipolar pulse wave
            float pulse = (phase < currentPwmDuty) ? 1.0f : -1.0f;

            // PolyBLEP correction at phase wrap — RISING edge (-1 → +1)
            pulse += DSP::polyBlep2(static_cast<float>(phase), blepDt);

            // PolyBLEP correction at duty cycle edge — FALLING edge (+1 → -1), so subtract
            float distFromEdge = static_cast<float>(phase) - currentPwmDuty;
            if (distFromEdge < 0.0f)
                distFromEdge += 1.0f;
            pulse -= DSP::polyBlep2(distFromEdge, blepDt);

            outSample += pulse;
        }
    }

    // --- Halve level if both waveforms active (matches original scaling) ---
    if (sawActive && squareActive)
    {
        outSample *= 0.5f;
    }

    return outSample;
}
}  // namespace ABD
