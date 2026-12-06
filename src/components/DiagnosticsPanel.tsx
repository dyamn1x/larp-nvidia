import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ShieldAlert, Stethoscope, Wrench } from 'lucide-react';
import {
  CRASH_OFFSET_CATALOG,
  DiagnosisMatch,
  EXIT_CODE_CATALOG,
  analyzeDiagnosticInput,
} from '../shared/diagnostics';

const SAMPLE_LOGS: Array<{ label: string; text: string }> = [
  {
    label: 'NVIDIA 0x887A0005 Device Lost',
    text: `Process exited with code -2005270523 (0x887A0005)\n[advisor] NVIDIA shader heap is at default 512 MiB\nPath: C:\\Users\\AlexMercer\\AppData\\Local\\larp\\logs\\play.log`,
  },
  {
    label: 'Missing ttdb_graphics.ttpf (+0x3e42541)',
    text: `larp: unhandled exception 0x80000003 at larp-image-b99f876b74d4a77f.dll+0x3e42541\nGame dir: C:\\Users\\JohnDoe\\Games\\ScarlettTitle`,
  },
  {
    label: 'AMD amdxc64 Shader Crash (-1073741819)',
    text: `Exit code -1073741819 (0xC0000005) inside amdxc64.dll while compiling shader cad3ecfdcdcf2a7d`,
  },
  {
    label: 'Laptop iGPU WaterTarget (-1073740791)',
    text: `Exit -1073740791: WaterTarget: no host copy of the texture; stopping`,
  },
];

export const DiagnosticsPanel: React.FC = () => {
  const [input, setInput] = useState(SAMPLE_LOGS[0].text);
  const [result, setResult] = useState<{
    matches: DiagnosisMatch[];
    sanitizedLog: string;
    detectedUsernames: string[];
  }>(() => analyzeDiagnosticInput(SAMPLE_LOGS[0].text));
  const [stubMessage, setStubMessage] = useState<string | null>(null);

  const runDiagnosis = async (text: string) => {
    setInput(text);
    try {
      const res = await fetch('/api/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: text }),
      });
      const json = await res.json();
      setResult(json);
    } catch {
      setResult(analyzeDiagnosticInput(text));
    }
  };

  const testRuntimeStub = async (endpoint: '/api/runtime/execute' | '/api/runtime/nv-profile') => {
    const res = await fetch(endpoint, { method: 'POST' });
    const json = await res.json();
    setStubMessage(`HTTP ${res.status}: ${json.error}`);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Log / Exit Code Input + Sanitizer */}
        <section className="lg:col-span-6 space-y-4">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-semibold text-zinc-100">
                  Crash Offset & Exit Code Analyzer (`crashes.log` / `zip-logs`)
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_LOGS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => void runDiagnosis(s.text)}
                  className="rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-emerald-500/60 hover:text-emerald-300"
                >
                  {s.label}
                </button>
              ))}
            </div>

            <textarea
              value={input}
              onChange={(e) => void runDiagnosis(e.target.value)}
              rows={6}
              placeholder="Paste exit code (-2005270523, 0x887A0005), +0x3e42541 offset, or crashes.log / play.log lines..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
            />

            <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-zinc-300">
                  `larp zip-logs` Privacy Sanitizer Preview
                </span>
                <span className="text-emerald-400">
                  {result.detectedUsernames.length > 0
                    ? `Stripped ${result.detectedUsernames.length} Windows username(s)`
                    : 'No C:\\Users\\<name> paths detected'}
                </span>
              </div>
              <pre className="overflow-x-auto font-mono text-[11px] text-zinc-400 whitespace-pre-wrap">
                {result.sanitizedLog || '(empty)'}
              </pre>
            </div>
          </div>

          {/* Windows-Only Runtime Stub Notice */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-amber-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Native Windows Subsystems (Stubbed in Linux Web Container)
              </h3>
            </div>
            <p className="text-xs text-zinc-400">
              `larp run --execute` (Win32 PE loader, D3D12, DirectStorage, DualSense HID) and `larp nv-profile` (NVAPI) require Windows 10/11 x64 and a DXR GPU.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void testRuntimeStub('/api/runtime/execute')}
                className="rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] font-mono text-zinc-300 hover:bg-zinc-800"
              >
                POST /api/runtime/execute
              </button>
              <button
                type="button"
                onClick={() => void testRuntimeStub('/api/runtime/nv-profile')}
                className="rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] font-mono text-zinc-300 hover:bg-zinc-800"
              >
                POST /api/runtime/nv-profile
              </button>
            </div>
            {stubMessage && (
              <div className="rounded border border-amber-500/30 bg-amber-950/20 px-3 py-2 font-mono text-[11px] text-amber-200">
                {stubMessage}
              </div>
            )}
          </div>
        </section>

        {/* Right: Matched Diagnoses & Reference Tables */}
        <section className="lg:col-span-6 space-y-4">
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Diagnosis Results ({result.matches.length})
            </h3>
            {result.matches.length === 0 ? (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 text-center text-xs text-zinc-400">
                <CheckCircle2 className="mx-auto mb-2 h-5 w-5 text-zinc-500" />
                No known exit code or `+0x...` crash offset matched in the pasted text.
              </div>
            ) : (
              result.matches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-rose-500/30 bg-rose-950/15 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
                      <h4 className="text-sm font-semibold text-zinc-100">{m.title}</h4>
                    </div>
                    <span className="rounded bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-rose-300">
                      {m.code}
                      {m.hexCode ? ` / ${m.hexCode}` : ''}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-300">{m.cause}</p>
                  <ul className="space-y-1 text-xs text-emerald-300">
                    {m.steps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>

          {/* Quick Reference Lookup */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
            <div className="border-b border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Known Exit Codes & Crash Offsets
              </h3>
            </div>
            <div className="divide-y divide-zinc-800/60 max-h-80 overflow-y-auto">
              {[...EXIT_CODE_CATALOG, ...CRASH_OFFSET_CATALOG].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void runDiagnosis(`${item.code} ${item.hexCode ?? ''}`)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-xs hover:bg-zinc-800/40"
                >
                  <span className="font-mono text-emerald-300">
                    {item.code}
                    {item.hexCode ? ` (${item.hexCode})` : ''}
                  </span>
                  <span className="text-zinc-300 truncate">{item.title}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
