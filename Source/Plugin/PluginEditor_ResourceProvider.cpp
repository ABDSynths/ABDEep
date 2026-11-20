#include <JuceHeader.h>
#include <WebView2Bridge/WebView2ResourceProvider.h>

const char* findEmbeddedBinaryResource (const char* fileNameUtf8, int& outSize) noexcept
{
    outSize = 0;

   #if JUCE_TARGET_HAS_BINARY_DATA
    if (fileNameUtf8 == nullptr || *fileNameUtf8 == '\0')
        return nullptr;

    const juce::String requestedName = juce::String::fromUTF8 (fileNameUtf8).replace ("\\", "/");
    const juce::String requestedBasename = requestedName.containsChar ('/')
                                               ? requestedName.fromLastOccurrenceOf ("/", false, false)
                                               : requestedName;

    for (int i = 0; i < BinaryData::namedResourceListSize; ++i)
    {
        const juce::String orig = juce::String::fromUTF8 (BinaryData::originalFilenames[i]).replace ("\\", "/");
        const juce::String origBasename = orig.containsChar ('/')
                                              ? orig.fromLastOccurrenceOf ("/", false, false)
                                              : orig;

        if (orig.equalsIgnoreCase (requestedName) || origBasename.equalsIgnoreCase (requestedBasename))
            return BinaryData::getNamedResource (BinaryData::namedResourceList[i], outSize);
    }
   #else
    juce::ignoreUnused (fileNameUtf8);
   #endif

    return nullptr;
}

std::optional<juce::WebBrowserComponent::Resource> pluginResourceProvider (const juce::String& url)
{
    const juce::String decodedPath = abd::webview2::normalizeResourcePath (url);

   #if JUCE_DEBUG
    // Development mode: derive paths from source tree (__FILE__ ensures portability)
    // Only active in Debug so Release always exercises BinaryData identically to end-user machines.
    juce::File thisFile (__FILE__);
    juce::File projectDir = thisFile.getParentDirectory()          // Source/Plugin/
                                      .getParentDirectory()       // Source/
                                      .getParentDirectory();       // ABDEep/
    juce::File webUiDir = projectDir.getChildFile ("WebUI");

    // 0. Bundle de Vite (WebUI/dist): es el sitio que sirve el host cuando existe.
    //    Trae los bare imports @abdsynths/* YA resueltos (keybed compartido,
    //    fitStage); el arbol crudo no los puede resolver porque el WebView2 no
    //    tiene node_modules. Se regenera con `node scripts/build_webui.js`.
    //    dist y el arbol crudo comparten estructura de rutas, asi que lo que no
    //    este en el bundle (assets sueltos, wasm) cae en los pasos siguientes.
    juce::File distDir = webUiDir.getChildFile ("dist");
    if (distDir.isDirectory())
    {
        juce::File distFile = distDir.getChildFile (decodedPath.replace ("/", "\\"));
        if (distFile.existsAsFile())
        {
            juce::MemoryBlock mb;
            distFile.loadFileAsData (mb);
            std::vector<std::byte> data (mb.getSize());
            std::memcpy (data.data(), mb.getData(), mb.getSize());
            return juce::WebBrowserComponent::Resource { std::move (data), abd::webview2::getMimeTypeForFilename (distFile.getFileName()).toStdString() };
        }
    }

    // 1. Try loading from disk (Development Mode: arbol crudo, sin bundle)
    juce::File file = webUiDir.getChildFile (decodedPath.replace ("/", "\\"));
    bool fileExists = file.existsAsFile();

    if (!fileExists)
    {
        juce::File fallbackFile = projectDir.getChildFile (decodedPath.replace ("/", "\\"));
        if (fallbackFile.existsAsFile())
        {
            file = fallbackFile;
            fileExists = true;
        }
    }

    if (fileExists)
    {
        juce::MemoryBlock mb;
        file.loadFileAsData (mb);
        std::vector<std::byte> data (mb.getSize());
        std::memcpy (data.data(), mb.getData(), mb.getSize());
        return juce::WebBrowserComponent::Resource { std::move (data), abd::webview2::getMimeTypeForFilename (file.getFileName()).toStdString() };
    }
   #endif

    // 2. Embedded BinaryData (Release / Distribution Mode, resolving via originalFilenames)
   #if JUCE_TARGET_HAS_BINARY_DATA
    const abd::webview2::BinaryAssetsCatalog catalog {
        BinaryData::namedResourceListSize,
        BinaryData::namedResourceList,
        BinaryData::originalFilenames,
        &BinaryData::getNamedResource
    };

    if (auto embedded = abd::webview2::resolveEmbeddedAsset (decodedPath, catalog))
        return embedded;
   #endif

    // Log missing file for debug
    DBG ("[ResourceProvider] ERROR: File not found on disk or BinaryData for path: " + decodedPath);

    return std::nullopt;
}
