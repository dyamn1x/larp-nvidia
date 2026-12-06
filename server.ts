import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { LocaleCatalog } from './src/shared/i18n';
import {
  applyValuesToOptionsIni,
  generateDefaultOptionsIni,
  parseOptionsIni,
} from './src/shared/settings';
import { buildSamplePe64Binary, parsePeImage } from './src/shared/peParser';
import { analyzeDiagnosticInput } from './src/shared/diagnostics';

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10);
const HOST = '0.0.0.0';
const ROOT_DIR = process.cwd();
const LOCALES_DIR = path.join(ROOT_DIR, 'locales');
const SHADERS_DIR = path.join(ROOT_DIR, 'shaders', 'replace');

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

async function loadAllLocales(): Promise<LocaleCatalog[]> {
  try {
    const entries = await fs.readdir(LOCALES_DIR);
    const catalogs: LocaleCatalog[] = [];
    for (const file of entries.sort()) {
      if (!file.endsWith('.json')) continue;
      const raw = await fs.readFile(path.join(LOCALES_DIR, file), 'utf-8');
      const parsed = JSON.parse(raw) as LocaleCatalog;
      catalogs.push(parsed);
    }
    return catalogs;
  } catch {
    return [];
  }
}

function parseViewsContent(text: string): { views: ParsedViewDecl[]; heap: boolean } {
  const views: ParsedViewDecl[] = [];
  let heap = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split('#')[0]?.trim() ?? '';
    if (!line) continue;
    if (line === 'heap') {
      heap = true;
      continue;
    }
    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const k = Number.parseInt(parts[0], 10);
      const slot = Number.parseInt(parts[1], 10);
      const dword = Number.parseInt(parts[2], 10);
      const positions = parts[3] === 'positions';
      if (!Number.isNaN(k) && !Number.isNaN(slot) && !Number.isNaN(dword)) {
        views.push({ k, slot, dword, positions });
      }
    }
  }
  return { views, heap };
}

function parseInterfaceContent(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.split('#')[0]?.trim() ?? '')
    .filter(Boolean);
}

async function scanShaderReplacements(): Promise<{
  shaders: ShaderEntry[];
  includes: Array<{ file: string; sizeBytes: number }>;
}> {
  const files = await fs.readdir(SHADERS_DIR);
  const fileSet = new Set(files);
  const shaders: ShaderEntry[] = [];
  const includes: Array<{ file: string; sizeBytes: number }> = [];

  for (const file of files.sort()) {
    if (file.endsWith('.hlsli')) {
      const stat = await fs.stat(path.join(SHADERS_DIR, file));
      includes.push({ file, sizeBytes: stat.size });
      continue;
    }
    const match = /^([0-9a-f]{16})\.(compute|pixel|vertex|mesh)\.hlsl$/.exec(file);
    if (!match) continue;
    const [, hash, stage] = match;
    const stem = `${hash}.${stage}`;
    const viewsFile = fileSet.has(`${stem}.views`) ? `${stem}.views` : null;
    const interfaceFile = fileSet.has(`${stem}.interface`) ? `${stem}.interface` : null;

    const hlslPath = path.join(SHADERS_DIR, file);
    const [stat, headRaw] = await Promise.all([
      fs.stat(hlslPath),
      fs.readFile(hlslPath, 'utf-8').then((s) => s.slice(0, 600)),
    ]);

    const firstCommentLine =
      headRaw
        .split(/\r?\n/)
        .find((l) => l.trim().startsWith('//'))
        ?.replace(/^\/\/\s*/, '')
        .trim() ?? '';

    let views: ParsedViewDecl[] = [];
    let usesHeapStructures = false;
    if (viewsFile) {
      const vRaw = await fs.readFile(path.join(SHADERS_DIR, viewsFile), 'utf-8');
      const parsed = parseViewsContent(vRaw);
      views = parsed.views;
      usesHeapStructures = parsed.heap;
    }

    let interfaceLines: string[] = [];
    if (interfaceFile) {
      const iRaw = await fs.readFile(path.join(SHADERS_DIR, interfaceFile), 'utf-8');
      interfaceLines = parseInterfaceContent(iRaw);
    }

    shaders.push({
      id: stem,
      hash,
      stage,
      hlslFile: file,
      sizeBytes: stat.size,
      viewsFile,
      interfaceFile,
      views,
      usesHeapStructures,
      interfaceLines,
      summaryComment: firstCommentLine,
    });
  }

  return { shaders, includes };
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '10mb' }));
  app.use('/api/inspect/raw', express.raw({ type: 'application/octet-stream', limit: '50mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      runtime: 'node-22',
      platformNote: 'Linux container: Windows D3D12/NVAPI execution is stubbed; tools & configs active.',
    });
  });

  app.get('/api/locales', async (_req, res) => {
    const catalogs = await loadAllLocales();
    res.json({ catalogs });
  });

  app.get('/api/shaders', async (_req, res) => {
    try {
      const data = await scanShaderReplacements();
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to scan shaders' });
    }
  });

  app.get('/api/shaders/:filename', async (req, res) => {
    const base = path.basename(req.params.filename);
    if (!base || base !== req.params.filename) {
      return res.status(400).json({ error: 'Invalid filename' });
    }
    try {
      const target = path.join(SHADERS_DIR, base);
      const content = await fs.readFile(target, 'utf-8');
      return res.json({ filename: base, content });
    } catch {
      return res.status(404).json({ error: 'Shader file not found' });
    }
  });

  app.get('/api/options/default', (_req, res) => {
    res.json({ text: generateDefaultOptionsIni() });
  });

  app.post('/api/options/parse', (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    res.json(parseOptionsIni(text));
  });

  app.post('/api/options/generate', (req, res) => {
    const baseText = typeof req.body?.baseText === 'string' ? req.body.baseText : '';
    const values =
      req.body?.values && typeof req.body.values === 'object' ? (req.body.values as Record<string, string>) : {};
    res.json({ text: applyValuesToOptionsIni(baseText, values) });
  });

  app.post('/api/inspect/sample', async (_req, res) => {
    try {
      const sample = buildSamplePe64Binary();
      const info = await parsePeImage(sample, 'sample_scarlett_title.exe');
      res.json(info);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Sample parse failed' });
    }
  });

  app.post('/api/inspect/raw', async (req, res) => {
    try {
      const fileName = typeof req.query.name === 'string' && req.query.name ? req.query.name : 'uploaded.exe';
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Empty PE binary payload' });
      }
      const info = await parsePeImage(new Uint8Array(req.body), fileName);
      return res.json(info);
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid PE image' });
    }
  });

  app.post('/api/diagnose', (req, res) => {
    const input = typeof req.body?.input === 'string' ? req.body.input : '';
    res.json(analyzeDiagnosticInput(input));
  });

  app.get('/api/nvidia-kit', async (_req, res) => {
    const kitDirs: Array<{ group: string; base: string }> = [
      { group: 'C++ / CMake', base: path.join(ROOT_DIR, 'native', 'nvidia') },
      { group: 'Scripts & Presets', base: path.join(ROOT_DIR, 'scripts', 'nvidia') },
    ];
    const items: Array<{ id: string; group: string; relPath: string; sizeBytes: number }> = [];

    const walk = async (group: string, rootBase: string, dir: string) => {
      const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(group, rootBase, full);
        } else {
          const stat = await fs.stat(full);
          const relFromRepo = path.relative(ROOT_DIR, full).replace(/\\/g, '/');
          items.push({
            id: relFromRepo,
            group,
            relPath: relFromRepo,
            sizeBytes: stat.size,
          });
        }
      }
    };

    for (const k of kitDirs) {
      await walk(k.group, k.base, k.base);
    }
    res.json({ files: items });
  });

  app.get('/api/nvidia-kit/file', async (req, res) => {
    const rel = typeof req.query.path === 'string' ? req.query.path : '';
    const normalized = path.posix.normalize(rel).replace(/^\/+/, '');
    if (
      !normalized ||
      normalized.includes('..') ||
      (!normalized.startsWith('native/nvidia/') && !normalized.startsWith('scripts/nvidia/'))
    ) {
      return res.status(400).json({ error: 'Invalid kit file path' });
    }
    try {
      const content = await fs.readFile(path.join(ROOT_DIR, normalized), 'utf-8');
      return res.json({ path: normalized, content });
    } catch {
      return res.status(404).json({ error: 'Kit file not found' });
    }
  });

  // Stubbed Windows-only runtime endpoints (per migration policy for non-portable native execution)
  app.post('/api/runtime/execute', (_req, res) => {
    res.status(501).json({
      error: 'Not yet migrated: Windows D3D12 / Win32 PE execution (larp-loader, larp-gpu, larp-hle) requires a Windows 10/11 x64 host with a DXR-capable GPU.',
    });
  });

  app.post('/api/runtime/nv-profile', (_req, res) => {
    res.status(501).json({
      error: 'Not yet migrated: NVAPI driver profile 0x001ABC0F modification requires Windows NVIDIA drivers and Administrator privileges.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Larp Runtime Workbench listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
