#pragma once

#include <cstdint>
#include <string>
#include <vector>
#include <dxgi1_6.h>
#include <d3d12.h>
#include <wrl/client.h>

namespace larp::nv {

enum class GpuArchitecture : uint32_t {
    Unknown = 0,
    Turing,    // RTX 20xx (SM 6.6 / DXR 1.0-1.1, no native DLSS-G)
    Ampere,    // RTX 30xx (SM 6.6 / DXR 1.1)
    Ada,       // RTX 40xx (Optical Flow / DLSS 3 Frame Gen)
    Blackwell, // RTX 50xx (DLSS 4 Multi-Frame Gen)
};

enum class VramTier : uint32_t {
    Tier8GB = 0,
    Tier12GB = 1,
    Tier16GBPlus = 2,
};

struct NvidiaAdapterInfo {
    Microsoft::WRL::ComPtr<IDXGIAdapter4> adapter;
    LUID luid{};
    std::wstring description;
    uint32_t vendorId = 0;
    uint32_t deviceId = 0;
    uint64_t dedicatedVramBytes = 0;
    uint64_t sharedSysMemBytes = 0;
    GpuArchitecture arch = GpuArchitecture::Unknown;
    VramTier vramTier = VramTier::Tier8GB;
    bool rebarUploadSupported = false;
    bool dxrTier11Supported = false;
    bool sm66Supported = false;
    uint32_t recommendedStreamBudgetMb = 2500;
    uint32_t recommendedShaderHeapMb = 1024;
};

struct DriverMemoryStatus {
    uint64_t budgetBytes = 0;
    uint64_t currentUsageBytes = 0;
    uint64_t availableForReservationBytes = 0;
};

/// Selects the highest-performance NVIDIA (0x10DE) DXGI 1.6 adapter, skipping
/// integrated GPUs (Intel 0x8086 / AMD iGPU 0x1002) that trigger WaterTarget aborts.
bool SelectNvidiaAdapter(NvidiaAdapterInfo& outInfo, std::string& outError);

/// Initializes NVAPI, queries GPU architecture, and verifies/updates the
/// NVIDIA driver shader heap setting (0x001ABC0F) for the given executables.
bool InitializeNvApiAndEnsureShaderHeap(
    const NvidiaAdapterInfo& info,
    uint32_t targetHeapMb,
    const std::vector<std::wstring>& exeNames,
    bool applyIfMissing,
    std::string& outMessage);

/// Queries live DXGI video memory budget/usage for dynamic texture streaming throttling.
bool QueryAdapterMemoryStatus(IDXGIAdapter4* adapter, DriverMemoryStatus& outStatus);

/// Converts GpuArchitecture enum to a human-readable architecture name.
const wchar_t* ArchitectureName(GpuArchitecture arch);

} // namespace larp::nv
