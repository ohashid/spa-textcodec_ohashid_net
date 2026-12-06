/** 読み込めるファイルの大きさの上限 (バイト) */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export class ReadFileError extends Error {}

export async function readFileBytes(file: File): Promise<Uint8Array> {
  if (file.size > MAX_FILE_BYTES) {
    throw new ReadFileError(`ファイルが大きすぎます (${(file.size / 1024 / 1024).toFixed(1)} MB)。${MAX_FILE_BYTES / 1024 / 1024} MB までにしてください。`);
  }
  return new Uint8Array(await file.arrayBuffer());
}

/** テキストファイルを UTF-8 として読む */
export async function readTextFile(file: File): Promise<string> {
  const bytes = await readFileBytes(file);
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new ReadFileError('UTF-8 のテキストとして読めません。ファイルそのものを Base64 にするときは、Base64 のタブで「エンコード」を選んでから開いてください。');
  }
}

const EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/json': 'json',
  'text/plain': 'txt',
  'text/html': 'html',
};

/** 先頭のバイトから、よくあるファイルの種類を見分ける */
export function sniffType(bytes: Uint8Array): string | null {
  const b = (i: number) => bytes[i];
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return 'image/png';
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'image/jpeg';
  if (b(0) === 0x47 && b(1) === 0x49 && b(2) === 0x46) return 'image/gif';
  if (b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46) return 'application/pdf';
  if (b(0) === 0x50 && b(1) === 0x4b && b(2) === 0x03 && b(3) === 0x04) return 'application/zip';
  if (b(0) === 0x1f && b(1) === 0x8b) return 'application/gzip';
  return null;
}

export function fileNameFor(type: string | null): string {
  const t = (type ?? '').split(';')[0].trim().toLowerCase();
  return `decoded.${EXT[t] ?? (t === 'application/gzip' ? 'gz' : 'bin')}`;
}

export function saveBytes(bytes: Uint8Array, name: string, type: string | null) {
  const blob = new Blob([bytes as BlobPart], { type: type ?? 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
