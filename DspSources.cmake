# ============================================================================
# ABDEep - Listas compartidas de fuentes (single-source, 100% C++20 sin JUCE)
#
# Consumidas por:
#   - dry/CMakeLists.txt  (plugin nativo vía ABDShared::PluginWrapper)
#   - wasm/CMakeLists.txt (motor WebAssembly vía Emscripten)
#
# NOTA: CMAKE_CURRENT_LIST_DIR apunta al directorio que contiene este fichero
# (la raiz del proyecto), sea quien sea el consumidor.
# ============================================================================

# ============================================================================
# Subconjuntos puros C++20 sin JUCE (Desktop/Pi/WASM/MCU)
# ============================================================================
set(ABDEEP_PURE_CORE_SOURCES
    "${CMAKE_CURRENT_LIST_DIR}/Source/Core/CalibrationSpec.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/Core/ParameterRegistry.gen.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/Core/ParameterConversion.gen.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/DriftEngine.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/ControlSequencer.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/Envelope.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXEngine.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXEngine_Params.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXEngine_Routing.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXEngine_Routing_Advanced.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXSlot.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXSlot_Factory.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/Filter.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/JunoVCF_ZDF.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/JunoVCF_ZDF_Process.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/LFO.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/ModulationMatrix.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/OSC1.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/OSC2.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine_MIDI.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine_MIDI_Release.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine_ModBus.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine_Output.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine_Parameters.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine_Parameters_EnvLfo.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine_Parameters_ModMap.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine_Parameters_Synth.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine_Process.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine_Snapshot.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthEngine_VoiceManager.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthVoice.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthVoice_Diagnostics.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthVoice_Filter.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthVoice_Filter_Models.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthVoice_Lifecycle.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthVoice_Pitch.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthVoice_Pitch_Mod.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthVoice_Process.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthVoice_Process_Mod.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/SynthVoice_VCA.cpp"
)

set(ABDEEP_PURE_ENHANCED_SOURCES
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/KorgMS20VCF.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/MoogLadderVCF.cpp"
)

set(ABDEEP_PURE_FX_CLASSIC_LITE_SOURCES
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXDelay.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXRolandBBDChorus.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXSimpleReverb.cpp"
)

set(ABDEEP_PURE_FX_FULL_SOURCES
    ${ABDEEP_PURE_FX_CLASSIC_LITE_SOURCES}
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXAnalogTapeDelay.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXAutoPan.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXBonsai.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXChorus.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXChorusD.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXCombulator.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXDecimDelay.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXDuckingDelay.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXEdison.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXEnhancer.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXFDNReverb.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXFairComp.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXFlanger.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXFrequencyShifter.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXGranularDelay.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXHybridReverb.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXMidasEQ.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXModDelayRev.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXMoodFilter.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXMultiBandDist.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXMultiTapDelay.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXNimbus.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXNoiseGate.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXOversamplingDistortion.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXPatternFreeze.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXPhaser.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXPitchShifter.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXRackAmp.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXResonator.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXRingModulator.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXRotarySpeaker.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXShimmerDelay.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXSimpleComp.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXSolinaEnsemble.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXSpaceEchoRE201.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXSpectralDelay.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXTapeDelay.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXTreemonster.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXVocoder.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXVocoder_Filter.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXVocoder_Process.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXWaveShaper.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/FX/FXZitaReverb.cpp"
)
