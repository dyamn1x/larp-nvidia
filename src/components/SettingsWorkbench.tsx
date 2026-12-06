import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  FileCode2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  AlertTriangle,
} from 'lucide-react';
import {
  SETTINGS,
  SettingDef,
  applyValuesToOptionsIni,
  generateDefaultOptionsIni,
  parseOptionsIni,
  ParsedIniWarning,
} from '../shared/settings';
import { LocaleCatalog, formatI18nMessage, translateKey } from '../shared/i18n';

interface Props {
  catalog: LocaleCatalog | undefined;
  english: LocaleCatalog | undefined;
  activeLangTag: string;
  onSelectLanguage: (tag: string) => void;
}

interface VramPreset {
  id: string;
  label: string;
  vram: string;
  launcher: string;
  nvProfileMb: number;
  values: Record<string, string>;
  note: string;
}

const VRAM_PRESETS: VramPreset[] = [
  {
    id: '16gb',
    label: '16–32 GB VRAM',
    vram: 'RTX 4080/4090/5080/5090, RX 7900/9070 XT',
    launcher: 'series-x.cmd',
    nvProfileMb: 2048,
    values: {
      resolution: '3840x2160',
      upscaler: 'dlss',
      upscaler_mode: 'quality',
      frame_generation: '2x',
      reflex: 'on',
      texture_detail: 'full',
    },
    note: 'Full Series X 4K output with DLSS/FSR Quality and 2x Frame Gen.',
  },
  {
    id: '12gb',
    label: '12 GB VRAM',
    vram: 'RTX 3060 12GB, 4070, 5070, RX 6700 XT / 9060 XT',
    launcher: 'series-s.cmd',
    nvProfileMb: 2048,
    values: {
      resolution: '1920x1080',
      upscaler: 'dlss',
      upscaler_mode: 'quality',
      frame_generation: '2x',
      reflex: 'on',
      texture_detail: 'full',
    },
    note: 'Series S preset recommended (or Series X with stream_budget = 3000).',
  },
  {
    id: '8gb',
    label: '8–10 GB VRAM',
    vram: 'RTX 3070, 3080 10GB, 4060 Ti 8GB',
    launcher: 'series-s.cmd',
    nvProfileMb: 1024,
    values: {
      resolution: '1920x1080',
      upscaler: 'dlss',
      upscaler_mode: 'balanced',
      frame_generation: '2x',
      reflex: 'on',
      texture_detail: '1 level down',
    },
    note: 'Uses --mb 1024 shader heap and 1-level texture drop to avoid 5–10 min VRAM crashes.',
  },
  {
    id: '6gb',
    label: '6 GB VRAM (Tight)',
    vram: 'RTX 2060, 3060 Laptop, 4050 Laptop',
    launcher: 'series-s.cmd',
    nvProfileMb: 1024,
    values: {
      resolution: '1920x1080',
      upscaler: 'dlss',
      upscaler_mode: 'performance',
      frame_generation: 'off',
      reflex: 'on',
      texture_detail: '2 levels down',
    },
    note: 'Set stream_budget = 1500 and close browser overlays before launching.',
  },
];

const CHOICE_I18N_MAP: Record<string, string> = {
  off: 'menu.choice.off',
  on: 'menu.choice.on',
  auto: 'menu.choice.auto',
  low: 'menu.choice.low',
  medium: 'menu.choice.medium',
  high: 'menu.choice.high',
  ultra: 'menu.choice.ultra',
  quality: 'menu.choice.quality',
  balanced: 'menu.choice.balanced',
  performance: 'menu.choice.performance',
  'ultra performance': 'menu.choice.ultra_performance',
  boost: 'menu.choice.boost',
  full: 'menu.choice.full',
  '1 level down': 'menu.choice.1_level_down',
  '2 levels down': 'menu.choice.2_levels_down',
};

export const SettingsWorkbench: React.FC<Props> = ({
  catalog,
  english,
  activeLangTag,
  onSelectLanguage,
}) => {
  const [page, setPage] = useState<'Picture' | 'Untested'>('Picture');
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string>('upscaler');
  const [values, setValues] = useState<Record<string, string>>({});
  const [iniText, setIniText] = useState<string>(() => generateDefaultOptionsIni());
  const [warnings, setWarnings] = useState<ParsedIniWarning[]>([]);
  const [showRawIni, setShowRawIni] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);

  useEffect(() => {
    const updated = applyValuesToOptionsIni(iniText, {
      ...Object.fromEntries(SETTINGS.map((s) => [s.key, values[s.key] ?? 'default'])),
    });
    setIniText(updated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);

  const t = (key: string, fallback?: string) => translateKey(catalog, english, key, fallback);

  const localizeChoice = (choiceText: string): string => {
    if (choiceText === 'default') return t('menu.value.default', 'default');
    const mapped = CHOICE_I18N_MAP[choiceText];
    return mapped ? t(mapped, choiceText) : choiceText;
  };

  const localizeWhen = (s: SettingDef): string => {
    if (s.whenType === 'Now') return t('menu.effect.now', 'Takes effect at once.');
    if (s.whenType === 'Reset') {
      return t('menu.effect.reset', "Takes effect at once: the title makes its renderer's resources again.");
    }
    const reasonKey =
      s.key === 'resolution'
        ? t('setting.start_reason.resolution', s.whenReason ?? '')
        : s.whenReason ?? '';
    return formatI18nMessage(t('menu.effect.start', 'Takes effect at the next start ({0}).'), [reasonKey]);
  };

  const filteredSettings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SETTINGS.filter((s) => {
      if (s.page !== page) return false;
      if (!q) return true;
      const label = t(`setting.${s.key}.label`, s.label).toLowerCase();
      return (
        s.key.toLowerCase().includes(q) ||
        label.includes(q) ||
        (s.env?.toLowerCase().includes(q) ?? false)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, catalog]);

  const activeSetting = useMemo(
    () => SETTINGS.find((s) => s.key === selectedKey) ?? filteredSettings[0] ?? SETTINGS[0],
    [selectedKey, filteredSettings]
  );

  const handleSetValue = (key: string, val: string) => {
    setValues((prev) => {
      const next = { ...prev };
      if (val === 'default') {
        delete next[key];
      } else {
        next[key] = val;
      }
      return next;
    });
    if (key === 'language' && val !== 'default') {
      onSelectLanguage(val);
    }
  };

  const handleApplyPreset = (preset: VramPreset) => {
    setSelectedPreset(preset.id);
    setValues(preset.values);
  };

  const handleRawIniChange = (nextText: string) => {
    setIniText(nextText);
    const parsed = parseOptionsIni(nextText);
    setWarnings(parsed.warnings);
    const nonDefault: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed.values)) {
      if (v !== 'default') nonDefault[k] = v;
    }
    setValues(nonDefault);
  };

  const handleResetAll = () => {
    setSelectedPreset(null);
    setValues({});
    setWarnings([]);
    setIniText(generateDefaultOptionsIni());
  };

  const handleDownloadIni = () => {
    const blob = new Blob([iniText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'options.ini';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyIni = async () => {
    await navigator.clipboard.writeText(iniText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const activeOverridesCount = Object.keys(values).length;
  const activePresetObj = VRAM_PRESETS.find((p) => p.id === selectedPreset);

  return (
    <div className="space-y-6">
      {/* VRAM Hardware Advisor Strip */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Hardware & VRAM Preset Advisor (`series-s` vs `series-x`)
            </h2>
          </div>
          <span className="text-xs text-zinc-400">
            Active overrides: <strong className="text-emerald-400">{activeOverridesCount}</strong> / {SETTINGS.length}
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {VRAM_PRESETS.map((preset) => {
            const isSelected = selectedPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                className={`rounded-lg border p-3 text-left transition ${
                  isSelected
                    ? 'border-emerald-500/70 bg-emerald-500/10'
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700 hover:bg-zinc-900'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-100">{preset.label}</span>
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300">
                    {preset.launcher}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">{preset.vram}</p>
                <p className="mt-1.5 font-mono text-[11px] text-zinc-500">
                  nv-profile --mb {preset.nvProfileMb}
                </p>
              </button>
            );
          })}
        </div>

        {activePresetObj && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/20 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-200">
            <span>{activePresetObj.note}</span>
            <code className="rounded bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
              larp.exe nv-profile --mb {activePresetObj.nvProfileMb}
            </code>
          </div>
        )}
      </section>

      {/* Main F10 Menu + Inspector / Raw Editor */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: F10 Overlay Menu Emulator */}
        <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-950/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-emerald-400" />
              <span className="text-sm font-semibold text-zinc-100">
                {t('menu.title', 'Settings')} (F10 Overlay)
              </span>
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
                {activeLangTag}
              </span>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-zinc-900 p-1 border border-zinc-800">
              <button
                type="button"
                onClick={() => setPage('Picture')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  page === 'Picture'
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t('menu.page.picture', 'Picture')} ({SETTINGS.filter((s) => s.page === 'Picture').length})
              </button>
              <button
                type="button"
                onClick={() => setPage('Untested')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  page === 'Untested'
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t('menu.page.untested', 'Untested')} ({SETTINGS.filter((s) => s.page === 'Untested').length})
              </button>
            </div>
          </div>

          <div className="border-b border-zinc-800/80 px-4 py-2.5 flex items-center justify-between gap-3 bg-zinc-950/30">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by key, label, or LARP_* env var..."
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <p className="hidden sm:block text-[11px] text-zinc-500 max-w-xs truncate">
              {page === 'Picture'
                ? t('menu.page_about.picture', "Read in the title's code.")
                : t('menu.page_about.untested', 'Read by the title; their effect on this host is not known.')}
            </p>
          </div>

          <div className="max-h-[540px] divide-y divide-zinc-800/60 overflow-y-auto">
            {filteredSettings.map((s) => {
              const current = values[s.key] ?? 'default';
              const isSelected = activeSetting.key === s.key;
              const isModified = current !== 'default';
              const label = t(`setting.${s.key}.label`, s.label);
              return (
                <div
                  key={s.key}
                  onClick={() => setSelectedKey(s.key)}
                  className={`flex items-center justify-between gap-3 px-4 py-2.5 cursor-pointer transition ${
                    isSelected ? 'bg-emerald-500/10' : 'hover:bg-zinc-800/40'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-medium truncate ${
                          isModified ? 'text-emerald-300' : 'text-zinc-200'
                        }`}
                      >
                        {label}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-500">{s.key}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label={label}
                      value={current}
                      onChange={(e) => handleSetValue(s.key, e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      className={`rounded border px-2 py-1 text-xs font-mono focus:outline-none ${
                        isModified
                          ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-200'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300'
                      }`}
                    >
                      <option value="default">{localizeChoice('default')}</option>
                      {s.choices.map((ch) => (
                        <option key={ch.text} value={ch.text}>
                          {localizeChoice(ch.text)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
            {filteredSettings.length === 0 && (
              <div className="p-8 text-center text-xs text-zinc-500">
                No settings matched "{search}".
              </div>
            )}
          </div>
        </div>

        {/* Right: Setting Inspector + options.ini Generator */}
        <div className="lg:col-span-5 space-y-4">
          {/* Active Setting Details Card */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  {t(`setting.${activeSetting.key}.label`, activeSetting.label)}
                </h3>
                <p className="font-mono text-[11px] text-zinc-500">
                  key: {activeSetting.key}
                  {activeSetting.blockOffset !== undefined &&
                    ` · block+0x${activeSetting.blockOffset.toString(16)} (${activeSetting.fieldKind ?? 'Size'})`}
                </p>
              </div>
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                  activeSetting.whenType === 'Now'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : activeSetting.whenType === 'Reset'
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-sky-500/15 text-sky-300'
                }`}
              >
                {activeSetting.whenType === 'Now'
                  ? t('menu.when.now', 'now')
                  : activeSetting.whenType === 'Reset'
                  ? t('menu.when.reset', 'now, resets')
                  : t('menu.when.start', 'next start')}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-zinc-300">
              {t(`setting.${activeSetting.key}.about`, activeSetting.about)}
            </p>

            <div className="rounded-lg bg-zinc-950/80 border border-zinc-800/80 p-3 space-y-1.5 text-[11px]">
              <div className="text-zinc-400">
                <span className="text-zinc-500">Effect: </span>
                {localizeWhen(activeSetting)}
              </div>
              {activeSetting.env && (
                <div className="text-zinc-400">
                  <span className="text-zinc-500">Env override: </span>
                  <code className="font-mono text-emerald-300">{activeSetting.env}</code>
                </div>
              )}
              {activeSetting.layerDefault && (
                <div className="text-zinc-400">
                  <span className="text-zinc-500">Layer default: </span>
                  <span>{activeSetting.layerDefault}</span>
                </div>
              )}
            </div>
          </div>

          {/* options.ini Output / Editor */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <FileCode2 className="h-4 w-4 text-emerald-400" />
                <span className="font-mono text-xs font-semibold text-zinc-200">options.ini</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowRawIni((v) => !v)}
                  className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
                >
                  {showRawIni ? 'Compact View' : 'Edit Raw INI'}
                </button>
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={handleCopyIni}
                  className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadIni}
                  className="inline-flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400"
                >
                  <Download className="h-3 w-3" />
                  Download
                </button>
              </div>
            </div>

            {warnings.length > 0 && (
              <div className="border-b border-amber-500/30 bg-amber-950/30 p-3 space-y-1">
                {warnings.map((w, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-[11px] text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Line {w.line}: {w.message}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {showRawIni ? (
              <textarea
                value={iniText}
                onChange={(e) => handleRawIniChange(e.target.value)}
                spellCheck={false}
                className="h-80 w-full resize-y bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-200 focus:outline-none"
              />
            ) : (
              <pre className="h-80 overflow-auto bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                {Object.keys(values).length === 0
                  ? '; All settings are currently at `default`.\n; Click "Edit Raw INI" or "Download" for the full commented options.ini.'
                  : `[picture / active overrides]\n${Object.entries(values)
                      .map(([k, v]) => `${k} = ${v}`)
                      .join('\n')}`}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
