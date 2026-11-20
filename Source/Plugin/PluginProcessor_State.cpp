#include "PluginProcessor.h"
#include <cmath>

void ABDEepAudioProcessor::setPresetName (const juce::String& newName)
{
    if (currentPresetName != newName)
    {
        currentPresetName = newName;
        updateHostDisplay (juce::AudioProcessor::ChangeDetails().withProgramChanged (true));
    }
}

int ABDEepAudioProcessor::getNumPrograms()
{
    return 1024; // 8 banks × 128 programs
}

int ABDEepAudioProcessor::getCurrentProgram()
{
    int bank = patchController.getCurrentBank();
    int prog = patchController.getCurrentProgram();
    return bank * 128 + prog;
}

void ABDEepAudioProcessor::setCurrentProgram (int index)
{
    if (index < 0 || index >= 1024)
        return;
    int bank = index / 128;
    int prog = index % 128;
    patchController.scheduleApply (bank, prog);
}

const juce::String ABDEepAudioProcessor::getProgramName (int index)
{
    if (index < 0 || index >= 1024)
        return {};
    int bank = index / 128;
    int prog = index % 128;
    char letter = 'A' + bank;
    const auto letterStr = juce::String::charToString (letter);
    if (!patchController.isBankLoaded (bank))
        return "Bank " + letterStr + " Patch " + juce::String (prog + 1) + " (not loaded)";
    auto& bankData = patchController.getBankData (bank);
    juce::String name = bankData.names[prog];
    return "Bank " + letterStr + " Patch " + juce::String (prog + 1) + (name.isEmpty() ? "" : " " + name);
}

void ABDEepAudioProcessor::changeProgramName (int index, const juce::String& newName)
{
    juce::ignoreUnused (index);
    setPresetName (newName);
}

void ABDEepAudioProcessor::getStateInformation (juce::MemoryBlock& destData)
{
    auto state = apvts.copyState();
    state.setProperty ("presetName", currentPresetName, nullptr);
    state.setProperty ("version", 1, nullptr);
    state.setProperty ("pc_bank", patchController.getCurrentBank(), nullptr);
    state.setProperty ("pc_program", patchController.getCurrentProgram(), nullptr);
    state.setProperty ("midiLearnJson", getMidiLearnState(), nullptr);
    std::unique_ptr<juce::XmlElement> xml (state.createXml());
    copyXmlToBinary (*xml, destData);
}

void ABDEepAudioProcessor::setStateInformation (const void* data, int sizeInBytes)
{
    std::unique_ptr<juce::XmlElement> xmlState (getXmlFromBinary (data, sizeInBytes));
    if (xmlState != nullptr && xmlState->hasTagName (apvts.state.getType()))
    {
        auto newState = juce::ValueTree::fromXml (*xmlState);

        // Leer versión del esquema con fallback a 0 para proyectos anteriores
        int schemaVersion = newState.getProperty ("version", 0);
        juce::ignoreUnused (schemaVersion);

        if (newState.hasProperty ("presetName"))
            currentPresetName = newState.getProperty ("presetName").toString();

        if (newState.hasProperty ("midiLearnJson"))
            setMidiLearnState (newState.getProperty ("midiLearnJson").toString());

        // Restaurar metadata de banco/programa (NO reaplicar patch: el APVTS restaurado ya tiene el sonido)
        int restoredBank = -1, restoredProg = -1;
        if (newState.hasProperty ("pc_bank"))
        {
            restoredBank = newState.getProperty ("pc_bank");
            restoredProg = newState.getProperty ("pc_program") ? static_cast<int> (newState.getProperty ("pc_program")) : 0;
            patchController.getMidiMap().setCurrentBank (restoredBank);
            // NO scheduleApply: el APVTS restaurado ya contiene el estado sonoro completo
        }

        apvts.replaceState (newState);

        // Sanitización defensiva anti-NaN/Inf (estándar ABDNeural): garantiza que un
        // proyecto DAW corrupto nunca inyecte NaN, Inf o valores fuera de [0, 1] al DSP.
        for (auto* param : getParameters())
        {
            if (auto* rangedParam = dynamic_cast<juce::RangedAudioParameter*> (param))
            {
                const float normVal = rangedParam->getValue();
                if (! std::isfinite (normVal) || normVal < 0.0f || normVal > 1.0f)
                    rangedParam->setValueNotifyingHost (rangedParam->getDefaultValue());
            }
        }

        updateHostDisplay (juce::AudioProcessor::ChangeDetails().withProgramChanged (true));

        // Notificar al editor (WebUI) con banco/programa restaurados para sincronizar UI
        if (onStateRestored != nullptr)
            onStateRestored (restoredBank, restoredProg);
    }
}
