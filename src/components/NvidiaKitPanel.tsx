import React, { useEffect, useState } from 'react';
import { Check, Copy, Cpu, Download, FileCode2 } from 'lucide-react';

interface KitFileItem {
  id: string;
  group: string;
  relPath: string;
  sizeBytes: number;
}

export const NvidiaKitPanel: React.FC = () => {
  const [files, setFiles] = useState<KitFileItem[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [content, setContent] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/nvidia-kit')
      .then((r) => r.json())
      .then((data) => {
        const list = (data.files ?? []) as KitFileItem[];
        setFiles(list);
        if (list.length > 0) {
          setSelectedPath(list[0].relPath);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    fetch(`/api/nvidia-kit/file?path=${encodeURIComponent(selectedPath)}`)
      .then((r) => r.json())
      .then((data) => setContent(data.content ?? ''))
      .catch(() => setContent('// Failed to read file'));
  }, [selectedPath]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const fileName = selectedPath.split('/').pop() ?? 'file.txt';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <section className="lg:col-span-4 rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
        <div className="border-b border-zinc-800 bg-zinc-950/70 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              NVIDIA RTX C++20 & Script Kit
            </h2>
          </div>
          <span className="font-mono text-xs text-emerald-400">{files.length} files</span>
        </div>

        <div className="divide-y divide-zinc-800/60 max-h-[600px] overflow-y-auto">
          {files.map((item) => {
            const active = selectedPath === item.relPath;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedPath(item.relPath)}
                className={`w-full px-4 py-2.5 text-left transition ${
                  active ? 'bg-emerald-500/10' : 'hover:bg-zinc-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-zinc-100 truncate">{item.relPath}</span>
                  <span className="text-[11px] font-mono text-zinc-500">
                    {(item.sizeBytes / 1024).toFixed(1)} KiB
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] text-emerald-400/90">{item.group}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="lg:col-span-8 rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-emerald-400" />
            <span className="font-mono text-xs font-semibold text-zinc-200">
              {selectedPath || 'Select a file'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <Download className="h-3 w-3" />
              Download
            </button>
          </div>
        </div>

        <pre className="h-[580px] overflow-auto bg-zinc-950 p-4 font-mono text-[11px] leading-relaxed text-zinc-200">
          {content}
        </pre>
      </section>
    </div>
  );
};
