#include <PluginWrapper/IPluginEngine.h>
#include <clap/clap.h>
#include <cmath>
#include <cstdio>
#include <vector>
#ifdef _WIN32
#define MINIAUDIO_IMPLEMENTATION
#include <miniaudio.h>
#include <windows.h>
#endif

extern "C"
{
    extern const clap_plugin_entry_t clap_entry;
}

int main()
{
#ifdef _WIN32
    HRESULT hr = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
    std::printf("CoInitializeEx hr=0x%08lx\n", static_cast<unsigned long>(hr));

    ma_device_config cfg = ma_device_config_init(ma_device_type_playback);
    cfg.playback.format = ma_format_f32;
    cfg.playback.channels = 2;
    cfg.sampleRate = 44100;
    cfg.periodSizeInFrames = 512;
    ma_device dev {};
    ma_result mr = ma_device_init(nullptr, &cfg, &dev);
    std::printf("ma_device_init=%d (backend=%d)\n", (int) mr, (int) (dev.pContext ? dev.pContext->backend : -1));
    if (mr == MA_SUCCESS)
        ma_device_uninit(&dev);
#endif

    clap_entry.init("");
    const auto *factory = static_cast<const clap_plugin_factory_t *>(clap_entry.get_factory(CLAP_PLUGIN_FACTORY_ID));
    const auto *desc = factory->get_plugin_descriptor(factory, 0);
    clap_host_t host {};
    host.clap_version = CLAP_VERSION;
    const auto *plugin = factory->create_plugin(factory, &host, desc->id);
    plugin->init(plugin);
    plugin->activate(plugin, 44100.0, 1, 512);
    plugin->start_processing(plugin);

    std::vector<float> L(512, 0.0f), R(512, 0.0f);
    float *ch[2] = {L.data(), R.data()};
    clap_audio_buffer_t outBuf {};
    outBuf.data32 = ch;
    outBuf.channel_count = 2;

    clap_event_note_t nev {};
    nev.header.size = sizeof(nev);
    nev.header.time = 0;
    nev.header.space_id = CLAP_CORE_EVENT_SPACE_ID;
    nev.header.type = CLAP_EVENT_NOTE_ON;
    nev.key = 60;
    nev.velocity = 0.9;

    clap_input_events_t inEv {};
    inEv.ctx = &nev;
    inEv.size = [](const clap_input_events_t *) -> uint32_t { return 1; };
    inEv.get = [](const clap_input_events_t *l, uint32_t) -> const clap_event_header_t *
    { return static_cast<const clap_event_header_t *>(l->ctx); };
    clap_input_events_t emptyEv {};
    emptyEv.size = [](const clap_input_events_t *) -> uint32_t { return 0; };
    clap_output_events_t outEv {};
    outEv.try_push = [](const clap_output_events_t *, const clap_event_header_t *) -> bool { return true; };

    double sumSq = 0.0;
    for (int b = 0; b < 8; ++b)
    {
        clap_process_t proc {};
        proc.frames_count = 512;
        proc.audio_outputs = &outBuf;
        proc.audio_outputs_count = 1;
        proc.in_events = (b == 0) ? &inEv : &emptyEv;
        proc.out_events = &outEv;
        plugin->process(plugin, &proc);
        for (int i = 0; i < 512; ++i)
            sumSq += L[i] * L[i] + R[i] * R[i];
    }
    std::printf("RMS=%.6f\n", std::sqrt(sumSq / (8.0 * 512.0 * 2.0)));

    plugin->stop_processing(plugin);
    plugin->deactivate(plugin);
    plugin->destroy(plugin);
    clap_entry.deinit();
    return 0;
}
