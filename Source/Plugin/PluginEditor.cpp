#include "PluginProcessor.h"
#include "PluginEditor.h"
#include <fstream>

// Forward declarations from extracted modules
std::optional<juce::WebBrowserComponent::Resource> pluginResourceProvider (const juce::String& url);
juce::WebBrowserComponent::Options addPluginNativeFunctions (juce::WebBrowserComponent::Options opts,
                                                              ABDEepAudioProcessor& audioProcessor);

// Dev server de Vite en Debug (HMR sobre el arbol crudo); vacio en Release,
// desactivado o si el servidor no responde.
juce::String getWebUiDevServerUrl();

ABDEepAudioProcessorEditor::ABDEepAudioProcessorEditor (ABDEepAudioProcessor& p)
    : AudioProcessorEditor (&p), audioProcessor (p)
{

    const auto userDataFolder = juce::File::getSpecialLocation (juce::File::userApplicationDataDirectory)
                                    .getChildFile ("ABDSynths")
                                    .getChildFile ("ABD Eep")
                                    .getChildFile ("WebView2");
    userDataFolder.createDirectory();

    // Build WebBrowserComponent options chain
    auto options = juce::WebBrowserComponent::Options{}
        .withBackend (juce::WebBrowserComponent::Options::Backend::webview2)
        .withNativeIntegrationEnabled (true)
        .withWinWebView2Options (juce::WebBrowserComponent::Options::WinWebView2()
            .withUserDataFolder (userDataFolder)
            .withBackgroundColour (juce::Colour (0xff0f1013))
            .withStatusBarDisabled())
        .withResourceProvider (pluginResourceProvider);

    // Register all native bridge functions
    options = addPluginNativeFunctions (std::move (options), audioProcessor);

    // Pagina inicial: con el dev server de Vite arriba (Debug) se carga de ahi,
    // asi que los cambios del arbol aparecen con HMR sin ejecutar el bundle.
    // Sin servidor se sirve el WebUI por el resource provider: WebUI/dist si esta
    // empaquetado y, si no, el arbol crudo (modo Debug clasico).
    const auto devServerUrl = getWebUiDevServerUrl();
    const auto initialUrl = devServerUrl.isNotEmpty() ? devServerUrl : juce::WebBrowserComponent::getResourceProviderRoot();

    webComponent = std::make_unique<abd::webview2::JuceWebView2Component> (options, "deepmind", initialUrl);
    addAndMakeVisible (*webComponent);

    // Start timer to sync engine note events → WebUI at 30 Hz
    startTimerHz (30);

    // Liberar foco de teclado para que el DAW pueda recibir atajos (Espacio = Play/Stop)
    setWantsKeyboardFocus (false);

    // Helper para ejecutar notificaciones UI en el message thread de forma segura
    juce::Component::SafePointer<ABDEepAudioProcessorEditor> safeEditor (this);
    auto dispatchToUi = [safeEditor] (auto&& fn)
    {
        auto invoke = [safeEditor, fn = std::forward<decltype (fn)> (fn)]() mutable
        {
            if (auto* editor = safeEditor.getComponent(); editor != nullptr && editor->webComponent != nullptr)
                fn (*editor);
        };

        if (auto* mm = juce::MessageManager::getInstanceWithoutCreating(); mm != nullptr && mm->isThisTheMessageThread())
            invoke();
        else
            juce::MessageManager::callAsync (std::move (invoke));
    };

    // Callback para notificar a la WebUI cuando el DAW restaura un proyecto (con banco/programa restaurados)
    audioProcessor.onStateRestored = [safeEditor] (int bankIdx, int progIdx)
    {
        juce::MessageManager::callAsync ([safeEditor, bankIdx, progIdx]()
        {
            auto* editor = safeEditor.getComponent();
            if (editor == nullptr || editor->webComponent == nullptr)
                return;

            if (bankIdx >= 0 && bankIdx < 8 && progIdx >= 0 && progIdx < 128)
            {
                juce::String bankLetter = juce::String::charToString (juce::juce_wchar ('A' + bankIdx));
                juce::String js = "if (typeof window._onStateRestored === 'function') "
                                "  window._onStateRestored(" + bankLetter.quoted() + ", " + juce::String (progIdx) + ");";
                editor->webComponent->getWebBrowser().evaluateJavascript (js);

                auto* obj = new juce::DynamicObject();
                obj->setProperty ("bank", bankLetter);
                obj->setProperty ("program", progIdx);
                editor->webComponent->emitEventIfBrowserIsVisible ("onStateRestored", juce::var (obj));
            }
            else
            {
                // Sin banco/programa guardado: notificar sin args para reset genérico
                editor->webComponent->getWebBrowser().evaluateJavascript (
                    "if (typeof window._onStateRestored === 'function')"
                    "  window._onStateRestored();"
                    "else"
                    "  console.log('[WebUI] State restored — _onStateRestored not registered');"
                );
                editor->webComponent->emitEventIfBrowserIsVisible ("onStateRestored", juce::var (new juce::DynamicObject()));
            }
        });
    };

    // Callback para notificar a la WebUI cuando cambia el patch vía Program Change
    audioProcessor.getPatchController().onProgramChanged = [dispatchToUi] (int bankIdx, int progIdx, const juce::String& patchName)
    {
        dispatchToUi ([bankIdx, progIdx, patchName] (ABDEepAudioProcessorEditor& editor)
        {
            juce::String bankLetter = juce::String::charToString (juce::juce_wchar ('A' + bankIdx));
            juce::String js = "if (typeof window._onProgramChanged === 'function') "
                            "  window._onProgramChanged(" + bankLetter.quoted() + ", " + juce::String (progIdx) + ");";
            editor.webComponent->getWebBrowser().evaluateJavascript (js);

            auto* obj = new juce::DynamicObject();
            obj->setProperty ("bank", bankLetter);
            obj->setProperty ("program", progIdx);
            obj->setProperty ("name", patchName);
            editor.webComponent->emitEventIfBrowserIsVisible ("onProgramChanged", juce::var (obj));
        });
    };

    // Callback para notificar a la WebUI cuando falla la carga de un banco
    audioProcessor.getPatchController().onBankLoadFailed = [dispatchToUi] (int bankIdx, const juce::String& reason)
    {
        dispatchToUi ([bankIdx, reason] (ABDEepAudioProcessorEditor& editor)
        {
            juce::String bankLetter = juce::String::charToString (juce::juce_wchar ('A' + bankIdx));
            // replaceCharacter solo cambia un caracter por otro: aqui se busca escaparla
            // con una barra invertida delante, que son dos caracteres.
            juce::String escapedReason = reason.replace ("'", "\\'");
            juce::String js = "if (typeof window._onBankLoadFailed === 'function') "
                            "  window._onBankLoadFailed(" + bankLetter.quoted() + ", " + escapedReason.quoted() + ");";
            editor.webComponent->getWebBrowser().evaluateJavascript (js);

            auto* obj = new juce::DynamicObject();
            obj->setProperty ("bank", bankLetter);
            obj->setProperty ("reason", reason);
            editor.webComponent->emitEventIfBrowserIsVisible ("onBankLoadFailed", juce::var (obj));
        });
    };

    // Callback asíncrono de ABDShared::AutoUpdater → WebUI (AboutDialog)
    if (auto* updater = audioProcessor.getAutoUpdater())
    {
        updater->setUpdateCallback ([safeEditor] (const ABDShared::AutoUpdater::UpdateInfo& info, bool isManual)
        {
            auto* editor = safeEditor.getComponent();
            if (editor == nullptr || editor->webComponent == nullptr)
                return;

            juce::DynamicObject::Ptr result = new juce::DynamicObject();
            if (auto* u = editor->audioProcessor.getAutoUpdater())
            {
                result->setProperty ("currentVersion", u->getCurrentVersion());
                result->setProperty ("isUpdateAvailable", u->isUpdateAvailable());
                result->setProperty ("latestVersion", info.version.isNotEmpty() ? info.version : u->getCurrentVersion());
                result->setProperty ("downloadUrl", info.downloadUrl);
                result->setProperty ("releaseNotes", info.releaseNotes);
                result->setProperty ("isManualCheck", isManual);
                result->setProperty ("checkFailed", info.checkFailed);
                result->setProperty ("errorMessage", info.errorMessage);
            }
            juce::var payload (result.get());
            editor->webComponent->emitEventIfBrowserIsVisible ("updateCheckResult", payload);
        });
    }

    setResizable (true, true);
    setResizeLimits (900, 576, 2400, 1536);
    getConstrainer()->setFixedAspectRatio (1200.0 / 768.0);
    setSize (1200, 768);
}

ABDEepAudioProcessorEditor::~ABDEepAudioProcessorEditor()
{
    stopTimer();
    if (auto* updater = audioProcessor.getAutoUpdater())
        updater->setUpdateCallback (nullptr);
    // Prevenir dangling callback si setStateInformation se invoca tras destruir el editor
    audioProcessor.onStateRestored = nullptr;
    audioProcessor.getPatchController().onProgramChanged = nullptr;
    audioProcessor.getPatchController().onBankLoadFailed = nullptr;
}

void ABDEepAudioProcessorEditor::paint (juce::Graphics& g)
{
    g.fillAll (juce::Colours::black);
}

void ABDEepAudioProcessorEditor::resized()
{
    if (webComponent != nullptr)
        webComponent->setBounds (getLocalBounds());
}

void ABDEepAudioProcessorEditor::timerCallback()
{
    auto& engine = audioProcessor.getSynthEngine();

    // Read all active notes from voice snapshot (thread-safe)
    juce::String currentNotes = engine.getActiveNotesJSON();

    // Only send to JS when changed to avoid evaluateJavascript spam
    if (currentNotes != lastActiveNotesJSON)
    {
        lastActiveNotesJSON = currentNotes;
        auto js = juce::String ("window._handleEngineActiveNotes(") + currentNotes + ")" + ";";
        webComponent->getWebBrowser().evaluateJavascript (js);
    }

    // Stream real-time voice states for all 12 voices at 30 Hz (only on change)
    juce::String voiceStates = "[";
    for (int i = 0; i < 12; ++i)
    {
        if (i > 0) voiceStates += ",";
        voiceStates += (engine.isVoiceActive (i) ? "true" : "false");
    }
    voiceStates += "]";

    if (voiceStates != lastVoiceStatesJSON)
    {
        lastVoiceStatesJSON = voiceStates;
        webComponent->getWebBrowser().evaluateJavascript (
            "if (typeof window._handleVoiceStates === 'function') window._handleVoiceStates("
            + voiceStates + ");");
    }
}
