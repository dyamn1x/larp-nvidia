import React, { useEffect, useMemo, useState } from 'react';
import { Binary, Cpu, Globe, Keyboard, SlidersHorizontal, Sparkles, Stethoscope } from 'lucide-react';
import { LocaleCatalog } from './shared/i18n';
import { SettingsWorkbench } from './components/SettingsWorkbench';
import { InputAndEnvPanel } from './components/InputAndEnvPanel';
import { PeInspectorPanel } from './components/PeInspectorPanel';
import { ShaderExplorerPanel } from './components/ShaderExplorerPanel';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { NvidiaKitPanel } from './components/NvidiaKitPanel';

type TabId = 'settings' | 'input' | 'inspect' | 'shaders' | 'diagnose' | 'nvidia-kit';

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'settings', label: 'F10 Settings & options.ini', icon: SlidersHorizontal },
  { id: 'input', label: 'Input & launch.ps1', icon: Keyboard },
  { id: 'nvidia-kit', label: 'NVIDIA C++ & Scripts', icon: Cpu },
  { id: 'inspect', label: 'PE Inspector', icon: Binary },
  { id: 'shaders', label: 'Replacement Shaders', icon: Sparkles },
  { id: 'diagnose', label: 'Crash Diagnostics', icon: Stethoscope },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('settings');
  const [catalogs, setCatalogs] = useState<LocaleCatalog[]>([]);
  const [langTag, setLangTag] = useState<string>('en');

  useEffect(() => {
    fetch('/api/locales')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.catalogs)) {
          setCatalogs(data.catalogs);
        }
      })
      .catch(() => {});
  }, []);

  const englishCatalog = useMemo(
    () => catalogs.find((c) => c.tag === 'en') ?? catalogs[0],
    [catalogs]
  );

  const activeCatalog = useMemo(
    () => catalogs.find((c) => c.tag === langTag) ?? englishCatalog,
    [catalogs, langTag, englishCatalog]
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-zinc-800 bg-zinc-950/90 backdrop-blur sticky top-0 z-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/10 font-mono text-sm font-bold text-emerald-400">
              L
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-zinc-100">
                larp Runtime Workbench
              </h1>
              <p className="text-xs text-zinc-400">
                Community Enhanced Fork · Configurator, PE Inspector, Shader Explorer & Crash Diagnostics
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-zinc-400" />
            <select
              aria-label="Interface Language"
              value={langTag}
              onChange={(e) => setLangTag(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
            >
              {catalogs.length === 0 ? (
                <option value="en">English (en)</option>
              ) : (
                catalogs.map((loc) => (
                  <option key={loc.tag} value={loc.tag}>
                    {loc.name} ({loc.tag})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex gap-1 overflow-x-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-medium transition ${
                  active
                    ? 'border-emerald-400 text-emerald-300'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-6">
        {activeTab === 'settings' && (
          <SettingsWorkbench
            catalog={activeCatalog}
            english={englishCatalog}
            activeLangTag={langTag}
            onSelectLanguage={setLangTag}
          />
        )}
        {activeTab === 'input' && <InputAndEnvPanel />}
        {activeTab === 'nvidia-kit' && <NvidiaKitPanel />}
        {activeTab === 'inspect' && <PeInspectorPanel />}
        {activeTab === 'shaders' && <ShaderExplorerPanel />}
        {activeTab === 'diagnose' && <DiagnosticsPanel />}
      </main>
    </div>
  );
}
