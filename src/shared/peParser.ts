// Ported from crates/larp-pe/src/image.rs and apps/larp/src/inspect.rs

export interface PeSectionInfo {
  name: string;
  rva: number;
  virtualSize: number;
  fileOffset: number;
  fileSize: number;
  characteristics: number;
}

export interface PeImportEntry {
  symbol: string;
  iatSlotRva: number;
}

export interface PeImportModule {
  dll: string;
  entries: PeImportEntry[];
}

export interface PeExportInfo {
  name: string | null;
  ordinal: number;
  rva: number | null;
  forward: string | null;
}

export interface PeTlsInfo {
  directoryRva: number;
  callbacksVa: string;
  callbackRvas: number[];
}

export interface PeCodeViewInfo {
  pdbPath: string;
  symbolKey: string;
  age: number;
}

export interface PeImageInfo {
  fileName: string;
  byteLength: number;
  sha256: string;
  isPe64: boolean;
  machine: number;
  machineName: string;
  kind: 'exe' | 'dll';
  subsystem: number;
  subsystemName: string;
  timestamp: number;
  dllCharacteristics: number;
  dllFlags: string[];
  imageBase: string;
  sizeOfImage: number;
  entryRva: number;
  stackReserve: string;
  stackCommit: string;
  hasRelocations: boolean;
  hasExceptionTable: boolean;
  hasLoadConfig: boolean;
  tls: PeTlsInfo | null;
  codeview: PeCodeViewInfo | null;
  sections: PeSectionInfo[];
  imports: PeImportModule[];
  delayImports: PeImportModule[];
  exports: PeExportInfo[];
}

const SUBSYSTEM_NAMES: Record<number, string> = {
  2: 'windows-gui',
  3: 'windows-cui',
  15: 'xbox',
  17: 'xbox-code-catalog',
};

const DLL_FLAG_NAMES: Array<[number, string]> = [
  [0x0020, 'high-entropy-va'],
  [0x0040, 'dynamic-base'],
  [0x0080, 'force-integrity'],
  [0x0100, 'nx'],
  [0x1000, 'appcontainer'],
  [0x4000, 'cfg'],
];

function readCString(bytes: Uint8Array, offset: number, maxLen = 512): string {
  if (offset < 0 || offset >= bytes.length) return '';
  let end = offset;
  const limit = Math.min(bytes.length, offset + maxLen);
  while (end < limit && bytes[end] !== 0) {
    end++;
  }
  return new TextDecoder().decode(bytes.subarray(offset, end));
}

function rvaToFileOffset(sections: PeSectionInfo[], rva: number): number | null {
  for (const s of sections) {
    if (rva < s.rva) continue;
    const delta = rva - s.rva;
    const backed = s.virtualSize === 0 ? s.fileSize : Math.min(s.virtualSize, s.fileSize);
    if (delta < backed) {
      return s.fileOffset + delta;
    }
  }
  return null;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const nodeCrypto = await import('node:crypto');
  return nodeCrypto.createHash('sha256').update(bytes).digest('hex');
}

export async function parsePeImage(bytes: Uint8Array, fileName = 'image.exe'): Promise<PeImageInfo> {
  if (bytes.length < 64) {
    throw new Error('File too small to be a PE image');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(0, true) !== 0x5a4d) {
    throw new Error('Missing MZ DOS signature');
  }
  const eLfanew = view.getUint32(0x3c, true);
  if (eLfanew + 24 > bytes.length) {
    throw new Error('Invalid e_lfanew offset');
  }
  if (view.getUint32(eLfanew, true) !== 0x00004550) {
    throw new Error('Missing PE\\0\\0 NT signature');
  }

  const coffOff = eLfanew + 4;
  const machine = view.getUint16(coffOff, true);
  const numSections = view.getUint16(coffOff + 2, true);
  const timestamp = view.getUint32(coffOff + 4, true);
  const sizeOfOptionalHeader = view.getUint16(coffOff + 16, true);
  const characteristics = view.getUint16(coffOff + 18, true);

  const optOff = coffOff + 20;
  if (optOff + sizeOfOptionalHeader > bytes.length) {
    throw new Error('Truncated Optional Header');
  }

  const magic = view.getUint16(optOff, true);
  const isPe64 = magic === 0x020b;
  if (!isPe64 && magic !== 0x010b) {
    throw new Error(`Unsupported PE optional magic 0x${magic.toString(16)}`);
  }

  const entryRva = view.getUint32(optOff + 16, true);
  const imageBase = isPe64 ? view.getBigUint64(optOff + 24, true) : BigInt(view.getUint32(optOff + 28, true));
  const sizeOfImage = view.getUint32(optOff + 56, true);
  const subsystem = view.getUint16(optOff + 68, true);
  const dllCharacteristics = view.getUint16(optOff + 70, true);
  const stackReserve = isPe64 ? view.getBigUint64(optOff + 72, true) : BigInt(view.getUint32(optOff + 72, true));
  const stackCommit = isPe64 ? view.getBigUint64(optOff + 80, true) : BigInt(view.getUint32(optOff + 76, true));
  const numRvaAndSizes = view.getUint32(optOff + (isPe64 ? 108 : 92), true);
  const dataDirOff = optOff + (isPe64 ? 112 : 96);

  const getDataDir = (index: number): { rva: number; size: number } => {
    if (index >= numRvaAndSizes) return { rva: 0, size: 0 };
    const off = dataDirOff + index * 8;
    if (off + 8 > bytes.length) return { rva: 0, size: 0 };
    return {
      rva: view.getUint32(off, true),
      size: view.getUint32(off + 4, true),
    };
  };

  const secTableOff = optOff + sizeOfOptionalHeader;
  const sections: PeSectionInfo[] = [];
  for (let i = 0; i < numSections; i++) {
    const sOff = secTableOff + i * 40;
    if (sOff + 40 > bytes.length) break;
    const rawName = bytes.subarray(sOff, sOff + 8);
    const name = new TextDecoder().decode(rawName).replace(/\0+$/, '');
    sections.push({
      name,
      virtualSize: view.getUint32(sOff + 8, true),
      rva: view.getUint32(sOff + 12, true),
      fileSize: view.getUint32(sOff + 16, true),
      fileOffset: view.getUint32(sOff + 20, true),
      characteristics: view.getUint32(sOff + 36, true),
    });
  }

  // Imports (dir index 1)
  const imports: PeImportModule[] = [];
  const impDir = getDataDir(1);
  if (impDir.rva !== 0) {
    let descOff = rvaToFileOffset(sections, impDir.rva);
    while (descOff !== null && descOff + 20 <= bytes.length) {
      const originalFirstThunk = view.getUint32(descOff, true);
      const nameRva = view.getUint32(descOff + 12, true);
      const firstThunk = view.getUint32(descOff + 16, true);
      if (originalFirstThunk === 0 && nameRva === 0 && firstThunk === 0) break;

      const nameOff = rvaToFileOffset(sections, nameRva);
      const dll = nameOff !== null ? readCString(bytes, nameOff) : `<rva 0x${nameRva.toString(16)}>`;
      const thunkRva = originalFirstThunk !== 0 ? originalFirstThunk : firstThunk;
      let thunkOff = rvaToFileOffset(sections, thunkRva);
      const entries: PeImportEntry[] = [];
      let slotIndex = 0;

      while (thunkOff !== null) {
        if (isPe64) {
          if (thunkOff + 8 > bytes.length) break;
          const val = view.getBigUint64(thunkOff, true);
          if (val === 0n) break;
          const isOrdinal = (val & 0x8000000000000000n) !== 0n;
          if (isOrdinal) {
            entries.push({
              symbol: `#${Number(val & 0xffffn)}`,
              iatSlotRva: firstThunk + slotIndex * 8,
            });
          } else {
            const hintNameOff = rvaToFileOffset(sections, Number(val & 0x7fffffffn));
            const sym = hintNameOff !== null ? readCString(bytes, hintNameOff + 2) : `<rva 0x${val.toString(16)}>`;
            entries.push({
              symbol: sym,
              iatSlotRva: firstThunk + slotIndex * 8,
            });
          }
          thunkOff += 8;
        } else {
          if (thunkOff + 4 > bytes.length) break;
          const val = view.getUint32(thunkOff, true);
          if (val === 0) break;
          if ((val & 0x80000000) !== 0) {
            entries.push({
              symbol: `#${val & 0xffff}`,
              iatSlotRva: firstThunk + slotIndex * 4,
            });
          } else {
            const hintNameOff = rvaToFileOffset(sections, val & 0x7fffffff);
            const sym = hintNameOff !== null ? readCString(bytes, hintNameOff + 2) : `<rva 0x${val.toString(16)}>`;
            entries.push({
              symbol: sym,
              iatSlotRva: firstThunk + slotIndex * 4,
            });
          }
          thunkOff += 4;
        }
        slotIndex++;
        if (entries.length > 8192) break;
      }

      imports.push({ dll, entries });
      descOff += 20;
      if (imports.length > 512) break;
    }
  }

  // Delay Imports (dir index 13)
  const delayImports: PeImportModule[] = [];
  const delayDir = getDataDir(13);
  if (delayDir.rva !== 0) {
    let descOff = rvaToFileOffset(sections, delayDir.rva);
    while (descOff !== null && descOff + 32 <= bytes.length) {
      const attrs = view.getUint32(descOff, true);
      const nameRva = view.getUint32(descOff + 4, true);
      const iatRva = view.getUint32(descOff + 12, true);
      const intRva = view.getUint32(descOff + 16, true);
      if (nameRva === 0) break;
      const isRvaBased = (attrs & 1) !== 0;
      const resolvedNameRva = isRvaBased ? nameRva : Number(BigInt(nameRva) - imageBase);
      const nameOff = rvaToFileOffset(sections, resolvedNameRva);
      const dll = nameOff !== null ? readCString(bytes, nameOff) : `<rva 0x${resolvedNameRva.toString(16)}>`;
      const entries: PeImportEntry[] = [];
      let thunkOff = rvaToFileOffset(sections, intRva);
      let idx = 0;
      while (thunkOff !== null && isPe64 && thunkOff + 8 <= bytes.length) {
        const val = view.getBigUint64(thunkOff, true);
        if (val === 0n) break;
        if ((val & 0x8000000000000000n) !== 0n) {
          entries.push({ symbol: `#${Number(val & 0xffffn)}`, iatSlotRva: iatRva + idx * 8 });
        } else {
          const hintOff = rvaToFileOffset(sections, Number(val & 0x7fffffffn));
          entries.push({
            symbol: hintOff !== null ? readCString(bytes, hintOff + 2) : `<rva 0x${val.toString(16)}>`,
            iatSlotRva: iatRva + idx * 8,
          });
        }
        thunkOff += 8;
        idx++;
        if (entries.length > 2048) break;
      }
      delayImports.push({ dll, entries });
      descOff += 32;
      if (delayImports.length > 256) break;
    }
  }

  // Exports (dir index 0)
  const exports: PeExportInfo[] = [];
  const expDir = getDataDir(0);
  if (expDir.rva !== 0 && expDir.size > 0) {
    const expOff = rvaToFileOffset(sections, expDir.rva);
    if (expOff !== null && expOff + 40 <= bytes.length) {
      const ordinalBase = view.getUint32(expOff + 16, true);
      const numFuncs = view.getUint32(expOff + 20, true);
      const numNames = view.getUint32(expOff + 24, true);
      const funcsOff = rvaToFileOffset(sections, view.getUint32(expOff + 28, true));
      const namesOff = rvaToFileOffset(sections, view.getUint32(expOff + 32, true));
      const ordsOff = rvaToFileOffset(sections, view.getUint32(expOff + 36, true));

      const ordinalToName = new Map<number, string>();
      if (namesOff !== null && ordsOff !== null) {
        for (let i = 0; i < Math.min(numNames, 16384); i++) {
          if (namesOff + i * 4 + 4 > bytes.length || ordsOff + i * 2 + 2 > bytes.length) break;
          const nRva = view.getUint32(namesOff + i * 4, true);
          const ordIdx = view.getUint16(ordsOff + i * 2, true);
          const nOff = rvaToFileOffset(sections, nRva);
          if (nOff !== null) {
            ordinalToName.set(ordIdx, readCString(bytes, nOff));
          }
        }
      }

      if (funcsOff !== null) {
        for (let i = 0; i < Math.min(numFuncs, 16384); i++) {
          if (funcsOff + i * 4 + 4 > bytes.length) break;
          const funcRva = view.getUint32(funcsOff + i * 4, true);
          if (funcRva === 0) continue;
          const isForward = funcRva >= expDir.rva && funcRva < expDir.rva + expDir.size;
          const fwdOff = isForward ? rvaToFileOffset(sections, funcRva) : null;
          exports.push({
            name: ordinalToName.get(i) ?? null,
            ordinal: ordinalBase + i,
            rva: isForward ? null : funcRva,
            forward: fwdOff !== null ? readCString(bytes, fwdOff) : null,
          });
        }
      }
    }
  }

  // Debug / CodeView RSDS (dir index 6)
  let codeview: PeCodeViewInfo | null = null;
  const dbgDir = getDataDir(6);
  if (dbgDir.rva !== 0 && dbgDir.size >= 28) {
    const dbgOff = rvaToFileOffset(sections, dbgDir.rva);
    const count = Math.min(Math.floor(dbgDir.size / 28), 16);
    if (dbgOff !== null) {
      for (let i = 0; i < count; i++) {
        const entryOff = dbgOff + i * 28;
        if (entryOff + 28 > bytes.length) break;
        const type = view.getUint32(entryOff + 12, true);
        const rawPtr = view.getUint32(entryOff + 24, true);
        if (type === 2 && rawPtr > 0 && rawPtr + 24 < bytes.length) {
          const sig = view.getUint32(rawPtr, true);
          if (sig === 0x53445352) {
            const d1 = view.getUint32(rawPtr + 4, true).toString(16).padStart(8, '0').toUpperCase();
            const d2 = view.getUint16(rawPtr + 8, true).toString(16).padStart(4, '0').toUpperCase();
            const d3 = view.getUint16(rawPtr + 10, true).toString(16).padStart(4, '0').toUpperCase();
            let tail = '';
            for (let b = 0; b < 8; b++) {
              tail += bytes[rawPtr + 12 + b].toString(16).padStart(2, '0').toUpperCase();
            }
            const age = view.getUint32(rawPtr + 20, true);
            const pdbPath = readCString(bytes, rawPtr + 24);
            codeview = {
              pdbPath,
              symbolKey: `${d1}${d2}${d3}${tail}${age.toString(16).toUpperCase()}`,
              age,
            };
            break;
          }
        }
      }
    }
  }

  // TLS (dir index 9)
  let tls: PeTlsInfo | null = null;
  const tlsDir = getDataDir(9);
  if (tlsDir.rva !== 0) {
    const tlsOff = rvaToFileOffset(sections, tlsDir.rva);
    if (tlsOff !== null && isPe64 && tlsOff + 40 <= bytes.length) {
      const callbacksVa = view.getBigUint64(tlsOff + 24, true);
      const callbackRvas: number[] = [];
      if (callbacksVa > imageBase) {
        const cbListRva = Number(callbacksVa - imageBase);
        let cbOff = rvaToFileOffset(sections, cbListRva);
        while (cbOff !== null && cbOff + 8 <= bytes.length && callbackRvas.length < 256) {
          const va = view.getBigUint64(cbOff, true);
          if (va === 0n) break;
          if (va >= imageBase) {
            callbackRvas.push(Number(va - imageBase));
          }
          cbOff += 8;
        }
      }
      tls = {
        directoryRva: tlsDir.rva,
        callbacksVa: `0x${callbacksVa.toString(16)}`,
        callbackRvas,
      };
    }
  }

  const baseRelocDir = getDataDir(5);
  const excDir = getDataDir(3);
  const loadCfgDir = getDataDir(10);

  return {
    fileName,
    byteLength: bytes.length,
    sha256: await sha256Hex(bytes),
    isPe64,
    machine,
    machineName: machine === 0x8664 ? 'AMD64' : machine === 0x014c ? 'x86' : `0x${machine.toString(16)}`,
    kind: (characteristics & 0x2000) !== 0 ? 'dll' : 'exe',
    subsystem,
    subsystemName: SUBSYSTEM_NAMES[subsystem] ?? 'other',
    timestamp,
    dllCharacteristics,
    dllFlags: DLL_FLAG_NAMES.filter(([flag]) => (dllCharacteristics & flag) !== 0).map(([, name]) => name),
    imageBase: `0x${imageBase.toString(16)}`,
    sizeOfImage,
    entryRva,
    stackReserve: `0x${stackReserve.toString(16)}`,
    stackCommit: `0x${stackCommit.toString(16)}`,
    hasRelocations: baseRelocDir.rva !== 0 && baseRelocDir.size !== 0 && (characteristics & 0x0001) === 0,
    hasExceptionTable: excDir.rva !== 0 && excDir.size !== 0,
    hasLoadConfig: loadCfgDir.rva !== 0 && loadCfgDir.size !== 0,
    tls,
    codeview,
    sections,
    imports,
    delayImports,
    exports,
  };
}

/** Builds a valid minimal PE32+ AMD64 binary in memory for testing larp inspect. */
export function buildSamplePe64Binary(): Uint8Array {
  const buf = new Uint8Array(1024);
  const view = new DataView(buf.buffer);
  // MZ header
  view.setUint16(0, 0x5a4d, true);
  view.setUint32(0x3c, 0x80, true);
  // PE\0\0
  view.setUint32(0x80, 0x00004550, true);
  // COFF Header
  view.setUint16(0x84, 0x8664, true); // AMD64
  view.setUint16(0x86, 1, true); // 1 section
  view.setUint32(0x88, 1760000000, true);
  view.setUint16(0x94, 0xf0, true); // Optional header size (240)
  view.setUint16(0x96, 0x0022, true); // EXECUTABLE_IMAGE | LARGE_ADDRESS_AWARE
  // Optional Header PE32+
  const opt = 0x98;
  view.setUint16(opt, 0x020b, true); // PE32+
  view.setUint32(opt + 16, 0x1000, true); // entry RVA
  view.setBigUint64(opt + 24, 0x140000000n, true); // ImageBase
  view.setUint32(opt + 56, 0x4000, true); // SizeOfImage
  view.setUint16(opt + 68, 15, true); // Subsystem: XBOX (15)
  view.setUint16(opt + 70, 0x4160, true); // HIGH_ENTROPY_VA | DYNAMIC_BASE | NX_COMPAT | GUARD_CF
  view.setBigUint64(opt + 72, 0x100000n, true); // StackReserve
  view.setBigUint64(opt + 80, 0x1000n, true); // StackCommit
  view.setUint32(opt + 108, 16, true); // NumberOfRvaAndSizes
  // DataDir[1] Import Table at RVA 0x2000
  view.setUint32(opt + 112 + 8, 0x2000, true);
  view.setUint32(opt + 112 + 12, 40, true);
  // Section Header .text/.rdata combined at opt + 240 = 0x188
  const sec = opt + 0xf0;
  buf.set(new TextEncoder().encode('.text\0\0\0'), sec);
  view.setUint32(sec + 8, 0x2000, true); // VirtualSize
  view.setUint32(sec + 12, 0x1000, true); // VirtualAddress (RVA)
  view.setUint32(sec + 16, 0x200, true); // SizeOfRawData
  view.setUint32(sec + 20, 0x200, true); // PointerToRawData
  view.setUint32(sec + 36, 0x60000020, true); // CODE | EXECUTE | READ
  // Raw section at 0x200 => maps RVA 0x1000..0x1200; let's adjust VirtualAddress to 0x2000 for import descriptor
  view.setUint32(sec + 12, 0x2000, true);
  // Import Descriptor at file offset 0x200 (RVA 0x2000)
  view.setUint32(0x200, 0x2040, true); // OriginalFirstThunk
  view.setUint32(0x20c, 0x2060, true); // Name RVA
  view.setUint32(0x210, 0x2080, true); // FirstThunk
  // Thunk at 0x240 (RVA 0x2040) -> Hint/Name at RVA 0x2070
  view.setBigUint64(0x240, 0x2070n, true);
  // DLL name at 0x260 (RVA 0x2060)
  buf.set(new TextEncoder().encode('d3d12_xs.dll\0'), 0x260);
  // Hint/Name at 0x270 (RVA 0x2070)
  buf.set(new TextEncoder().encode('D3D12CreateDeviceX\0'), 0x272);
  return buf;
}
