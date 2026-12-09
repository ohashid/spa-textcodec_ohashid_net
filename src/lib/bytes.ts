/** バイト列とテキストの変換 (Base64・URL のデコードで共通に使う) */
import { t } from '../i18n/core';

export const CHARSETS = ['utf-8', 'shift_jis', 'euc-jp', 'utf-16le', 'utf-16be', 'windows-1252'] as const;
export type Charset = (typeof CHARSETS)[number];

export const CHARSET_LABEL: Record<Charset, string> = {
  'utf-8': 'UTF-8',
  shift_jis: 'Shift_JIS',
  'euc-jp': 'EUC-JP',
  'utf-16le': 'UTF-16LE',
  'utf-16be': 'UTF-16BE',
  'windows-1252': 'Latin-1 (Windows-1252)',
};

export function utf8Encode(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** 対になっていないサロゲート (UTF-8 にできず、U+FFFD に置き換わる) があるか */
export function hasLoneSurrogate(text: string): boolean {
  return /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(text);
}

/**
 * バイト列をテキストにする。指定の文字コードとして正しくないバイトがあれば、U+FFFD に置き換えて invalid を立てる。
 * BOM は取り除かずに残す (見えない文字として知らせるため)。
 */
export function decodeBytes(bytes: Uint8Array, charset: Charset): { text: string; invalid: boolean } {
  try {
    return { text: new TextDecoder(charset, { fatal: true, ignoreBOM: true }).decode(bytes), invalid: false };
  } catch {
    return { text: new TextDecoder(charset, { ignoreBOM: true }).decode(bytes), invalid: true };
  }
}

/** テキストとして表示するには向かない (バイナリの) データか。NUL があるか、制御文字が多い */
export function looksBinary(bytes: Uint8Array): boolean {
  const n = Math.min(bytes.length, 8000);
  if (n === 0) return false;
  let ctrl = 0;
  for (let i = 0; i < n; i++) {
    const b = bytes[i];
    if (b === 0) return true;
    if (b < 0x20 && b !== 9 && b !== 10 && b !== 13) ctrl++;
  }
  return ctrl / n > 0.05;
}

export function toHex(bytes: Uint8Array, sep = ''): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(sep);
}

/** 16 進ダンプ (オフセット・16 進数・ASCII)。max バイトまで */
export function hexDump(bytes: Uint8Array, max = 64 * 1024): string {
  const lines: string[] = [];
  const n = Math.min(bytes.length, max);
  for (let off = 0; off < n; off += 16) {
    const row = bytes.subarray(off, Math.min(off + 16, n));
    const hex = Array.from(row, (b) => b.toString(16).padStart(2, '0'));
    const left = hex.slice(0, 8).join(' ');
    const right = hex.slice(8).join(' ');
    const ascii = Array.from(row, (b) => (b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.')).join('');
    lines.push(`${off.toString(16).padStart(8, '0')}  ${left.padEnd(23)}  ${right.padEnd(23)}  |${ascii}|`);
  }
  if (bytes.length > n) lines.push(t.bytes1((bytes.length - n).toLocaleString()));
  return lines.join('\n');
}

export function formatBytes(n: number): string {
  if (n < 1024) return t.bytes2(n.toLocaleString());
  if (n < 1024 * 1024) return t.bytes3((n / 1024).toFixed(1), n.toLocaleString());
  return t.bytes4((n / 1024 / 1024).toFixed(1), n.toLocaleString());
}
