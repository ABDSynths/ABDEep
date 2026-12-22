cmake_minimum_required(VERSION 3.22)

if(APPLE AND NOT DEFINED CMAKE_OSX_ARCHITECTURES)
    set(CMAKE_OSX_ARCHITECTURES "x86_64;arm64" CACHE STRING "Build Universal Binary for macOS" FORCE)
endif()

project(ABDEep VERSION 1.0.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(MSVC)
    set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
endif()

# 1. ABDShared (100% JUCE-free modules + PluginWrapper)
set(ABDSHARED_BUILD_AUTOUPDATER OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_HARDWAREDRIVERS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_BANKMANAGER OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_AUDIOCOMPARATOR OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_PLUGINWRAPPER ON CACHE BOOL "" FORCE)

add_subdirectory("${CMAKE_CURRENT_LIST_DIR}/../../ABDShared/Code" "${CMAKE_BINARY_DIR}/ABDShared_build")

# 2. ABDEep Pure C++20 DSP Engine + PluginAdapter
set(ABDEEP_ROOT "${CMAKE_CURRENT_LIST_DIR}/..")
set(SRC_ROOT "${ABDEEP_ROOT}/Source")
include("${ABDEEP_ROOT}/DspSources.cmake")

add_library(abdeep_engine STATIC
    ${ABDEEP_PURE_CORE_SOURCES}
    ${ABDEEP_PURE_ENHANCED_SOURCES}
    ${ABDEEP_PURE_FX_FULL_SOURCES}
    "${SRC_ROOT}/Plugin/ABDEepPluginAdapter.cpp"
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
)

target_link_libraries(abdeep_engine PUBLIC
    ABDShared::SynthCore
    ABDShared::DspCore
    ABDShared::DspEffects
    ABDShared::ScopeCoreHeaders
    ABDShared::PluginWrapper
)

# 3. Emit CLAP, VST3, VST2, AUv2 (macOS), and Standalone via shared macro
abd_add_synth_plugin(
    TARGET ABDEep
    OUTPUT_NAME "ABDEep"
    ENGINE_LIB abdeep_engine
    WEBUI_DIST_DIR "${ABDEEP_ROOT}/WebUI/dist"
    BUNDLE_IDENTIFIER "com.abdsynths.abdeep"
    BUNDLE_VERSION "1.0.0"
    VST3_TUID "41424453444545500000000000000004"
    AU_MANUFACTURER_NAME "ABD Synths"
    AU_MANUFACTURER_CODE "ABDS"
    AU_SUBTYPE_CODE "DEEP"
)

set(ABDEEP_ROM_BANK_SIDECAR "${ABDEEP_ROOT}/Roland_D50.abdbank")
if(NOT EXISTS "${ABDEEP_ROM_BANK_SIDECAR}")
    set(ABDEEP_ROM_BANK_SIDECAR "${ABDEEP_ROOT}/Tests/fixtures/Roland_D50.abdbank")
endif()
if(EXISTS "${ABDEEP_ROM_BANK_SIDECAR}")
    foreach(_tgt IN ITEMS ABDEep_Standalone ABDEep_VST3 ABDEep_CLAP)
        if(TARGET ${_tgt})
            add_custom_command(TARGET ${_tgt} POST_BUILD
                COMMAND ${CMAKE_COMMAND} -E make_directory "$<TARGET_FILE_DIR:${_tgt}>/FactoryBanks/ABDEep"
                COMMAND ${CMAKE_COMMAND} -E copy_if_different "${ABDEEP_ROM_BANK_SIDECAR}" "$<TARGET_FILE_DIR:${_tgt}>/FactoryBanks/ABDEep/Roland_D50.abdbank"
                COMMENT "Staging Roland_D50.abdbank sidecar seed next to ${_tgt}"
            )
        endif()
    endforeach()
endif()

if(WIN32 AND TARGET ABDEep_Standalone AND EXISTS "${ABDEEP_ROOT}/resources/icons/abyssmind.rc")
    target_sources(ABDEep_Standalone PRIVATE "${ABDEEP_ROOT}/resources/icons/abyssmind.rc")
endif()

add_executable(ABDEep_DrySmokeTest "${CMAKE_CURRENT_LIST_DIR}/DrySmokeTest.cpp")
target_link_libraries(ABDEep_DrySmokeTest PRIVATE abdeep_engine ABDEep_EmbeddedWebUI ABDShared::PluginWrapper ABDShared_Miniaudio)
