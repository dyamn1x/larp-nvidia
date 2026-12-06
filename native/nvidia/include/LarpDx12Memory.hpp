#pragma once

#include "LarpNvidiaAdapter.hpp"
#include <cstdint>
#include <d3d12.h>
#include <vector>
#include <wrl/client.h>

namespace larp::nv {

/// Fixed 1,000,000-view descriptor heap layout matching Larp replacement shaders
/// (`HEAP_VIEW_SLOT = 606783`, null slot = `999999`), avoiding AMD's 2M workaround.
constexpr uint32_t kNvidiaViewHeapCount = 1'000'000;
constexpr uint32_t kNvidiaNullViewSlot = 999'999;
constexpr uint32_t kNvidiaHeapViewSlot = 606'783;
constexpr uint32_t kTexturePoolChunkBytes = 64U * 1024U * 1024U; // 64 MiB aligned heaps

struct PoolAllocation {
    Microsoft::WRL::ComPtr<ID3D12Heap> heap;
    uint64_t sizeBytes = 0;
    uint64_t usedBytes = 0;
    D3D12_HEAP_FLAGS flags = D3D12_HEAP_FLAG_NONE;
};

class LarpDx12MemoryManager {
public:
    bool Initialize(ID3D12Device* device, const NvidiaAdapterInfo& adapterInfo);

    /// Creates a placed texture inside a 64 MiB VRAM pool, enforcing live DXGI budget
    /// checks so 8 GB and 12 GB RTX cards degrade texture streaming rather than TDR.
    bool CreatePooledTexture(
        const D3D12_RESOURCE_DESC& desc,
        D3D12_RESOURCE_STATES initialState,
        const D3D12_CLEAR_VALUE* clearValue,
        Microsoft::WRL::ComPtr<ID3D12Resource>& outResource);

    /// Allocates an upload buffer using `D3D12_HEAP_TYPE_GPU_UPLOAD` when ReBAR is active,
    /// falling back to `D3D12_HEAP_TYPE_UPLOAD` on non-ReBAR systems.
    bool CreateUploadBuffer(
        uint64_t byteSize,
        Microsoft::WRL::ComPtr<ID3D12Resource>& outBuffer);

    /// Builds the bindless SM 6.6 root signature used by Larp on NVIDIA (no AMD UAV stalls).
    bool CreateBindlessRootSignature(
        uint32_t userDataDwords,
        Microsoft::WRL::ComPtr<ID3D12RootSignature>& outRootSig);

    /// Queues a state transition barrier and flushes coalesced barriers cleanly.
    void QueueTransition(
        ID3D12Resource* resource,
        D3D12_RESOURCE_STATES before,
        D3D12_RESOURCE_STATES after,
        uint32_t subresource = D3D12_RESOURCE_BARRIER_ALL_SUBRESOURCES);

    void FlushBarriers(ID3D12GraphicsCommandList* cmdList);

    uint64_t TotalAllocatedPoolBytes() const { return m_totalPoolBytes; }
    uint64_t SoftBudgetBytes() const { return m_softBudgetBytes; }

private:
    bool AllocateNewTexturePool(uint64_t minBytes, D3D12_HEAP_FLAGS flags);

    Microsoft::WRL::ComPtr<ID3D12Device> m_device;
    NvidiaAdapterInfo m_adapterInfo{};
    uint64_t m_softBudgetBytes = 0;
    uint64_t m_totalPoolBytes = 0;
    std::vector<PoolAllocation> m_texturePools;
    std::vector<D3D12_RESOURCE_BARRIER> m_pendingBarriers;
};

} // namespace larp::nv
