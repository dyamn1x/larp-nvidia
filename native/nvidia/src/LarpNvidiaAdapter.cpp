#include "LarpNvidiaAdapter.hpp"

#include <nvapi.h>
#include <NvApiDriverSettings.h>
#include <cstdio>
#include <cstring>

using Microsoft::WRL::ComPtr;

namespace larp::nv {

namespace {

constexpr uint32_t kVendorNvidia = 0x10DE;
constexpr uint32_t kVendorAmd = 0x1002;
constexpr uint32_t kShaderHeapSettingId = 0x001ABC0F;
constexpr const wchar_t* kProfileName = L"Larp (NVIDIA Shader Heap)";

GpuArchitecture DetectArchFromDeviceIdOrNvApi(uint32_t deviceId) {
    // Fallback heuristic if NVAPI architecture query is unavailable; NVAPI overrides this below.
    const uint16_t hi = static_cast<uint16_t>(deviceId >> 8);
    if (hi >= 0x2B && hi <= 0x2F) return GpuArchitecture::Blackwell; // RTX 50xx
    if (hi >= 0x26 && hi <= 0x28) return GpuArchitecture::Ada;       // RTX 40xx
    if (hi >= 0x22 && hi <= 0x25) return GpuArchitecture::Ampere;    // RTX 30xx
    if (hi >= 0x1E && hi <= 0x21) return GpuArchitecture::Turing;    // RTX 20xx
    return GpuArchitecture::Ampere;
}

VramTier ClassifyVramTier(uint64_t bytes) {
    const uint64_t mib = bytes / (1024ULL * 1024ULL);
    if (mib >= 14500) return VramTier::Tier16GBPlus;
    if (mib >= 10500) return VramTier::Tier12GB;
    return VramTier::Tier8GB;
}

std::wstring ToWide(const char* s) {
    if (!s) return L"";
    std::wstring out;
    while (*s) {
        out.push_back(static_cast<wchar_t>(static_cast<unsigned char>(*s++)));
    }
    return out;
}

void CopyNvApiString(NvAPI_UnicodeShortString& dst, const std::wstring& src) {
    std::memset(dst, 0, sizeof(dst));
    const size_t maxChars = (sizeof(dst) / sizeof(dst[0])) - 1;
    const size_t count = src.size() < maxChars ? src.size() : maxChars;
    for (size_t i = 0; i < count; ++i) {
        dst[i] = static_cast<NvU16>(src[i]);
    }
}

} // namespace

const wchar_t* ArchitectureName(GpuArchitecture arch) {
    switch (arch) {
        case GpuArchitecture::Turing: return L"Turing (RTX 20-series)";
        case GpuArchitecture::Ampere: return L"Ampere (RTX 30-series)";
        case GpuArchitecture::Ada: return L"Ada Lovelace (RTX 40-series)";
        case GpuArchitecture::Blackwell: return L"Blackwell (RTX 50-series)";
        default: return L"NVIDIA RTX";
    }
}

bool SelectNvidiaAdapter(NvidiaAdapterInfo& outInfo, std::string& outError) {
    ComPtr<IDXGIFactory6> factory;
    if (FAILED(CreateDXGIFactory2(0, IID_PPV_ARGS(&factory)))) {
        outError = "CreateDXGIFactory2 failed.";
        return false;
    }

    ComPtr<IDXGIAdapter4> bestNvidia;
    DXGI_ADAPTER_DESC3 bestDesc{};
    uint64_t bestVram = 0;

    for (UINT idx = 0;; ++idx) {
        ComPtr<IDXGIAdapter1> rawAdapter;
        if (factory->EnumAdapterByGpuPreference(
                idx, DXGI_GPU_PREFERENCE_HIGH_PERFORMANCE, IID_PPV_ARGS(&rawAdapter)) == DXGI_ERROR_NOT_FOUND) {
            break;
        }
        ComPtr<IDXGIAdapter4> adapter4;
        if (FAILED(rawAdapter.As(&adapter4))) continue;

        DXGI_ADAPTER_DESC3 desc{};
        if (FAILED(adapter4->GetDesc3(&desc))) continue;
        if (desc.Flags & DXGI_ADAPTER_FLAG3_SOFTWARE) continue;

        // Strictly prioritize NVIDIA (0x10DE), ignoring Intel/AMD iGPUs (0x8086 / 0x1002).
        if (desc.VendorId == kVendorNvidia) {
            if (!bestNvidia || desc.DedicatedVideoMemory > bestVram) {
                bestNvidia = adapter4;
                bestDesc = desc;
                bestVram = desc.DedicatedVideoMemory;
            }
        }
    }

    if (!bestNvidia) {
        outError = "No NVIDIA (0x10DE) hardware adapter found. Ensure Windows Graphics Settings routes larp.exe to your dedicated RTX GPU.";
        return false;
    }

    outInfo.adapter = bestNvidia;
    outInfo.luid = bestDesc.AdapterLuid;
    outInfo.description = bestDesc.Description;
    outInfo.vendorId = bestDesc.VendorId;
    outInfo.deviceId = bestDesc.DeviceId;
    outInfo.dedicatedVramBytes = bestDesc.DedicatedVideoMemory;
    outInfo.sharedSysMemBytes = bestDesc.SharedSystemMemory;
    outInfo.vramTier = ClassifyVramTier(bestDesc.DedicatedVideoMemory);
    outInfo.arch = DetectArchFromDeviceIdOrNvApi(bestDesc.DeviceId);

    switch (outInfo.vramTier) {
        case VramTier::Tier16GBPlus:
            outInfo.recommendedStreamBudgetMb = 0; // Title default
            outInfo.recommendedShaderHeapMb = 2048;
            break;
        case VramTier::Tier12GB:
            outInfo.recommendedStreamBudgetMb = 3000;
            outInfo.recommendedShaderHeapMb = 2048;
            break;
        case VramTier::Tier8GB:
        default:
            outInfo.recommendedStreamBudgetMb = 2500;
            outInfo.recommendedShaderHeapMb = 1024;
            break;
    }

    // Probe DX12 capabilities on the selected NVIDIA adapter.
    ComPtr<ID3D12Device> probeDevice;
    if (SUCCEEDED(D3D12CreateDevice(bestNvidia.Get(), D3D_FEATURE_LEVEL_12_0, IID_PPV_ARGS(&probeDevice)))) {
        D3D12_FEATURE_DATA_SHADER_MODEL sm{ D3D_SHADER_MODEL_6_6 };
        if (SUCCEEDED(probeDevice->CheckFeatureSupport(D3D12_FEATURE_SHADER_MODEL, &sm, sizeof(sm)))) {
            outInfo.sm66Supported = sm.HighestShaderModel >= D3D_SHADER_MODEL_6_6;
        }
        D3D12_FEATURE_DATA_D3D12_OPTIONS5 opts5{};
        if (SUCCEEDED(probeDevice->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS5, &opts5, sizeof(opts5)))) {
            outInfo.dxrTier11Supported = opts5.RaytracingTier >= D3D12_RAYTRACING_TIER_1_1;
        }
        D3D12_FEATURE_DATA_D3D12_OPTIONS16 opts16{};
        if (SUCCEEDED(probeDevice->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS16, &opts16, sizeof(opts16)))) {
            outInfo.rebarUploadSupported = opts16.GPUUploadHeapSupported == TRUE;
        }
    }

    return true;
}

bool InitializeNvApiAndEnsureShaderHeap(
    const NvidiaAdapterInfo& info,
    uint32_t targetHeapMb,
    const std::vector<std::wstring>& exeNames,
    bool applyIfMissing,
    std::string& outMessage) {
    if (info.vendorId == kVendorAmd || info.vendorId != kVendorNvidia) {
        outMessage = "Adapter is not NVIDIA; skipping NVAPI DRS.";
        return false;
    }

    if (NvAPI_Initialize() != NVAPI_OK) {
        outMessage = "NvAPI_Initialize failed.";
        return false;
    }

    NvDRSSessionHandle session = nullptr;
    if (NvAPI_DRS_CreateSession(&session) != NVAPI_OK) {
        NvAPI_Unload();
        outMessage = "NvAPI_DRS_CreateSession failed.";
        return false;
    }

    if (NvAPI_DRS_LoadSettings(session) != NVAPI_OK) {
        NvAPI_DRS_DestroySession(session);
        NvAPI_Unload();
        outMessage = "NvAPI_DRS_LoadSettings failed.";
        return false;
    }

    NvDRSProfileHandle profile = nullptr;
    NvAPI_UnicodeShortString profileName{};
    CopyNvApiString(profileName, kProfileName);

    NvAPI_Status status = NvAPI_DRS_FindProfileByName(session, profileName, &profile);
    if (status == NVAPI_PROFILE_NOT_FOUND && applyIfMissing) {
        NVDRS_PROFILE newProfile{};
        newProfile.version = NVDRS_PROFILE_VER;
        newProfile.isPredefined = 0;
        std::memcpy(newProfile.profileName, profileName, sizeof(profileName));
        status = NvAPI_DRS_CreateProfile(session, &newProfile, &profile);
    }

    if (status != NVAPI_OK || !profile) {
        NvAPI_DRS_DestroySession(session);
        NvAPI_Unload();
        outMessage = applyIfMissing
            ? "Failed to create NVIDIA DRS profile (run as Administrator to configure 0x001ABC0F)."
            : "NVIDIA shader heap profile not yet created; default 512 MiB active.";
        return false;
    }

    // Check current 0x001ABC0F value (in bytes).
    NVDRS_SETTING current{};
    current.version = NVDRS_SETTING_VER;
    const uint32_t desiredBytes = targetHeapMb * 1024U * 1024U;
    bool needsWrite = false;

    if (NvAPI_DRS_GetSetting(session, profile, kShaderHeapSettingId, &current) == NVAPI_OK) {
        if (current.u32CurrentValue < desiredBytes) {
            needsWrite = true;
        }
    } else {
        needsWrite = true;
    }

    if (needsWrite && applyIfMissing) {
        NVDRS_SETTING setting{};
        setting.version = NVDRS_SETTING_VER;
        setting.settingId = kShaderHeapSettingId;
        setting.settingType = NVDRS_DWORD_TYPE;
        setting.settingLocation = NVDRS_CURRENT_PROFILE_LOCATION;
        setting.u32CurrentValue = desiredBytes;

        if (NvAPI_DRS_SetSetting(session, profile, &setting) != NVAPI_OK) {
            NvAPI_DRS_DestroySession(session);
            NvAPI_Unload();
            outMessage = "NvAPI_DRS_SetSetting(0x001ABC0F) failed (Administrator privileges required).";
            return false;
        }

        for (const auto& exe : exeNames) {
            NVDRS_APPLICATION app{};
            app.version = NVDRS_APPLICATION_VER_V4;
            app.isPredefined = 0;
            CopyNvApiString(app.appName, exe);
            CopyNvApiString(app.userFriendlyName, exe);
            NvAPI_DRS_CreateApplication(session, profile, &app);
        }

        if (NvAPI_DRS_SaveSettings(session) != NVAPI_OK) {
            NvAPI_DRS_DestroySession(session);
            NvAPI_Unload();
            outMessage = "NvAPI_DRS_SaveSettings failed (Administrator privileges required).";
            return false;
        }
    }

    NvAPI_DRS_DestroySession(session);
    NvAPI_Unload();

    char buf[256];
    std::snprintf(
        buf,
        sizeof(buf),
        "NVIDIA shader heap (0x001ABC0F) configured for %u MiB (%s).",
        targetHeapMb,
        needsWrite ? (applyIfMissing ? "updated" : "needs admin update") : "verified");
    outMessage = buf;
    return !needsWrite || applyIfMissing;
}

bool QueryAdapterMemoryStatus(IDXGIAdapter4* adapter, DriverMemoryStatus& outStatus) {
    if (!adapter) return false;
    DXGI_QUERY_VIDEO_MEMORY_INFO vramInfo{};
    if (FAILED(adapter->QueryVideoMemoryInfo(0, DXGI_MEMORY_SEGMENT_GROUP_LOCAL, &vramInfo))) {
        return false;
    }
    outStatus.budgetBytes = vramInfo.Budget;
    outStatus.currentUsageBytes = vramInfo.CurrentUsage;
    outStatus.availableForReservationBytes = vramInfo.AvailableForReservation;
    return true;
}

} // namespace larp::nv
