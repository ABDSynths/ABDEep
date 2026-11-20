#include "SynthVoice.h"
#include <cmath>
#include "DSPHelpers.h"
#if DEEP_TARGET_MODEL >= 2
#include "../Core/CalibrationSpec.h"
#endif

namespace ABD
{
SynthVoice::SynthVoice()
{
    std::fill(std::begin(modSources), std::end(modSources), 0.0f);
}

void SynthVoice::prepare(double newSampleRate)
{
    sampleRate = DSP::validateSampleRate(newSampleRate);
    invSampleRate = 1.0 / sampleRate;
    cutoffSmoothCoeff = DSP::slewCoeffFromTimeConstant(DSP::kCutoffSmoothTauSec, sampleRate);
    ampSmoothCoeff = DSP::slewCoeffFromTimeConstant(DSP::kAmpSmoothTauSec, sampleRate);
    osc1.prepare(sampleRate);
    osc2.prepare(sampleRate);
    vcf.prepare(sampleRate);
#if DEEP_TARGET_MODEL >= 2
    moogVcf.prepare(sampleRate);
    korgVcf.prepare(sampleRate);
    lastVcfModel = -1;
    lastMoogSubMode = -1;
    lastKorgSubMode = -1;
#endif
    env1VCA.setSampleRate(sampleRate);
    env1VCA.reset();
    env2VCF.setSampleRate(sampleRate);
    env2VCF.reset();
    env3MOD.setSampleRate(sampleRate);
    env3MOD.reset();
    lfo1.setSampleRate(sampleRate);
    lfo1.reset();
    lfo2.setSampleRate(sampleRate);
    lfo2.reset();
    drift.setSampleRate(sampleRate);

    // Free-running DCO initial phase per voice (incoherent unison summing when oscKeyReset == false)
    const double p1 = static_cast<double>(noiseSeed & 0xFFFFu) / 65536.0;
    const double p2 = static_cast<double>((noiseSeed >> 16) & 0xFFFFu) / 65536.0;
    const double ps = static_cast<double>(((noiseSeed * 1664525u + 1013904223u) >> 16) & 0xFFFFu) / 65536.0;
    osc1.setPhase(p1);
    osc2.setPhase(p2);
    subPhase = ps;
    prevOsc1Phase = osc1.getPhase();
    diagnosticTonePhase = 0.0;
    prevLfo1Sample = 0.0f;
    prevLfo2Sample = 0.0f;
    noiseFilterState = 0.0f;
    noiseFilterState2 = 0.0f;
    smoothedCutoffLvl = params.vcfCutoff;
    smoothedAmpLevel = 0.0f;
    stealingFadeGain = 1.0f;
    portaActive = false;
    currentMidiNote = -1;
    lastMidiNote = -1;
    rootNoteTriggered = -1;
    lastPoleMode = -1;
    lastOversample = -1;
    lastVcfVoicingMode = -1;
    lastSmoothedCutoffLvl = -1.0f;
    lastDiagVcfCutoff = -1.0f;
}

void SynthVoice::setExternalModulation(ModSource source, float value)
{
    int idx = (int) source;
    if (idx >= 0 && idx < (int) ModSource::kMaxSources)
    {
        modSources[idx] = value;
    }
}
}  // namespace ABD
