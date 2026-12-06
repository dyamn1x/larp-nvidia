import React, { useState } from 'react';
import { Binary, FileUp, FlaskConical, ChevronDown, ChevronRight } from 'lucide-react';
import { PeImageInfo } from '../shared/peParser';

export const PeInspectorPanel: React.FC = () => {
  const [info, setInfo] = useState<PeImageInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [expandedDlls, setExpandedDlls] = useState<Record<string, boolean>>({});
  const [showExports, setShowExports] = useState(false);

  const inspectFile = async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch(`/api/inspect/raw?name=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: buf,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to parse PE image');
      setInfo(json as PeImageInfo);
      setExpandedDlls({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse PE image');
    } finally {
      setLoading(false);
    }
  };

  const loadSample = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/inspect/sample', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to load sample');
      setInfo(json as PeImageInfo);
      setExpandedDlls({ 'd3d12_xs.dll': true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sample');
    } finally {
      setLoading(false);
    }
  };

  const toggleDll = (dll: string) => {
    setExpandedDlls((prev) => ({ ...prev, [dll]: !prev[dll] }));
  };

  const totalImports = info?.imports.reduce((acc, m) => acc + m.entries.length, 0) ?? 0;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Binary className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                PE32 / PE32+ Binary Inspector (`larp inspect`)
              </h2>
              <p className="text-xs text-zinc-400">
                Parses headers, sections, imports, delay-imports, exports, CodeView PDB, and TLS callbacks.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadSample}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
            >
              <FlaskConical className="h-3.5 w-3.5 text-emerald-400" />
              Inspect Sample Xbox PE32+
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400">
              <FileUp className="h-3.5 w-3.5" />
              Upload .exe / .dll
              <input
                type="file"
                accept=".exe,.dll,.asi,.sys"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void inspectFile(f);
                }}
              />
            </label>
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}
      </section>

      {info ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Header Metadata */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Image Summary
              </h3>
              <dl className="grid grid-cols-3 gap-y-2 text-xs font-mono">
                <dt className="text-zinc-500">file</dt>
                <dd className="col-span-2 text-zinc-100 break-all">{info.fileName}</dd>

                <dt className="text-zinc-500">sha256</dt>
                <dd className="col-span-2 text-emerald-300 break-all text-[11px]">{info.sha256}</dd>

                <dt className="text-zinc-500">kind</dt>
                <dd className="col-span-2 text-zinc-200">
                  {info.kind} ({info.machineName})
                </dd>

                <dt className="text-zinc-500">subsystem</dt>
                <dd className="col-span-2 text-zinc-200">
                  {info.subsystem} ({info.subsystemName})
                </dd>

                <dt className="text-zinc-500">image base</dt>
                <dd className="col-span-2 text-zinc-200">
                  {info.imageBase} · size 0x{info.sizeOfImage.toString(16)}
                </dd>

                <dt className="text-zinc-500">entry rva</dt>
                <dd className="col-span-2 text-zinc-200">0x{info.entryRva.toString(16)}</dd>

                <dt className="text-zinc-500">stack</dt>
                <dd className="col-span-2 text-zinc-200">
                  reserve {info.stackReserve} · commit {info.stackCommit}
                </dd>

                <dt className="text-zinc-500">dll flags</dt>
                <dd className="col-span-2 text-zinc-200">
                  0x{info.dllCharacteristics.toString(16).padStart(4, '0')}
                  {info.dllFlags.length > 0 && ` (${info.dllFlags.join(', ')})`}
                </dd>

                <dt className="text-zinc-500">tables</dt>
                <dd className="col-span-2 text-zinc-300">
                  reloc: {info.hasRelocations ? 'yes' : 'no'} · exc: {info.hasExceptionTable ? 'yes' : 'no'} · loadcfg:{' '}
                  {info.hasLoadConfig ? 'yes' : 'no'}
                </dd>

                {info.codeview && (
                  <>
                    <dt className="text-zinc-500">pdb</dt>
                    <dd className="col-span-2 text-zinc-200 break-all">
                      {info.codeview.pdbPath} (key {info.codeview.symbolKey})
                    </dd>
                  </>
                )}

                {info.tls && (
                  <>
                    <dt className="text-zinc-500">tls</dt>
                    <dd className="col-span-2 text-zinc-200">
                      {info.tls.callbackRvas.length} callback(s)
                    </dd>
                  </>
                )}
              </dl>
            </div>

            {/* Sections */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
              <div className="border-b border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Sections ({info.sections.length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-[11px]">
                  <thead className="border-b border-zinc-800 text-zinc-500">
                    <tr>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">RVA</th>
                      <th className="px-3 py-2">VSize</th>
                      <th className="px-3 py-2">Raw</th>
                      <th className="px-3 py-2">Flags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                    {info.sections.map((s, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-1.5 text-emerald-300">{s.name || '(unnamed)'}</td>
                        <td className="px-3 py-1.5">0x{s.rva.toString(16).padStart(8, '0')}</td>
                        <td className="px-3 py-1.5">0x{s.virtualSize.toString(16)}</td>
                        <td className="px-3 py-1.5">0x{s.fileSize.toString(16)}</td>
                        <td className="px-3 py-1.5">0x{s.characteristics.toString(16).padStart(8, '0')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Imports & Exports */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Imports ({totalImports} functions from {info.imports.length} DLLs)
                </h3>
              </div>
              <div className="max-h-96 divide-y divide-zinc-800/60 overflow-y-auto">
                {info.imports.map((mod) => {
                  const isOpen = !!expandedDlls[mod.dll];
                  return (
                    <div key={mod.dll}>
                      <button
                        type="button"
                        onClick={() => toggleDll(mod.dll)}
                        className="flex w-full items-center justify-between px-4 py-2 text-left font-mono text-xs hover:bg-zinc-800/40"
                      >
                        <span className="flex items-center gap-2 text-zinc-200">
                          {isOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
                          )}
                          {mod.dll}
                        </span>
                        <span className="text-emerald-300">{mod.entries.length}</span>
                      </button>
                      {isOpen && (
                        <div className="border-t border-zinc-800/50 bg-zinc-950/70 px-8 py-2 font-mono text-[11px] text-zinc-400 space-y-1">
                          {mod.entries.map((e, i) => (
                            <div key={i} className="flex items-center justify-between">
                              <span className="text-zinc-200">{e.symbol}</span>
                              <span className="text-zinc-500">iat 0x{e.iatSlotRva.toString(16)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {info.imports.length === 0 && (
                  <div className="p-6 text-center text-xs text-zinc-500">No import directory found.</div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Exports ({info.exports.length})
                </h3>
                {info.exports.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowExports((v) => !v)}
                    className="text-xs text-emerald-400 hover:underline"
                  >
                    {showExports ? 'Hide list' : 'Show list'}
                  </button>
                )}
              </div>
              {showExports && (
                <div className="max-h-72 overflow-y-auto p-3 font-mono text-[11px] space-y-1 text-zinc-300">
                  {info.exports.map((e, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2">
                      <span>
                        <span className="text-zinc-500 mr-2">#{e.ordinal}</span>
                        {e.name ?? '(by ordinal)'}
                      </span>
                      <span className="text-emerald-300">
                        {e.forward ? `-> ${e.forward}` : e.rva !== null ? `0x${e.rva.toString(16)}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center text-xs text-zinc-500">
          Upload a Windows x64 PE file (`.exe` / `.dll` / `.asi`) or click{' '}
          <span className="text-zinc-300">Inspect Sample Xbox PE32+</span> to run `larp inspect` directly in the workbench.
        </div>
      )}
    </div>
  );
};
