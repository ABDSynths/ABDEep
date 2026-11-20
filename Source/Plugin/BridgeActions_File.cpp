#include "BridgeActions.h"
#include "PluginProcessor.h"

const char* findEmbeddedBinaryResource (const char* fileNameUtf8, int& outSize) noexcept;

namespace BridgeActions {

void readFactoryBankFile (ABDEepAudioProcessor& audioProcessor,
                         const juce::Array<juce::var>& args,
                         juce::WebBrowserComponent::NativeFunctionCompletion completion)
{
    juce::ignoreUnused (audioProcessor);
    if (args.size() >= 1)
    {
        const juce::String bankLetter = args[0].toString().toUpperCase();
        const juce::String bankFileName = "Synth Bank " + bankLetter + ".syx";

       #if JUCE_DEBUG
        // 1. Try development path (relative to source tree via __FILE__)
        // Navigate from Source/Plugin/BridgeActions_File.cpp up to project root
        juce::File currentFile (__FILE__);
        // currentFile = .../Source/Plugin/BridgeActions_File.cpp
        // getParentDirectory() = .../Source/Plugin/
        // getParentDirectory() = .../Source/
        // getParentDirectory() = .../ABDEep/ (project root)
        juce::File resourcesDir = currentFile.getParentDirectory()
                                      .getParentDirectory()
                                      .getParentDirectory()
                                      .getChildFile ("resources").getChildFile ("banks");
        juce::File factoryDir = resourcesDir.getChildFile ("Factory Banks V1.1.2");
        juce::File syxFile = factoryDir.getChildFile (bankFileName);

        if (syxFile.existsAsFile())
        {
            juce::MemoryBlock mb;
            syxFile.loadFileAsData (mb);
            juce::String hexStr = juce::String::toHexString (mb.getData(), (int) mb.getSize());
            completion (juce::var (hexStr));
            return;
        }
       #endif

        // 2. Try installation path (relative to executable)
        {
            juce::File installDir = juce::File::getSpecialLocation (juce::File::currentExecutableFile)
                                        .getParentDirectory()
                                        .getChildFile ("resources").getChildFile ("banks");
            for (const auto& installSyx : { installDir.getChildFile ("Factory Banks V1.1.2").getChildFile (bankFileName),
                                            installDir.getChildFile (bankFileName) })
            {
                if (installSyx.existsAsFile())
                {
                    juce::MemoryBlock mb;
                    installSyx.loadFileAsData (mb);
                    juce::String hexStr = juce::String::toHexString (mb.getData(), (int) mb.getSize());
                    completion (juce::var (hexStr));
                    return;
                }
            }
        }

        // 3. Try user data path
        {
            juce::File userDataDir = juce::File::getSpecialLocation (juce::File::userApplicationDataDirectory)
                                        .getChildFile ("ABDEep").getChildFile ("banks");
            juce::File userSyx = userDataDir.getChildFile (bankFileName);
            if (userSyx.existsAsFile())
            {
                juce::MemoryBlock mb;
                userSyx.loadFileAsData (mb);
                juce::String hexStr = juce::String::toHexString (mb.getData(), (int) mb.getSize());
                completion (juce::var (hexStr));
                return;
            }
        }

        // 4. Fallback to embedded BinaryData (standalone/VST3 distribution without external bank files)
        {
            int binSize = 0;
            if (const char* binData = findEmbeddedBinaryResource (bankFileName.toRawUTF8(), binSize);
                binData != nullptr && binSize > 0)
            {
                juce::String hexStr = juce::String::toHexString (binData, binSize);
                completion (juce::var (hexStr));
                return;
            }
        }

        DBG ("[readFactoryBankFile] Bank " + bankLetter + " not found in source, executable, user data, or BinaryData.");
    }
    completion ({});
}

} // namespace BridgeActions
