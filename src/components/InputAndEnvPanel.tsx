import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Gamepad2, Keyboard, Terminal } from 'lucide-react';
import { ControlsConfig, DEFAULT_CONTROLS, generateControlsIni } from '../shared/settings';

interface EnvState {
  LARP_CONTROLS: 'auto' | 'mnk' | 'pad';
  LARP_PROMPTS: 'auto' | 'playstation' | 'keys' | 'xbox';
  LARP_DS_TRIGGERS: '0' | '1';
  LARP_DS_TRIGGER_RUMBLE: '0' | '1';
  LARP_DS_LIGHTBAR: string;
  LARP_DISPLAY_MODE: 'windowed' | 'borderless' | 'fullscreen';
  LARP_DISPLAY_REFRESH: string;
  LARP_DARK_TITLE: 'auto' | '1' | '0';
  LARP_HDR: '0' | '1';
  LARP_CVV: '0' | '1';
  LARP_FG_HUDLESS: '1' | '0';
  LARP_MOUSE_CAMERA: '' | 'direct';
  LARP_MOUSE_CAMERA_SENS: string;
  LARP_FIRST_PERSON: '0' | '1';
  LARP_PIPELINE_WAIT_MS: string;
  LARP_PRELOAD_THREADS: 'low' | 'medium' | 'high' | 'max';
  LARP_DSTORAGE_STAGING_MB: string;
  LARP_AMD_GLASS_PREPASS: '0' | '1';
  LARP_LEAVE_OUT: string;
  LARP_TRAINER: '0' | '1';
  LARP_NO_MODS: '0' | '1';
  LARP_HOST_NAME: string;
}

const DEFAULT_ENV: EnvState = {
  LARP_CONTROLS: 'auto',
  LARP_PROMPTS: 'auto',
  LARP_DS_TRIGGERS: '1',
  LARP_DS_TRIGGER_RUMBLE: '0',
  LARP_DS_LIGHTBAR: '0066FF',
  LARP_DISPLAY_MODE: 'borderless',
  LARP_DISPLAY_REFRESH: '',
  LARP_DARK_TITLE: 'auto',
  LARP_HDR: '0',
  LARP_CVV: '0',
  LARP_FG_HUDLESS: '1',
  LARP_MOUSE_CAMERA: '',
  LARP_MOUSE_CAMERA_SENS: '0.0015',
  LARP_FIRST_PERSON: '0',
  LARP_PIPELINE_WAIT_MS: '8',
  LARP_PRELOAD_THREADS: 'high',
  LARP_DSTORAGE_STAGING_MB: '32',
  LARP_AMD_GLASS_PREPASS: '0',
  LARP_LEAVE_OUT: '',
  LARP_TRAINER: '0',
  LARP_NO_MODS: '0',
  LARP_HOST_NAME: '',
};

const CONTROL_GROUPS: Array<{
  title: string;
  fields: Array<{ key: keyof ControlsConfig; label: string; xbox: string }>;
}> = [
  {
    title: 'Movement & Camera',
    fields: [
      { key: 'move_up', label: 'Move Forward', xbox: 'Left Stick Up' },
      { key: 'move_down', label: 'Move Backward', xbox: 'Left Stick Down' },
      { key: 'move_left', label: 'Move Left', xbox: 'Left Stick Left' },
      { key: 'move_right', label: 'Move Right', xbox: 'Left Stick Right' },
      { key: 'look_behind', label: 'Look Behind', xbox: 'R3 (or MMB)' },
      { key: 'view', label: 'Camera Mode / View', xbox: 'View / Select' },
    ],
  },
  {
    title: 'Actions & Combat',
    fields: [
      { key: 'sprint', label: 'Sprint', xbox: 'A' },
      { key: 'confirm', label: 'Confirm / Accept', xbox: 'A' },
      { key: 'jump', label: 'Jump / Handbrake', xbox: 'X' },
      { key: 'reload', label: 'Reload / Cancel', xbox: 'B' },
      { key: 'cancel', label: 'Back / Cancel', xbox: 'B' },
      { key: 'enter_vehicle', label: 'Enter / Exit Vehicle', xbox: 'Y' },
      { key: 'interact', label: 'Interact / Context', xbox: 'D-Pad Right' },
      { key: 'weapon_wheel', label: 'Weapon Wheel', xbox: 'LB (or Mouse 4)' },
      { key: 'cover', label: 'Take Cover', xbox: 'RB (or Mouse 5)' },
      { key: 'crouch', label: 'Crouch / Stealth', xbox: 'L3' },
      { key: 'aim_key', label: 'Aim / Brake Fallback', xbox: 'LT (RMB always active)' },
      { key: 'shoot_key', label: 'Shoot / Gas Fallback', xbox: 'RT (LMB always active)' },
    ],
  },
  {
    title: 'Menus & D-Pad',
    fields: [
      { key: 'menu', label: 'Menu', xbox: 'Menu / Start' },
      { key: 'pause', label: 'Pause', xbox: 'Start' },
      { key: 'map', label: 'World Map', xbox: 'Map' },
      { key: 'dpad_up', label: 'Phone / D-Pad Up', xbox: 'D-Pad Up' },
      { key: 'dpad_down', label: 'D-Pad Down', xbox: 'D-Pad Down' },
      { key: 'dpad_left', label: 'D-Pad Left', xbox: 'D-Pad Left' },
      { key: 'dpad_right', label: 'D-Pad Right', xbox: 'D-Pad Right' },
    ],
  },
];

export const InputAndEnvPanel: React.FC = () => {
  const [controls, setControls] = useState<ControlsConfig>(DEFAULT_CONTROLS);
  const [env, setEnv] = useState<EnvState>(DEFAULT_ENV);
  const [copiedTarget, setCopiedTarget] = useState<'controls' | 'ps1' | null>(null);

  const controlsIni = useMemo(() => generateControlsIni(controls), [controls]);

  const launchPs1Snippet = useMemo(() => {
    const lines = ['# Paste into Larp\\bin\\launch.ps1 (or PowerShell before running larp.exe)'];
    for (const [key, value] of Object.entries(env)) {
      if (value === '' || (key === 'LARP_MOUSE_CAMERA_SENS' && !env.LARP_MOUSE_CAMERA)) continue;
      lines.push(`$env:${key} = '${value}'`);
    }
    return lines.join('\n');
  }, [env]);

  const copyText = async (text: string, target: 'controls' | 'ps1') => {
    await navigator.clipboard.writeText(text);
    setCopiedTarget(target);
    setTimeout(() => setCopiedTarget(null), 1800);
  };

  const downloadControls = () => {
    const blob = new Blob([controlsIni], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'controls.ini';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: controls.ini Keybinds */}
      <section className="lg:col-span-6 rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-100">Mouse & Keyboard (`controls.ini`)</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setControls(DEFAULT_CONTROLS)}
              className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
            >
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={() => copyText(controlsIni, 'controls')}
              className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800"
            >
              {copiedTarget === 'controls' ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              Copy
            </button>
            <button
              type="button"
              onClick={downloadControls}
              className="inline-flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <Download className="h-3 w-3" />
              controls.ini
            </button>
          </div>
        </div>

        <div className="p-4 space-y-5 max-h-[680px] overflow-y-auto">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
            <label className="block text-[11px]">
              <span className="text-zinc-400">Sensitivity</span>
              <input
                type="text"
                value={controls.sensitivity}
                onChange={(e) => setControls((c) => ({ ...c, sensitivity: e.target.value }))}
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-100"
              />
            </label>
            <label className="block text-[11px]">
              <span className="text-zinc-400">Invert Y</span>
              <select
                value={controls.invert_y}
                onChange={(e) => setControls((c) => ({ ...c, invert_y: e.target.value }))}
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-100"
              >
                <option value="0">0 (Off)</option>
                <option value="1">1 (On)</option>
              </select>
            </label>
            <label className="block text-[11px]">
              <span className="text-zinc-400">Wheel Invert</span>
              <select
                value={controls.wheel_invert}
                onChange={(e) => setControls((c) => ({ ...c, wheel_invert: e.target.value }))}
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-100"
              >
                <option value="0">0 (Off)</option>
                <option value="1">1 (On)</option>
              </select>
            </label>
            <label className="block text-[11px]">
              <span className="text-zinc-400">Vehicle Auto-Center</span>
              <select
                value={controls.vehicle_auto_center}
                onChange={(e) => setControls((c) => ({ ...c, vehicle_auto_center: e.target.value }))}
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-100"
              >
                <option value="1">1 (On)</option>
                <option value="0">0 (Off)</option>
              </select>
            </label>
          </div>

          {CONTROL_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                {group.title}
              </h3>
              <div className="divide-y divide-zinc-800/70 rounded-lg border border-zinc-800 bg-zinc-950/50">
                {group.fields.map((f) => (
                  <div key={f.key} className="flex items-center justify-between gap-2 px-3 py-1.5">
                    <div>
                      <div className="text-xs text-zinc-200">{f.label}</div>
                      <div className="text-[10px] text-zinc-500">Xbox: {f.xbox}</div>
                    </div>
                    <input
                      type="text"
                      value={controls[f.key]}
                      onChange={(e) =>
                        setControls((c) => ({ ...c, [f.key]: e.target.value.toUpperCase() }))
                      }
                      className="w-28 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-center font-mono text-xs text-emerald-300 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Right: DualSense / Display / Performance LARP_* Builder */}
      <section className="lg:col-span-6 space-y-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <Gamepad2 className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-zinc-100">
                DualSense, Display & Runtime Env (`LARP_*`)
              </h2>
            </div>
          </div>

          <div className="p-4 grid gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="text-zinc-400">LARP_CONTROLS</span>
              <select
                value={env.LARP_CONTROLS}
                onChange={(e) =>
                  setEnv((s) => ({ ...s, LARP_CONTROLS: e.target.value as EnvState['LARP_CONTROLS'] }))
                }
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              >
                <option value="auto">auto (KB+M until pad used)</option>
                <option value="mnk">mnk (force PC Mouse & KB)</option>
                <option value="pad">pad (disable Raw Input)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="text-zinc-400">LARP_PROMPTS</span>
              <select
                value={env.LARP_PROMPTS}
                onChange={(e) =>
                  setEnv((s) => ({ ...s, LARP_PROMPTS: e.target.value as EnvState['LARP_PROMPTS'] }))
                }
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              >
                <option value="auto">auto (DualSense/DS4 → PS)</option>
                <option value="keys">keys (PC keyboard key caps)</option>
                <option value="playstation">playstation</option>
                <option value="xbox">xbox</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="text-zinc-400">LARP_DS_TRIGGERS</span>
              <select
                value={env.LARP_DS_TRIGGERS}
                onChange={(e) =>
                  setEnv((s) => ({ ...s, LARP_DS_TRIGGERS: e.target.value as '0' | '1' }))
                }
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              >
                <option value="1">1 (Adaptive Triggers On)</option>
                <option value="0">0 (Off)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="text-zinc-400">LARP_DS_LIGHTBAR (Hex / off)</span>
              <input
                type="text"
                value={env.LARP_DS_LIGHTBAR}
                onChange={(e) => setEnv((s) => ({ ...s, LARP_DS_LIGHTBAR: e.target.value }))}
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </label>

            <label className="block text-xs">
              <span className="text-zinc-400">LARP_DISPLAY_MODE</span>
              <select
                value={env.LARP_DISPLAY_MODE}
                onChange={(e) =>
                  setEnv((s) => ({
                    ...s,
                    LARP_DISPLAY_MODE: e.target.value as EnvState['LARP_DISPLAY_MODE'],
                  }))
                }
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              >
                <option value="windowed">windowed</option>
                <option value="borderless">borderless</option>
                <option value="fullscreen">fullscreen</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="text-zinc-400">LARP_HDR (HDR10 P2020)</span>
              <select
                value={env.LARP_HDR}
                onChange={(e) => setEnv((s) => ({ ...s, LARP_HDR: e.target.value as '0' | '1' }))}
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              >
                <option value="0">0 (SDR)</option>
                <option value="1">1 (Native HDR10)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="text-zinc-400">LARP_PIPELINE_WAIT_MS</span>
              <input
                type="text"
                value={env.LARP_PIPELINE_WAIT_MS}
                onChange={(e) => setEnv((s) => ({ ...s, LARP_PIPELINE_WAIT_MS: e.target.value }))}
                placeholder="8"
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </label>

            <label className="block text-xs">
              <span className="text-zinc-400">LARP_PRELOAD_THREADS</span>
              <select
                value={env.LARP_PRELOAD_THREADS}
                onChange={(e) =>
                  setEnv((s) => ({
                    ...s,
                    LARP_PRELOAD_THREADS: e.target.value as EnvState['LARP_PRELOAD_THREADS'],
                  }))
                }
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              >
                <option value="low">low</option>
                <option value="medium">medium</option>
                <option value="high">high (75%)</option>
                <option value="max">max</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="text-zinc-400">LARP_MOUSE_CAMERA (1:1 Direct)</span>
              <select
                value={env.LARP_MOUSE_CAMERA}
                onChange={(e) =>
                  setEnv((s) => ({ ...s, LARP_MOUSE_CAMERA: e.target.value as '' | 'direct' }))
                }
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              >
                <option value="">default (right stick)</option>
                <option value="direct">direct (1:1 Darner camera)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="text-zinc-400">LARP_TRAINER (Z-ROX Hold)</span>
              <select
                value={env.LARP_TRAINER}
                onChange={(e) => setEnv((s) => ({ ...s, LARP_TRAINER: e.target.value as '0' | '1' }))}
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              >
                <option value="0">0 (Disabled)</option>
                <option value="1">1 (Map 0x5A52_4F58_0000)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="text-zinc-400">LARP_CVV (NVAPI BAR1 VRAM)</span>
              <select
                value={env.LARP_CVV}
                onChange={(e) => setEnv((s) => ({ ...s, LARP_CVV: e.target.value as '0' | '1' }))}
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              >
                <option value="0">0 (Off)</option>
                <option value="1">1 (On, needs ReBAR)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="text-zinc-400">LARP_LEAVE_OUT (Skip Shader Hashes)</span>
              <input
                type="text"
                value={env.LARP_LEAVE_OUT}
                onChange={(e) => setEnv((s) => ({ ...s, LARP_LEAVE_OUT: e.target.value }))}
                placeholder="hash1,hash2"
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </label>
          </div>
        </div>

        {/* Generated PowerShell Snippet */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-emerald-400" />
              <span className="font-mono text-xs font-semibold text-zinc-200">launch.ps1 overrides</span>
            </div>
            <button
              type="button"
              onClick={() => copyText(launchPs1Snippet, 'ps1')}
              className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800"
            >
              {copiedTarget === 'ps1' ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              Copy PowerShell
            </button>
          </div>
          <pre className="max-h-72 overflow-auto bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
            {launchPs1Snippet}
          </pre>
        </div>
      </section>
    </div>
  );
};
