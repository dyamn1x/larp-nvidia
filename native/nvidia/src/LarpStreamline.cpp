#include "LarpStreamline.hpp"

#include <sl_helpers.h>
#include <sl_matrix_helpers.h>
#include <cstring>

namespace larp::nv {

namespace {

sl::DLSSMode ToSlDlssMode(UpscalerQuality q) {
    switch (q) {
        case UpscalerQuality::Quality: return sl::DLSSMode::eMaxQuality;
        case UpscalerQuality::Balanced: return sl::DLSSMode::eBalanced;
        case UpscalerQuality::Performance: return sl::DLSSMode::eMaxPerformance;
        case UpscalerQuality::UltraPerformance: return sl::DLSSMode::eUltraPerformance;
        case UpscalerQuality::DLAA: return sl::DLSSMode::eDLAA;
        default: return sl::DLSSMode::eMaxQuality;
    }
}

uint32_t AlignDown16(uint32_t v) {
    return (v / 16U) * 16U;
}

} // namespace

LarpStreamlineContext::~LarpStreamlineContext() {
    Shutdown();
}

bool LarpStreamlineContext::Initialize(const wchar_t* pluginDir, uint64_t appId, std::string& outError) {
    if (m_initialized) return true;

    sl::Preferences pref{};
    pref.showConsole = false;
    pref.logLevel = sl::LogLevel::eDefault;
    pref.engine = sl::EngineType::eCustom;
    pref.engineVersion = "1.0.0";
    pref.applicationId = static_cast<uint32_t>(appId);
    pref.renderAPI = sl::RenderAPI::eD3D12;
    pref.flags = sl::PreferenceFlags::eDisableCLStateTracking | sl::PreferenceFlags::eUseManualHooking;

    const wchar_t* paths[1] = { pluginDir };
    pref.pathsToPlugins = paths;
    pref.numPathsToPlugins = 1;

    static const sl::Feature kFeatures[] = {
        sl::kFeatureDLSS,
        sl::kFeatureDLSS_G,
        sl::kFeatureReflex,
    };
    pref.featuresToLoad = kFeatures;
    pref.numFeaturesToLoad = static_cast<uint32_t>(std::size(kFeatures));

    const sl::Result res = slInit(pref, sl::kSDKVersion);
    if (res != sl::Result::eOk) {
        outError = "slInit failed; ensure sl.interposer.dll and sl.dlss*.dll are in Larp\\bin\\dlss\\.";
        return false;
    }

    m_initialized = true;
    return true;
}

bool LarpStreamlineContext::BindDevice(ID3D12Device* device, const LUID& adapterLuid, std::string& outError) {
    if (!m_initialized || !device) {
        outError = "Streamline not initialized or null D3D12 device.";
        return false;
    }

    if (slSetD3DDevice(device) != sl::Result::eOk) {
        outError = "slSetD3DDevice failed.";
        return false;
    }

    sl::AdapterInfo adapterInfo{};
    adapterInfo.deviceLUID = const_cast<uint8_t*>(reinterpret_cast<const uint8_t*>(&adapterLuid));
    adapterInfo.deviceLUIDSizeInBytes = sizeof(LUID);

    m_dlssSupported = (slIsFeatureSupported(sl::kFeatureDLSS, adapterInfo) == sl::Result::eOk);
    m_dlssGSupported = (slIsFeatureSupported(sl::kFeatureDLSS_G, adapterInfo) == sl::Result::eOk);
    m_reflexSupported = (slIsFeatureSupported(sl::kFeatureReflex, adapterInfo) == sl::Result::eOk);

    return m_dlssSupported;
}

bool LarpStreamlineContext::ConfigureDlss(
    uint32_t outputWidth,
    uint32_t outputHeight,
    UpscalerQuality quality,
    float sharpness,
    uint32_t& outRenderWidth,
    uint32_t& outRenderHeight) {
    if (!m_initialized || !m_dlssSupported) return false;

    sl::DLSSOptions opts{};
    opts.mode = ToSlDlssMode(quality);
    opts.outputWidth = outputWidth;
    opts.outputHeight = outputHeight;
    opts.sharpness = sharpness;
    opts.colorBuffersHDR = sl::Boolean::eTrue;
    opts.useAutoExposure = sl::Boolean::eFalse;
    opts.alphaUpscalingEnabled = sl::Boolean::eFalse;

    sl::DLSSOptimalSettings optimal{};
    if (slDLSSGetOptimalSettings(opts, optimal) == sl::Result::eOk &&
        optimal.optimalRenderWidth > 0 && optimal.optimalRenderHeight > 0) {
        outRenderWidth = AlignDown16(optimal.optimalRenderWidth);
        outRenderHeight = AlignDown16(optimal.optimalRenderHeight);
    } else {
        outRenderWidth = outputWidth;
        outRenderHeight = outputHeight;
    }

    const sl::ViewportHandle vp{ m_viewportId };
    return slDLSSSetOptions(vp, opts) == sl::Result::eOk;
}

bool LarpStreamlineContext::ConfigureFrameGen(
    FrameGenMode mode,
    uint32_t outputWidth,
    uint32_t outputHeight) {
    if (!m_initialized || !m_dlssGSupported) return false;

    sl::DLSSGOptions fgOpts{};
    fgOpts.mode = (mode == FrameGenMode::Off) ? sl::DLSSGMode::eOff : sl::DLSSGMode::eOn;
    fgOpts.numFramesToGenerate = (mode == FrameGenMode::Off) ? 0U : static_cast<uint32_t>(mode);
    fgOpts.flags = sl::DLSSGFlags::eRetainResourcesWhenOff;
    fgOpts.dynamicResWidth = outputWidth;
    fgOpts.dynamicResHeight = outputHeight;

    const sl::ViewportHandle vp{ m_viewportId };
    return slDLSSGSetOptions(vp, fgOpts) == sl::Result::eOk;
}

bool LarpStreamlineContext::ConfigureReflex(ReflexLatencyMode mode, uint32_t frameLimitFps) {
    if (!m_initialized || !m_reflexSupported) return false;

    sl::ReflexOptions reflexOpts{};
    switch (mode) {
        case ReflexLatencyMode::Boost:
            reflexOpts.mode = sl::ReflexMode::eLowLatencyWithBoost;
            break;
        case ReflexLatencyMode::On:
            reflexOpts.mode = sl::ReflexMode::eLowLatency;
            break;
        case ReflexLatencyMode::Off:
        default:
            reflexOpts.mode = sl::ReflexMode::eOff;
            break;
    }
    reflexOpts.frameLimitUs = (frameLimitFps > 0) ? (1000000U / frameLimitFps) : 0U;
    reflexOpts.useMarkersToOptimize = true;
    return slReflexSetOptions(reflexOpts) == sl::Result::eOk;
}

void LarpStreamlineContext::BeginFrame(uint32_t frameIndex) {
    if (!m_initialized) return;
    if (slGetNewFrameToken(m_currentFrame, &frameIndex) != sl::Result::eOk) {
        m_currentFrame = nullptr;
        return;
    }
    if (m_reflexSupported && m_currentFrame) {
        slReflexSleep(*m_currentFrame);
        slReflexSetMarker(sl::ReflexMarker::eSimulationStart, *m_currentFrame);
    }
}

bool LarpStreamlineContext::EvaluateFrame(uint32_t frameIndex, const StreamlineFrameInputs& inputs) {
    if (!m_initialized || !inputs.cmdList) return false;

    if (!m_currentFrame) {
        if (slGetNewFrameToken(m_currentFrame, &frameIndex) != sl::Result::eOk || !m_currentFrame) {
            return false;
        }
    }

    const sl::ViewportHandle vp{ m_viewportId };

    // Common constants for Streamline DLSS + DLSS-G
    sl::Constants consts{};
    consts.jitterOffset = sl::float2(inputs.jitterOffsetX, inputs.jitterOffsetY);
    consts.mvecScale = sl::float2(inputs.motionVectorScaleX, inputs.motionVectorScaleY);
    consts.depthInverted = inputs.depthInverted ? sl::Boolean::eTrue : sl::Boolean::eFalse;
    consts.cameraMotionIncluded = inputs.cameraMotionIncluded ? sl::Boolean::eTrue : sl::Boolean::eFalse;
    consts.reset = inputs.resetHistory ? sl::Boolean::eTrue : sl::Boolean::eFalse;
    consts.motionVectorsJittered = sl::Boolean::eFalse;
    consts.motionVectors3D = sl::Boolean::eFalse;
    slSetConstants(consts, *m_currentFrame, vp);

    const sl::Extent renderExtent{ 0, 0, inputs.renderWidth, inputs.renderHeight };
    const sl::Extent outputExtent{ 0, 0, inputs.outputWidth, inputs.outputHeight };

    sl::Resource colorIn{ sl::ResourceType::eTex2d, inputs.colorInput };
    sl::Resource colorOut{ sl::ResourceType::eTex2d, inputs.colorOutput };
    sl::Resource depth{ sl::ResourceType::eTex2d, inputs.depthBuffer };
    sl::Resource mvec{ sl::ResourceType::eTex2d, inputs.motionVectors };

    sl::ResourceTag tags[6]{};
    uint32_t tagCount = 0;

    tags[tagCount++] = sl::ResourceTag{ &colorIn, sl::kBufferTypeScalingInputColor, sl::ResourceLifecycle::eValidUntilPresent, &renderExtent };
    tags[tagCount++] = sl::ResourceTag{ &colorOut, sl::kBufferTypeScalingOutputColor, sl::ResourceLifecycle::eValidUntilPresent, &outputExtent };
    tags[tagCount++] = sl::ResourceTag{ &depth, sl::kBufferTypeDepth, sl::ResourceLifecycle::eValidUntilPresent, &renderExtent };
    tags[tagCount++] = sl::ResourceTag{ &mvec, sl::kBufferTypeMotionVectors, sl::ResourceLifecycle::eValidUntilPresent, &renderExtent };

    sl::Resource exposureRes{ sl::ResourceType::eTex2d, inputs.exposureTexture };
    if (inputs.exposureTexture) {
        tags[tagCount++] = sl::ResourceTag{ &exposureRes, sl::kBufferTypeExposure, sl::ResourceLifecycle::eValidUntilPresent, nullptr };
    }

    // Tag pre-UI composite frame so DLSS-G never interpolates HUD/minimap elements.
    sl::Resource hudlessRes{ sl::ResourceType::eTex2d, inputs.hudlessColor };
    if (inputs.hudlessColor) {
        tags[tagCount++] = sl::ResourceTag{ &hudlessRes, sl::kBufferTypeHUDLessColor, sl::ResourceLifecycle::eValidUntilPresent, &outputExtent };
    }

    if (slSetTagForFrame(*m_currentFrame, vp, tags, tagCount, inputs.cmdList) != sl::Result::eOk) {
        return false;
    }

    const sl::BaseStructure* evalInputs[] = { &vp };
    if (m_dlssSupported) {
        if (slEvaluateFeature(sl::kFeatureDLSS, *m_currentFrame, evalInputs, 1, inputs.cmdList) != sl::Result::eOk) {
            return false;
        }
    }

    return true;
}

void LarpStreamlineContext::MarkRenderSubmitStart(uint32_t frameIndex) {
    if (m_initialized && m_reflexSupported && m_currentFrame) {
        (void)frameIndex;
        slReflexSetMarker(sl::ReflexMarker::eRenderSubmitStart, *m_currentFrame);
    }
}

void LarpStreamlineContext::MarkPresentStart(uint32_t frameIndex) {
    if (m_initialized && m_reflexSupported && m_currentFrame) {
        (void)frameIndex;
        slReflexSetMarker(sl::ReflexMarker::ePresentStart, *m_currentFrame);
    }
}

void LarpStreamlineContext::MarkPresentEnd(uint32_t frameIndex) {
    if (m_initialized && m_reflexSupported && m_currentFrame) {
        (void)frameIndex;
        slReflexSetMarker(sl::ReflexMarker::ePresentEnd, *m_currentFrame);
    }
}

void LarpStreamlineContext::Shutdown() {
    if (m_initialized) {
        slShutdown();
        m_initialized = false;
        m_currentFrame = nullptr;
    }
}

} // namespace larp::nv
