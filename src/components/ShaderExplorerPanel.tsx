import React, { useEffect, useMemo, useState } from 'react';
import { Code2, Layers, Search, Sparkles } from 'lucide-react';

interface ParsedViewDecl {
  k: number;
  slot: number;
  dword: number;
  positions: boolean;
}

interface ShaderEntry {
  id: string;
  hash: string;
  stage: string;
  hlslFile: string;
  sizeBytes: number;
  viewsFile: string | null;
  interfaceFile: string | null;
  views: ParsedViewDecl[];
  usesHeapStructures: boolean;
  interfaceLines: string[];
  summaryComment: string;
}

export const ShaderExplorerPanel: React.FC = () => {
  const [shaders, setShaders] = useState<ShaderEntry[]>([]);
  const [includes, setIncludes] = useState<Array<{ file: string; sizeBytes: number }>>([]);
  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<'all' | 'views' | 'interface' | 'positions'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string>('');
  const [loadingContent, setLoadingContent] = useState(false);

  useEffect(() => {
    fetch('/api/shaders')
      .then((r) => r.json())
      .then((data) => {
        const list = (data.shaders ?? []) as ShaderEntry[];
        setShaders(list);
        setIncludes(data.includes ?? []);
        if (list.length > 0) {
          setSelectedId(list[0].id);
          setActiveFile(list[0].hlslFile);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeFile) return;
    setLoadingContent(true);
    fetch(`/api/shaders/${encodeURIComponent(activeFile)}`)
      .then((r) => r.json())
      .then((data) => setFileContent(data.content ?? ''))
      .catch(() => setFileContent('// Failed to load shader source'))
      .finally(() => setLoadingContent(false));
  }, [activeFile]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shaders.filter((s) => {
      if (filterKind === 'views' && !s.viewsFile) return false;
      if (filterKind === 'interface' && !s.interfaceFile) return false;
      if (filterKind === 'positions' && !s.views.some((v) => v.positions)) return false;
      if (!q) return true;
      return (
        s.hash.includes(q) ||
        s.stage.includes(q) ||
        s.summaryComment.toLowerCase().includes(q)
      );
    });
  }, [shaders, search, filterKind]);

  const selected = useMemo(
    () => shaders.find((s) => s.id === selectedId) ?? filtered[0] ?? null,
    [shaders, selectedId, filtered]
  );

  const selectShader = (s: ShaderEntry) => {
    setSelectedId(s.id);
    setActiveFile(s.hlslFile);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left List */}
      <div className="lg:col-span-5 rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
        <div className="border-b border-zinc-800 bg-zinc-950/70 px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-zinc-100">
                Replacement Shaders (`shaders/replace/`)
              </h2>
            </div>
            <span className="font-mono text-xs text-emerald-400">{shaders.length} programs</span>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 16-char hash, stage, or comment..."
              className="w-full rounded-md border border-zinc-800 bg-zinc-950 pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['views', 'With .views (RT)'],
                ['positions', 'Triangle Positions'],
                ['interface', 'With .interface'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilterKind(id)}
                className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                  filterKind === id
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[540px] divide-y divide-zinc-800/60 overflow-y-auto">
          {filtered.map((s) => {
            const isSel = selected?.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => selectShader(s)}
                className={`w-full px-4 py-2.5 text-left transition ${
                  isSel ? 'bg-emerald-500/10' : 'hover:bg-zinc-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-zinc-100">
                    {s.hash}
                    <span className="ml-1.5 text-emerald-400">.{s.stage}</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {s.viewsFile && (
                      <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                        .views
                      </span>
                    )}
                    {s.interfaceFile && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                        .interface
                      </span>
                    )}
                  </div>
                </div>
                {s.summaryComment && (
                  <p className="mt-1 truncate text-[11px] text-zinc-400">{s.summaryComment}</p>
                )}
              </button>
            );
          })}
        </div>

        {includes.length > 0 && (
          <div className="border-t border-zinc-800 bg-zinc-950/60 px-4 py-2 flex items-center justify-between text-[11px]">
            <span className="text-zinc-500">Shared headers:</span>
            <div className="flex gap-2">
              {includes.map((inc) => (
                <button
                  key={inc.file}
                  type="button"
                  onClick={() => setActiveFile(inc.file)}
                  className="font-mono text-emerald-400 hover:underline"
                >
                  {inc.file}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right Details + Code Viewer */}
      <div className="lg:col-span-7 space-y-4">
        {selected && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-emerald-400" />
                <span className="font-mono text-sm font-semibold text-zinc-100">
                  {selected.hash}.{selected.stage}
                </span>
              </div>
              <span className="font-mono text-xs text-zinc-400">
                {(selected.sizeBytes / 1024).toFixed(1)} KiB HLSL
              </span>
            </div>

            {(selected.views.length > 0 || selected.usesHeapStructures || selected.interfaceLines.length > 0) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {(selected.views.length > 0 || selected.usesHeapStructures) && (
                  <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 space-y-1.5">
                    <div className="text-[11px] font-semibold text-sky-300">
                      Structure Views (`.views`)
                    </div>
                    {selected.views.map((v, i) => (
                      <div key={i} className="font-mono text-[11px] text-zinc-300">
                        t{248 + v.k} space1 ← root param {v.slot}, dword {v.dword}
                        {v.positions && (
                          <span className="ml-1.5 text-emerald-400">+positions (u{248 + v.k}, u254)</span>
                        )}
                      </div>
                    ))}
                    {selected.usesHeapStructures && (
                      <div className="font-mono text-[11px] text-amber-300">
                        heap: traces structures from ResourceDescriptorHeap[]
                      </div>
                    )}
                  </div>
                )}

                {selected.interfaceLines.length > 0 && (
                  <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 space-y-1">
                    <div className="text-[11px] font-semibold text-amber-300">
                      Console Interface (`.interface`)
                    </div>
                    {selected.interfaceLines.map((line, i) => (
                      <div key={i} className="font-mono text-[11px] text-zinc-300 truncate">
                        {line}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveFile(selected.hlslFile)}
                className={`rounded px-2.5 py-1 font-mono text-xs ${
                  activeFile === selected.hlslFile
                    ? 'bg-emerald-500 text-zinc-950 font-semibold'
                    : 'border border-zinc-700 bg-zinc-950 text-zinc-300'
                }`}
              >
                {selected.hlslFile}
              </button>
              {selected.viewsFile && (
                <button
                  type="button"
                  onClick={() => setActiveFile(selected.viewsFile)}
                  className={`rounded px-2.5 py-1 font-mono text-xs ${
                    activeFile === selected.viewsFile
                      ? 'bg-emerald-500 text-zinc-950 font-semibold'
                      : 'border border-zinc-700 bg-zinc-950 text-zinc-300'
                  }`}
                >
                  {selected.viewsFile}
                </button>
              )}
              {selected.interfaceFile && (
                <button
                  type="button"
                  onClick={() => setActiveFile(selected.interfaceFile)}
                  className={`rounded px-2.5 py-1 font-mono text-xs ${
                    activeFile === selected.interfaceFile
                      ? 'bg-emerald-500 text-zinc-950 font-semibold'
                      : 'border border-zinc-700 bg-zinc-950 text-zinc-300'
                  }`}
                >
                  {selected.interfaceFile}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-emerald-400" />
              <span className="font-mono text-xs text-zinc-200">{activeFile ?? 'Select a file'}</span>
            </div>
          </div>
          <pre className="h-[460px] overflow-auto bg-zinc-950 p-4 font-mono text-[11px] leading-relaxed text-zinc-200">
            {loadingContent ? '// Loading...' : fileContent}
          </pre>
        </div>
      </div>
    </div>
  );
};
