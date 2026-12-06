// LarpNvidiaCommon.hlsli
// SM 6.6 shader helpers tuned for NVIDIA Warp32 (Turing/Ampere/Ada/Blackwell).
// Removes AMD RDNA2/3/4 workarounds (heap_first_lane, Wave64 fallback, quad-live skips).

#ifndef LARP_NVIDIA_COMMON_HLSLI
#define LARP_NVIDIA_COMMON_HLSLI

static const uint LARP_NV_HEAP_VIEW_SLOT = 606783u;
static const uint LARP_NV_NULL_VIEW_SLOT = 999999u;

// NVIDIA warps are always 32 lanes wide; enforcing [WaveSize(32)] ensures
// WaveActiveBallot().x holds the full active warp mask cleanly.
#define LARP_NV_WARP32 [WaveSize(32)]

// Direct SM 6.6 bindless descriptor lookup without AMD RDNA2 scalarization hacks.
template <typename T>
T LarpNvLoadDescriptor(uint slot)
{
    return ResourceDescriptorHeap[NonUniformResourceIndex(min(slot, LARP_NV_NULL_VIEW_SLOT))];
}

// Motion Vector encoder for NVIDIA Streamline DLSS / DLSS-G:
// Converts screen-space velocity (in UV or pixel delta) into Streamline pixel-space
// motion vectors with optional jitter removal.
float2 LarpNvEncodeDlssMotionVector(
    float2 currentUv,
    float2 prevUv,
    float2 renderResolution,
    float2 currentJitterPx,
    float2 prevJitterPx)
{
    float2 deltaPx = (prevUv - currentUv) * renderResolution;
    return deltaPx - (prevJitterPx - currentJitterPx);
}

// Reverse-Z linearized depth helper for Streamline depth validation.
float LarpNvLinearizeReverseZ(float deviceDepth, float nearPlane, float farPlane)
{
    return (nearPlane * farPlane) / max(deviceDepth * (farPlane - nearPlane) + nearPlane, 1e-6f);
}

#endif
