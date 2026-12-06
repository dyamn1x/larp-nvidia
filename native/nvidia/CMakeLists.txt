cmake_minimum_required(VERSION 3.24)
project(larp_nvidia_backend LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(NOT WIN32)
    message(WARNING "larp_nvidia_backend targets Windows 10/11 x64 (DX12 + NVAPI + Streamline).")
endif()

# Paths to vendor SDKs (pass via -DNVAPI_DIR=... -DSTREAMLINE_DIR=...)
set(NVAPI_DIR "${CMAKE_CURRENT_SOURCE_DIR}/third_party/nvapi" CACHE PATH "Path to NVIDIA NVAPI SDK")
set(STREAMLINE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/third_party/streamline" CACHE PATH "Path to NVIDIA Streamline SDK")

add_library(larp_nvidia_backend STATIC
    src/LarpNvidiaAdapter.cpp
    src/LarpStreamline.cpp
    src/LarpDx12Memory.cpp
)

target_include_directories(larp_nvidia_backend
    PUBLIC
        ${CMAKE_CURRENT_SOURCE_DIR}/include
        ${NVAPI_DIR}
        ${STREAMLINE_DIR}/include
)

target_compile_definitions(larp_nvidia_backend
    PUBLIC
        WIN32_LEAN_AND_MEAN
        NOMINMAX
        UNICODE
        _UNICODE
        LARP_NVIDIA_ONLY=1
)

target_link_libraries(larp_nvidia_backend
    PUBLIC
        d3d12.lib
        dxgi.lib
        dxguid.lib
        shlwapi.lib
        ${NVAPI_DIR}/amd64/nvapi64.lib
        ${STREAMLINE_DIR}/lib/x64/sl.interposer.lib
)
