param(
    [ValidateSet("series-s", "series-x")]
    [string]$Console = "series-s",
    [switch]$ConfigureProfile
)

$ErrorActionPreference = "Stop"
$BinDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent $BinDir
$LarpExe = Join-Path $BinDir "larp.exe"
$GameDirFile = Join-Path $RootDir "game-dir.txt"

if (-not (Test-Path $LarpExe)) {
    Write-Error "larp.exe not found at $LarpExe"
}
if (-not (Test-Path $GameDirFile)) {
    Write-Error "game-dir.txt not found. Run configure.cmd first."
}

$GameDir = (Get-Content $GameDirFile -Raw).Trim()
$GameExe = Join-Path $GameDir "game_scarlett_master.exe"
if (-not (Test-Path $GameExe)) {
    Write-Error "game_scarlett_master.exe not found in $GameDir"
}

# Detect NVIDIA GPU VRAM and verify required Streamline / NGX DLLs
$NvGpu = Get-CimInstance Win32_VideoController |
    Where-Object { $_.Name -match "NVIDIA|GeForce|RTX" } |
    Select-Object -First 1

if (-not $NvGpu) {
    Write-Warning "No NVIDIA RTX GPU detected in WMI; ensure Windows Graphics Settings selects High Performance GPU."
}

$VramGb = if ($NvGpu -and $NvGpu.AdapterRAM) { [math]::Round($NvGpu.AdapterRAM / 1GB) } else { 8 }
$TargetHeapMb = if ($VramGb -ge 12) { 2048 } else { 1024 }
$StreamBudgetMb = if ($Console -eq "series-s") { if ($VramGb -le 8) { 2500 } else { 3000 } } else { 0 }

# Verify NVIDIA Streamline & DLSS DLLs inside bin\dlss\
$DlssDir = Join-Path $BinDir "dlss"
$RequiredDlls = @("nvngx_dlss.dll", "sl.interposer.dll", "sl.dlss.dll", "sl.reflex.dll")
foreach ($dll in $RequiredDlls) {
    $dllPath = Join-Path $DlssDir $dll
    if (-not (Test-Path $dllPath)) {
        Write-Warning "Missing NVIDIA runtime library: $dllPath"
    }
}

# Optionally apply NVIDIA Driver Shader Heap (0x001ABC0F) via NVAPI if requested
if ($ConfigureProfile) {
    Write-Host "Applying NVIDIA Shader Heap ($TargetHeapMb MiB) via NVAPI..." -ForegroundColor Cyan
    & $LarpExe nv-profile --mb $TargetHeapMb
}

# Core Larp runtime paths
$env:LARP_CACHE_DIR = Join-Path $RootDir "cache"
$env:LARP_DATA_DIR = Join-Path $RootDir "data"
$env:LARP_DLSS_PATH = $DlssDir
$env:LARP_SHADER_REPLACE = Join-Path $BinDir "shader-replace"

# NVIDIA-first Upscaling, Frame Gen & Reflex configuration
$env:LARP_UPSCALER = "dlss"
$env:LARP_FRAME_GENERATOR = "dlss"
$env:LARP_REFLEX = "on"
$env:LARP_FG_HUDLESS = "1"
$env:LARP_PIPELINE_WAIT_MS = "8"
$env:LARP_PRELOAD_THREADS = "high"

# Explicitly disable AMD-only RDNA workarounds so NVIDIA Warp32 paths run at full speed
Remove-Item Env:LARP_FSR_VERSION -ErrorAction SilentlyContinue
Remove-Item Env:LARP_FSR_FG_VERSION -ErrorAction SilentlyContinue
Remove-Item Env:LARP_HEAP_FIRST_LANE -ErrorAction SilentlyContinue
Remove-Item Env:LARP_QUAD_LIVE -ErrorAction SilentlyContinue
Remove-Item Env:LARP_BVH_FENCES -ErrorAction SilentlyContinue
$env:LARP_HOST_MAX_WAVE = "32"

# Unlock DLSS Frame Gen on RTX 30-series if mfg\winmm.dll is present
$MfgWinmm = Join-Path $RootDir "mfg\winmm.dll"
if (Test-Path $MfgWinmm) {
    $env:LARP_MFG_UNLOCKER = "1"
    $env:LARP_MFG_UNLOCKER_DLL = $MfgWinmm
}

$ArgsList = @("run", $GameExe, "--execute", "--console", $Console)
if ($StreamBudgetMb -gt 0) {
    $ArgsList += @("--stream-budget", "$StreamBudgetMb")
}

Write-Host "Launching Larp ($Console) on NVIDIA GPU with DLSS + Reflex..." -ForegroundColor Green
& $LarpExe @ArgsList
