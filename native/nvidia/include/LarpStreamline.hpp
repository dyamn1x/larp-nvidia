#pragma once

#include <cstdint>
#include <d3d12.h>
#include <dxgi1_6.h>
#include <sl.h>
#include <sl_dlss.h>
#include <sl_dlss_g.h>
#include <sl_reflex.h>
#include <string>

namespace larp::nv {

enum class UpscalerQuality : uint32_t {
    Quality = 0,
    Balanced = 1,
    Performance = 2,
    UltraPerformance = 3,
    DLAA = 4,
};

enum class FrameGenMode : uint32_t {
    Off = 0,
    X2 = 1,
    X3 = 2,
    X4 = 3,
};

enum class ReflexLatencyMode : uint32_t {
    Off = 0,
    On = 1,
    Boost = 2,
};

struct StreamlineFrameInputs {
    ID3D12GraphicsCommandList* cmdList = nullptr;
    ID3D12Resource* colorInput = nullptr;
    ID3D12Resource* colorOutput = nullptr;
    ID3D12Resource* depthBuffer = nullptr;
    ID3D12Resource* motionVectors = nullptr;
    ID3D12Resource* exposureTexture = nullptr; // 1x1 R16F/R32F linear exposure (optional)
    ID3D12Resource* hudlessColor = nullptr;    // Pre-UI composite buffer for DLSS-G (LARP_FG_HUDLESS=1)
    uint32_t renderWidth = 0;
    uint32_t renderHeight = 0;
    uint32_t outputWidth = 0;
    uint32_t outputHeight = 0;
    float jitterOffsetX = 0.0f;
    float jitterOffsetY = 0.0f;
    float motionVectorScaleX = 1.0f;
    float motionVectorScaleY = 1.0f;
    float sharpness = 0.0f;
    float preExposure = 1.0f;
    bool cameraMotionIncluded = true;
    bool resetHistory = false;
    bool depthInverted = true; // Reverse-Z depth typical on Scarlett/Xbox titles
};

class LarpStreamlineContext {
public:
    LarpStreamlineContext() = default;
    ~LarpStreamlineContext();

    LarpStreamlineContext(const LarpStreamlineContext&) = delete;
    LarpStreamlineContext& operator=(const LarpStreamlineContext&) = delete;

    /// Initializes Streamline SDK (`sl.interposer.dll` + DLSS / DLSS-G / Reflex plugins).
    bool Initialize(const wchar_t* pluginDir, uint64_t appId, std::string& outError);

    /// Binds the D3D12 device and LUID after device creation.
    bool BindDevice(ID3D12Device* device, const LUID& adapterLuid, std::string& outError);

    /// Configures DLSS Super Resolution & queries optimal render dimensions (16px aligned).
    bool ConfigureDlss(
        uint32_t outputWidth,
        uint32_t outputHeight,
        UpscalerQuality quality,
        float sharpness,
        uint32_t& outRenderWidth,
        uint32_t& outRenderHeight);

    /// Configures DLSS-G Frame Generation (2x on Ada RTX 40, up to 4x Multi-Frame Gen on Blackwell RTX 50).
    bool ConfigureFrameGen(FrameGenMode mode, uint32_t outputWidth, uint32_t outputHeight);

    /// Configures NVIDIA Reflex Low Latency mode.
    bool ConfigureReflex(ReflexLatencyMode mode, uint32_t frameLimitFps);

    /// Signals Reflex sleep at frame boundary before input sampling.
    void BeginFrame(uint32_t frameIndex);

    /// Tags Color, Depth, MotionVectors, Exposure, and HUDLessColor, then evaluates DLSS & DLSS-G.
    bool EvaluateFrame(uint32_t frameIndex, const StreamlineFrameInputs& inputs);

    /// Emits Reflex render-submit / present markers.
    void MarkRenderSubmitStart(uint32_t frameIndex);
    void MarkPresentStart(uint32_t frameIndex);
    void MarkPresentEnd(uint32_t frameIndex);

    void Shutdown();

    bool IsDlssSupported() const { return m_dlssSupported; }
    bool IsDlssGSupported() const { return m_dlssGSupported; }

private:
    bool m_initialized = false;
    bool m_dlssSupported = false;
    bool m_dlssGSupported = false;
    bool m_reflexSupported = false;
    uint32_t m_viewportId = 0;
    sl::FrameToken* m_currentFrame = nullptr;
};

} // namespace larp::nv
