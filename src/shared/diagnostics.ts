// Ported from docs/troubleshooting-and-crashes.md, apps/larp/src/advisor.rs, and apps/larp/src/ziplogs.rs

export interface DiagnosisMatch {
  id: string;
  code: string;
  hexCode?: string;
  title: string;
  severity: 'critical' | 'warning' | 'info';
  cause: string;
  steps: string[];
}

export const EXIT_CODE_CATALOG: DiagnosisMatch[] = [
  {
    id: 'device-removed',
    code: '-2005270523',
    hexCode: '0x887A0005',
    title: 'DXGI_ERROR_DEVICE_REMOVED (GPU hung / driver reset)',
    severity: 'critical',
    cause:
      "On NVIDIA GPUs, this is almost always caused by NVIDIA's default 512 MiB shader heap filling up once ~2,200+ ray-tracing/compute pipelines load right after the loading screen. On AMD or 8–12 GB VRAM cards, it indicates VRAM exhaustion.",
    steps: [
      'NVIDIA: Run `& "C:\\path\\to\\Larp\\bin\\larp.exe" nv-profile --mb 2048` in Administrator PowerShell (use `--mb 1024` for 8 GB VRAM).',
      'Enable Resizable BAR in BIOS and Windows Hardware-Accelerated GPU Scheduling (HAGS).',
      'AMD / 8–12 GB VRAM: Launch with `series-s.cmd`, set `stream_budget = 2500` in `options.ini`, and delete `Larp\\cache`.',
    ],
  },
  {
    id: 'amd-shader-crash',
    code: '-1073741819',
    hexCode: '0xC0000005',
    title: 'Access Violation (AMD amdxc64 shader compiler crash)',
    severity: 'critical',
    cause:
      "AMD's `amdxc64.dll` driver shader compiler faulted on RDNA 3/4 (RX 9060 XT / 9070 / 9070 XT) during non-uniform buffer size queries or breakable-glass shader `cad3ecfdcdcf2a7d`.",
    steps: [
      'Ensure you are on Enhanced v2+ (`larp.exe` includes the `size_view_handle` and `cad3ecfdcdcf2a7d` fixes).',
      'Delete the entire `Larp\\cache` folder before relaunching so old broken DXIL blobs are not reused.',
      'Launch via `series-s.cmd`; if a specific new shader still faults, set `$env:LARP_LEAVE_OUT = "<16-hex-hash>"`.',
    ],
  },
  {
    id: 'water-target-abort',
    code: '-1073740791',
    hexCode: '0xC0000409',
    title: 'Intentional Abort (WaterTarget: no host copy of the texture)',
    severity: 'critical',
    cause:
      '`larp` could not allocate the host D3D12 texture/readback copy for `WaterTarget` at startup — 90% of the time because Windows routed `larp.exe` to an integrated GPU instead of the dedicated GPU.',
    steps: [
      'Open Windows Settings > System > Display > Graphics, add `Larp\\bin\\larp.exe`, and set it to High Performance (dedicated GPU).',
      'On 6–8 GB VRAM cards, launch `series-s.cmd`, set `stream_budget = 2000` (or `2500`) in `options.ini`, and close VRAM-heavy background apps.',
    ],
  },
  {
    id: 'engine-int3',
    code: '-2147483645',
    hexCode: '0x80000003',
    title: 'Engine Breakpoint / Assertion (int3)',
    severity: 'critical',
    cause:
      'The title hit an internal engine assertion (`int3`). Open `Larp\\data\\7952987A\\crashes.log` and inspect the `+0x...` offset at `#0`.',
    steps: [
      'Paste the contents of `crashes.log` (or the `+0x...` offset) into this analyzer to identify the exact assertion.',
      'Most common offsets: `+0x3e42541` (missing `ttdb_graphics.ttpf`) and `+0x247af2d` (custom `resolution` in `settings.ini`).',
    ],
  },
];

export const CRASH_OFFSET_CATALOG: DiagnosisMatch[] = [
  {
    id: 'offset-ttdb-graphics',
    code: '+0x3e42541',
    title: 'Missing Texture Database (ttdb_graphics.ttpf)',
    severity: 'critical',
    cause:
      'Your game directory is missing `data\\ttdb\\graphics\\ttdb_graphics.ttpf` (exact size: 34,411,776 bytes). Some repacks omit the `graphics\\` subfolder.',
    steps: [
      'Verify `<game_dir>\\data\\ttdb\\graphics\\ttdb_graphics.ttpf` exists and is 34,411,776 bytes.',
      'Verify `Larp\\game-dir.txt` points to the complete unpacked game directory.',
    ],
  },
  {
    id: 'offset-custom-res',
    code: '+0x247af2d',
    title: 'Custom Output Resolution Assert (System Init, Frame 0)',
    severity: 'critical',
    cause:
      'Changing `resolution` in `settings.ini` or F10 away from the console preset output size (`3840x2160` on Series X, `1920x1080` on Series S) triggered the UI render-target pool assertion on older builds.',
    steps: [
      'Update to Enhanced v4+ (fixes custom output resolutions via legacy UI layout + 2 MiB-aligned UI pool sizing).',
      'Or delete the `resolution = ...` line from `Larp\\data\\7952987A\\settings.ini` and use Upscaler Scale instead.',
    ],
  },
  {
    id: 'offset-series-s-dlaa',
    code: '+0x2219650',
    title: 'Series S Native 1080p DLAA Unsupported',
    severity: 'warning',
    cause: 'Series S mode does not support native `1920x1080` DLAA (`upscaler_scale = 1.0`).',
    steps: [
      'Open `Larp\\data\\7952987A\\settings.ini` and change `upscaler_scale` to `quality` (`0.67`) or `performance` (`0.5`), or launch `series-x.cmd`.',
    ],
  },
  {
    id: 'offset-rpf-mount',
    code: '+0x2237178',
    hexCode: '+0x2237320',
    title: 'Package Mount Failure (appdata0.rpf)',
    severity: 'critical',
    cause:
      '`appdata0.rpf` is missing, corrupted, renamed (e.g., `appdata0 (1).rpf`), or `game_scarlett_master.exe` is in a parent folder above the `.rpf` archives.',
    steps: [
      'Keep `game_scarlett_master.exe` in the exact same directory as `appdata0.rpf` and the other `.rpf` files.',
      'Re-run `configure.cmd` to point `game-dir.txt` to that exact folder.',
    ],
  },
  {
    id: 'offset-truncated-rpf',
    code: '+0x1ce6e13',
    hexCode: '+0x29defb1',
    title: 'Truncated or Zero-Filled .rpf Archive',
    severity: 'critical',
    cause:
      'Corrupted or incomplete `.rpf` archive (often `story000_restofworld.rpf` or `levels.rpf` from a paused/resumed torrent that still shows the expected file size).',
    steps: ['Run a Force Recheck in your torrent client on the game directory to repair zero-filled blocks.'],
  },
  {
    id: 'offset-watchdog',
    code: '+0x2215c35',
    hexCode: '+0x23cf683',
    title: '30-Second Hang Watchdog Triggered',
    severity: 'warning',
    cause: 'The title’s 30-second hang watchdog fired during heavy first-time shader compilation or disk I/O stall.',
    steps: [
      'Simply relaunch — already-compiled pipeline blobs in `Larp\\cache` are preserved so the next launch continues where it stopped.',
      'Consider enabling `LARP_PIPELINE_WAIT_MS=8` or ensuring `Larp\\cache` is on an NVMe SSD.',
    ],
  },
];

export function analyzeDiagnosticInput(input: string): {
  matches: DiagnosisMatch[];
  sanitizedLog: string;
  detectedUsernames: string[];
} {
  const lower = input.toLowerCase();
  const matches: DiagnosisMatch[] = [];

  for (const item of [...EXIT_CODE_CATALOG, ...CRASH_OFFSET_CATALOG]) {
    const tokens = [item.code.toLowerCase()];
    if (item.hexCode) tokens.push(item.hexCode.toLowerCase());
    if (item.id === 'water-target-abort') tokens.push('watertarget');
    if (item.id === 'amd-shader-crash') tokens.push('amdxc64', 'cad3ecfdcdcf2a7d');
    if (item.id === 'offset-rpf-mount') tokens.push('0x2237320', 'appdata0.rpf');
    if (item.id === 'offset-truncated-rpf') tokens.push('0x29defb1');
    if (item.id === 'offset-watchdog') tokens.push('0x23cf683');

    if (tokens.some((tok) => lower.includes(tok))) {
      matches.push(item);
    }
  }

  if (lower.includes('no replacement shaders')) {
    matches.push({
      id: 'missing-shader-replace',
      code: 'Error: no replacement shaders',
      title: 'Missing Larp\\bin\\shader-replace Folder',
      severity: 'critical',
      cause: '`larp.exe` was launched outside the full Larp runtime folder without `LARP_SHADER_REPLACE` pointing to `shader-replace`.',
      steps: [
        'Place `larp.exe` inside `Larp\\bin\\` next to `shader-replace\\`, `dlss\\`, and `fsr\\`, and launch via `series-s.cmd` / `series-x.cmd`.',
      ],
    });
  }

  // Sanitize Windows usernames in paths (ported from apps/larp/src/ziplogs.rs concept)
  const usernames = new Set<string>();
  const sanitizedLog = input.replace(/([A-Za-z]:\\Users\\)([^\\\r\n\s"]+)/gi, (_m, prefix, user) => {
    if (user !== '<USER>') usernames.add(user);
    return `${prefix}<USER>`;
  });

  return {
    matches,
    sanitizedLog,
    detectedUsernames: Array.from(usernames),
  };
}
