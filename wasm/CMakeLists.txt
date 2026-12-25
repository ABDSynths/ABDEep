cmake_minimum_required(VERSION 3.22)
project(ABDEep_WASM VERSION 0.1.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

# ============================================================
# ABDEep WASM Build — Motor DSP C++20 puro (0% JUCE)
# ============================================================
# Uso:
#   emcmake cmake -S wasm -B wasm/build
#   cmake --build wasm/build
# ============================================================

set(SRC_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../Source")

# --- ABDShared (100% JUCE-free: SynthCore, DspCore, DspEffects, ScopeCoreHeaders) ---
set(BUILD_TESTING OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_AUTOUPDATER OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_HARDWAREDRIVERS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_BANKMANAGER OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_AUDIOCOMPARATOR OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_PLUGINWRAPPER OFF CACHE BOOL "" FORCE)

add_subdirectory("${CMAKE_CURRENT_LIST_DIR}/../../ABDShared/Code" "${CMAKE_BINARY_DIR}/ABDShared_build")

# --- Lista compartida single-source (anti-drift) con el build nativo ---
include("${CMAKE_CURRENT_LIST_DIR}/../DspSources.cmake")

add_executable(abdeep_dsp
    ${ABDEEP_PURE_CORE_SOURCES}
    ${ABDEEP_PURE_ENHANCED_SOURCES}
    ${ABDEEP_PURE_FX_FULL_SOURCES}
    "${SRC_ROOT}/Wasm/WasmBridge.cpp"
)

target_include_directories(abdeep_dsp PRIVATE
    "${SRC_ROOT}"
    "${SRC_ROOT}/Core"
    "${SRC_ROOT}/DSP"
    "${SRC_ROOT}/DSP/FX"
    "${SRC_ROOT}/Wasm"
)

target_link_libraries(abdeep_dsp PRIVATE
    ABDShared::SynthCore
    ABDShared::DspCore
    ABDShared::DspEffects
    ABDShared::ScopeCoreHeaders
)

target_compile_definitions(abdeep_dsp PRIVATE
    EEP_MODE_ENHANCED=1
    DEEP_TARGET_MODEL=2
    ABDEEP_FX_PROFILE=2
    ABDEEP_NUM_VOICES=12
    NDEBUG
)

# --- Emscripten linker flags ---
set_target_properties(abdeep_dsp PROPERTIES
    SUFFIX ".js"
    LINK_FLAGS "\
        -s WASM=1 \
        -s MODULARIZE=1 \
        -s EXPORT_ES6=1 \
        -s EXPORT_NAME=ABDEepDSP \
        -s EXPORTED_FUNCTIONS=[\"_wasm_init_engine\",\"_wasm_process_audio\",\"_wasm_set_parameter\",\"_wasm_set_parameter_index\",\"_wasm_get_parameter_index\",\"_wasm_set_model\",\"_wasm_get_model\",\"_wasm_note_on\",\"_wasm_note_off\",\"_wasm_pitch_bend\",\"_wasm_panic\",\"_malloc\",\"_free\"] \
        -s EXPORTED_RUNTIME_METHODS=[\"ccall\",\"cwrap\",\"setValue\",\"getValue\",\"HEAPF32\"] \
        -s ALLOW_MEMORY_GROWTH=1 \
        -s INITIAL_MEMORY=33554432 \
        -s STACK_SIZE=1048576 \
        -s NO_EXIT_RUNTIME=1 \
        -s ENVIRONMENT=web,worker \
        -s SINGLE_FILE=1 \
        -s MALLOC=emmalloc \
        -s ASSERTIONS=0 \
        --strip-all \
        -O3 \
        --no-entry \
    "
)

# --- Output directory: directly into WebUI/wasm/ ---
set_target_properties(abdeep_dsp PROPERTIES
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}/../WebUI/wasm"
)

message(STATUS "ABDEep WASM build configured (Pure C++20, 0% JUCE).")
message(STATUS "  DSP Sources: ${SRC_ROOT}/DSP")
message(STATUS "  Output: WebUI/wasm/abdeep_dsp.{js,wasm}")
