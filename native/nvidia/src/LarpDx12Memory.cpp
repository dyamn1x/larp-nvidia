#include "LarpDx12Memory.hpp"

#include <algorithm>

using Microsoft::WRL::ComPtr;

namespace larp::nv {

namespace {

uint64_t AlignUp(uint64_t value, uint64_t alignment) {
    return (value + alignment - 1ULL) & ~(alignment - 1ULL);
}

} // namespace

bool LarpDx12MemoryManager::Initialize(ID3D12Device* device, const NvidiaAdapterInfo& adapterInfo) {
    if (!device) return false;
    m_device = device;
    m_adapterInfo = adapterInfo;

    // Reserve 10% headroom for Windows DWM + DLSS/Streamline internal buffers to prevent
    // 0x887A0005 (DXGI_ERROR_DEVICE_REMOVED) / WaterTarget aborts on 8 GB and 12 GB cards.
    DriverMemoryStatus memStatus{};
    if (QueryAdapterMemoryStatus(m_adapterInfo.adapter.Get(), memStatus) && memStatus.budgetBytes > 0) {
        m_softBudgetBytes = (memStatus.budgetBytes * 90ULL) / 100ULL;
    } else {
        m_softBudgetBytes = (m_adapterInfo.dedicatedVramBytes * 88ULL) / 100ULL;
    }
    return true;
}

bool LarpDx12MemoryManager::AllocateNewTexturePool(uint64_t minBytes, D3D12_HEAP_FLAGS flags) {
    const uint64_t poolBytes = std::max<uint64_t>(kTexturePoolChunkBytes, AlignUp(minBytes, 64ULL * 1024ULL));

    // Check live DXGI budget before allocating a new 64 MiB pool.
    DriverMemoryStatus live{};
    if (QueryAdapterMemoryStatus(m_adapterInfo.adapter.Get(), live)) {
        if (live.currentUsageBytes + poolBytes > m_softBudgetBytes) {
            return false;
        }
    }

    D3D12_HEAP_DESC heapDesc{};
    heapDesc.SizeInBytes = poolBytes;
    heapDesc.Properties.Type = D3D12_HEAP_TYPE_DEFAULT;
    heapDesc.Properties.CPUPageProperty = D3D12_CPU_PAGE_PROPERTY_UNKNOWN;
    heapDesc.Properties.MemoryPoolPreference = D3D12_MEMORY_POOL_UNKNOWN;
    heapDesc.Alignment = D3D12_DEFAULT_RESOURCE_PLACEMENT_ALIGNMENT;
    heapDesc.Flags = flags;

    ComPtr<ID3D12Heap> heap;
    if (FAILED(m_device->CreateHeap(&heapDesc, IID_PPV_ARGS(&heap)))) {
        return false;
    }

    m_texturePools.push_back(PoolAllocation{ heap, poolBytes, 0, flags });
    m_totalPoolBytes += poolBytes;
    return true;
}

bool LarpDx12MemoryManager::CreatePooledTexture(
    const D3D12_RESOURCE_DESC& desc,
    D3D12_RESOURCE_STATES initialState,
    const D3D12_CLEAR_VALUE* clearValue,
    ComPtr<ID3D12Resource>& outResource) {
    if (!m_device) return false;

    const D3D12_RESOURCE_ALLOCATION_INFO allocInfo = m_device->GetResourceAllocationInfo(0, 1, &desc);
    const D3D12_HEAP_FLAGS requiredFlags =
        (desc.Flags & (D3D12_RESOURCE_FLAG_ALLOW_RENDER_TARGET | D3D12_RESOURCE_FLAG_ALLOW_DEPTH_STENCIL))
            ? D3D12_HEAP_FLAG_ALLOW_ONLY_RT_DS_TEXTURES
            : D3D12_HEAP_FLAG_ALLOW_ONLY_NON_RT_DS_TEXTURES;

    for (auto& pool : m_texturePools) {
        if (pool.flags != requiredFlags) continue;
        const uint64_t alignedOffset = AlignUp(pool.usedBytes, allocInfo.Alignment);
        if (alignedOffset + allocInfo.SizeInBytes <= pool.sizeBytes) {
            if (SUCCEEDED(m_device->CreatePlacedResource(
                    pool.heap.Get(),
                    alignedOffset,
                    &desc,
                    initialState,
                    clearValue,
                    IID_PPV_ARGS(&outResource)))) {
                pool.usedBytes = alignedOffset + allocInfo.SizeInBytes;
                return true;
            }
        }
    }

    if (!AllocateNewTexturePool(allocInfo.SizeInBytes, requiredFlags)) {
        return false;
    }

    auto& newest = m_texturePools.back();
    if (SUCCEEDED(m_device->CreatePlacedResource(
            newest.heap.Get(),
            0,
            &desc,
            initialState,
            clearValue,
            IID_PPV_ARGS(&outResource)))) {
        newest.usedBytes = allocInfo.SizeInBytes;
        return true;
    }

    return false;
}

bool LarpDx12MemoryManager::CreateUploadBuffer(
    uint64_t byteSize,
    ComPtr<ID3D12Resource>& outBuffer) {
    if (!m_device || byteSize == 0) return false;

    D3D12_HEAP_PROPERTIES heapProps{};
    heapProps.Type = m_adapterInfo.rebarUploadSupported
        ? D3D12_HEAP_TYPE_GPU_UPLOAD
        : D3D12_HEAP_TYPE_UPLOAD;

    D3D12_RESOURCE_DESC bufDesc{};
    bufDesc.Dimension = D3D12_RESOURCE_DIMENSION_BUFFER;
    bufDesc.Width = AlignUp(byteSize, 256ULL);
    bufDesc.Height = 1;
    bufDesc.DepthOrArraySize = 1;
    bufDesc.MipLevels = 1;
    bufDesc.Format = DXGI_FORMAT_UNKNOWN;
    bufDesc.SampleDesc.Count = 1;
    bufDesc.Layout = D3D12_TEXTURE_LAYOUT_ROW_MAJOR;

    return SUCCEEDED(m_device->CreateCommittedResource(
        &heapProps,
        D3D12_HEAP_FLAG_NONE,
        &bufDesc,
        D3D12_RESOURCE_STATE_COMMON,
        nullptr,
        IID_PPV_ARGS(&outBuffer)));
}

bool LarpDx12MemoryManager::CreateBindlessRootSignature(
    uint32_t userDataDwords,
    ComPtr<ID3D12RootSignature>& outRootSig) {
    if (!m_device) return false;

    // Parameter 0: b0 space0 root constants (user data)
    // Parameter 1: t252..t255 space1 descriptor range (SLOT_TABLES, SLOT_SHIFTS, SLOT_MEMORY, SLOT_STRIDES)
    // Parameter 2: t248..t251 space1 top-level RTAS root SRVs (4 slots)
    D3D12_ROOT_PARAMETER1 params[3]{};

    params[0].ParameterType = D3D12_ROOT_PARAMETER_TYPE_32BIT_CONSTANTS;
    params[0].Constants.ShaderRegister = 0;
    params[0].Constants.RegisterSpace = 0;
    params[0].Constants.Num32BitValues = AlignUp(userDataDwords, 4ULL);
    params[0].ShaderVisibility = D3D12_SHADER_VISIBILITY_ALL;

    D3D12_DESCRIPTOR_RANGE1 layerTables{};
    layerTables.RangeType = D3D12_DESCRIPTOR_RANGE_TYPE_SRV;
    layerTables.NumDescriptors = 4;
    layerTables.BaseShaderRegister = 252;
    layerTables.RegisterSpace = 1;
    layerTables.Flags = D3D12_DESCRIPTOR_RANGE_FLAG_DATA_STATIC_WHILE_SET_AT_EXECUTE;
    layerTables.OffsetInDescriptorsFromTableStart = 0;

    params[1].ParameterType = D3D12_ROOT_PARAMETER_TYPE_DESCRIPTOR_TABLE;
    params[1].DescriptorTable.NumDescriptorRanges = 1;
    params[1].DescriptorTable.pDescriptorRanges = &layerTables;
    params[1].ShaderVisibility = D3D12_SHADER_VISIBILITY_ALL;

    params[2].ParameterType = D3D12_ROOT_PARAMETER_TYPE_SRV;
    params[2].Descriptor.ShaderRegister = 248;
    params[2].Descriptor.RegisterSpace = 1;
    params[2].Descriptor.Flags = D3D12_ROOT_DESCRIPTOR_FLAG_DATA_STATIC_WHILE_SET_AT_EXECUTE;
    params[2].ShaderVisibility = D3D12_SHADER_VISIBILITY_ALL;

    D3D12_VERSIONED_ROOT_SIGNATURE_DESC sigDesc{};
    sigDesc.Version = D3D_ROOT_SIGNATURE_VERSION_1_1;
    sigDesc.Desc_1_1.NumParameters = static_cast<UINT>(std::size(params));
    sigDesc.Desc_1_1.pParameters = params;
    sigDesc.Desc_1_1.Flags =
        D3D12_ROOT_SIGNATURE_FLAG_CBV_SRV_UAV_HEAP_DIRECTLY_INDEXED |
        D3D12_ROOT_SIGNATURE_FLAG_SAMPLER_HEAP_DIRECTLY_INDEXED;

    ComPtr<ID3DBlob> serialized;
    ComPtr<ID3DBlob> errors;
    if (FAILED(D3D12SerializeVersionedRootSignature(&sigDesc, &serialized, &errors))) {
        return false;
    }

    return SUCCEEDED(m_device->CreateRootSignature(
        0,
        serialized->GetBufferPointer(),
        serialized->GetBufferSize(),
        IID_PPV_ARGS(&outRootSig)));
}

void LarpDx12MemoryManager::QueueTransition(
    ID3D12Resource* resource,
    D3D12_RESOURCE_STATES before,
    D3D12_RESOURCE_STATES after,
    uint32_t subresource) {
    if (!resource || before == after) return;

    // Coalesce adjacent redundant transitions on the same resource.
    for (auto it = m_pendingBarriers.rbegin(); it != m_pendingBarriers.rend(); ++it) {
        if (it->Type == D3D12_RESOURCE_BARRIER_TYPE_TRANSITION &&
            it->Transition.pResource == resource &&
            it->Transition.Subresource == subresource &&
            it->Transition.StateAfter == before) {
            it->Transition.StateAfter = after;
            return;
        }
    }

    D3D12_RESOURCE_BARRIER barrier{};
    barrier.Type = D3D12_RESOURCE_BARRIER_TYPE_TRANSITION;
    barrier.Flags = D3D12_RESOURCE_BARRIER_FLAG_NONE;
    barrier.Transition.pResource = resource;
    barrier.Transition.Subresource = subresource;
    barrier.Transition.StateBefore = before;
    barrier.Transition.StateAfter = after;
    m_pendingBarriers.push_back(barrier);
}

void LarpDx12MemoryManager::FlushBarriers(ID3D12GraphicsCommandList* cmdList) {
    if (!cmdList || m_pendingBarriers.empty()) return;
    cmdList->ResourceBarrier(static_cast<UINT>(m_pendingBarriers.size()), m_pendingBarriers.data());
    m_pendingBarriers.clear();
}

} // namespace larp::nv
