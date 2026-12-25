cmake_minimum_required(VERSION 3.22)

# Plugin nativo (CLAP + VST3 + VST2 + AUv2 + Standalone)
# vía ABDShared::PluginWrapper (0 % JUCE, ADR-010).
# Toda la definición del target vive en dry/CMakeLists.txt,
# que incluye project(), C++20, ABDShared::PluginWrapper y
# abd_add_synth_plugin().
include("${CMAKE_CURRENT_LIST_DIR}/dry/CMakeLists.txt")

add_executable(ABDEep_DrySmoke
    "${CMAKE_CURRENT_LIST_DIR}/Tests/ABDEep_DrySmoke.cpp"
)
target_link_libraries(ABDEep_DrySmoke PRIVATE abdeep_engine ABDEep_EmbeddedWebUI ABDShared::PluginWrapper)
enable_testing()
add_test(NAME ABDEep_DrySmoke COMMAND ABDEep_DrySmoke)
