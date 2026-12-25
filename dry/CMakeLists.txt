cmake_minimum_required(VERSION 3.22)
project(ABDEep VERSION 1.0.0 LANGUAGES C CXX)

if(MSVC)
    set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
endif()

if(DEFINED ENV{ABDSHARED_CODE_DIR} AND NOT DEFINED ABDSHARED_CODE_DIR)
    set(ABDSHARED_CODE_DIR "$ENV{ABDSHARED_CODE_DIR}")
endif()
if(NOT DEFINED ABDSHARED_CODE_DIR)
    set(ABDSHARED_CODE_DIR "${CMAKE_CURRENT_LIST_DIR}/../../ABDShared/Code")
endif()
set(ABDSHARED_CODE_DIR "${ABDSHARED_CODE_DIR}" CACHE PATH "Path to ABDShared Code directory")

include("${ABDSHARED_CODE_DIR}/PluginWrapper/PluginWrapper.cmake")
abd_init_dry_project()
add_subdirectory("${ABDSHARED_CODE_DIR}" "${CMAKE_BINARY_DIR}/ABDShared_build")
include("${ABDSHARED_CODE_DIR}/PluginWrapper/SynthFactory.cmake")

set(ABDEEP_ROOT "${CMAKE_CURRENT_LIST_DIR}/..")
set(SRC_ROOT "${ABDEEP_ROOT}/Source")
include("${ABDEEP_ROOT}/DspSources.cmake")

add_library(abdeep_engine STATIC
    ${ABDEEP_PURE_CORE_SOURCES}
    ${ABDEEP_PURE_ENHANCED_SOURCES}
    ${ABDEEP_PURE_FX_FULL_SOURCES}
    "${SRC_ROOT}/Plugin/ABDEepPluginAdapter.cpp"
    "${SRC_ROOT}/Plugin/ABDEepPluginAdapter_State.cpp"
)

target_compile_definitions(abdeep_engine PUBLIC
    ABDEEP_CORE_PURE_CPP=1
    DEEP_TARGET_MODEL=2
    EEP_MODE_ENHANCED=1
    ABDEEP_FX_PROFILE=2
    ABDEEP_NUM_VOICES=12
)

target_include_directories(abdeep_engine PUBLIC
    "${SRC_ROOT}"
    "${SRC_ROOT}/DSP"
    "${SRC_ROOT}/DSP/FX"
    "${SRC_ROOT}/Core"
    "${ABDSHARED_CODE_DIR}"
    "${ABDSHARED_CODE_DIR}/../SDKs/choc"
)

target_link_libraries(abdeep_engine PUBLIC
    ABDShared::SynthCore
    ABDShared::DspCore
    ABDShared::DspEffects
    ABDShared::ScopeCoreHeaders
    ABDShared::PluginWrapper
)

abd_declare_synth_plugin_from_manifest(
    TARGET ABDEep
    ROOT_DIR "${ABDEEP_ROOT}"
    ENGINE_LIB abdeep_engine
    VERSION "1.0.0"
)

enable_testing()
add_executable(ABDEep_DrySmokeTest "${CMAKE_CURRENT_LIST_DIR}/DrySmokeTest.cpp")
target_link_libraries(ABDEep_DrySmokeTest PRIVATE abdeep_engine ABDEep_EmbeddedWebUI ABDShared::PluginWrapper ABDShared_Miniaudio)
add_test(NAME ABDEep_DrySmokeTest COMMAND ABDEep_DrySmokeTest)

abd_add_synth_tier1_gate(
    TARGET ABDEep_Tier1Gate
    PLUGIN_TARGET ABDEep
    ENGINE_LIB abdeep_engine
    GOLDEN_FILE "${ABDEEP_ROOT}/Tests/fixtures/golden_audio.json"
)
