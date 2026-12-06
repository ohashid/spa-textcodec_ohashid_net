import { charInfo } from './chars';

export type Base64Variant = 'standard' | 'url' | 'mime';

const STD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * バイト列を Base64 にする。
 * - standard: RFC 4648 の基本形 (+ / と = のパディング)
 * - url: RFC 4648 の URL・ファイル名用 (- _)。pad が false なら = を付けない (JWT などの形)
 * - mime: 基本形を 76 文字ごとに改行する (RFC 2045)
 */
export function encodeBase64(bytes: Uint8Array, variant: Base64Variant, pad = true): string {
  let out = '';
  const n = bytes.length;
  let i = 0;
  const parts: string[] = [];
  for (; i + 2 < n; i += 3) {
    const v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += STD[v >> 18] + STD[(v >> 12) & 63] + STD[(v >> 6) & 63] + STD[v & 63];
    if (out.length >= 8192) {
      parts.push(out);
      out = '';
    }
  }
  if (n - i === 1) {
    const v = bytes[i] << 16;
    out += STD[v >> 18] + STD[(v >> 12) & 63] + '==';
  } else if (n - i === 2) {
    const v = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out += STD[v >> 18] + STD[(v >> 12) & 63] + STD[(v >> 6) & 63] + '=';
  }
  parts.push(out);
  let s = parts.join('');
  if (variant === 'url') {
    s = s.replace(/\+/g, '-').replace(/\//g, '_');
    if (!pad) s = s.replace(/=+$/, '');
  } else if (variant === 'mime') {
    s = s.replace(/.{76}(?=.)/g, '$&\n');
  }
  return s;
}

export type Base64Note = { level: 'info' | 'warn'; text: string };

export type Base64Decoded =
  | {
      ok: true;
      bytes: Uint8Array;
      /** 使われていた文字の種類 */
      alphabet: 'standard' | 'url' | 'unknown';
      /** data URI だった場合の MIME タイプ */
      dataUriType: string | null;
      notes: Base64Note[];
    }
  | { ok: false; error: string; pos: number };

const LOOKUP = (() => {
  const t = new Int16Array(128).fill(-1);
  for (let i = 0; i < 64; i++) t[STD.charCodeAt(i)] = i;
  t['-'.charCodeAt(0)] = 62;
  t['_'.charCodeAt(0)] = 63;
  return t;
})();

function describeChar(ch: string): string {
  const cp = ch.codePointAt(0)!;
  const info = charInfo(cp);
  if (info.kind === 'invisible' || info.kind === 'notice') return `「${info.name}」(${info.code})`;
  return `「${ch}」`;
}

/**
 * Base64 をバイト列にする。基本形と URL 用のどちらの文字も受け付け、空白・改行は読み飛ばす。
 * パディング (=) はなくてもよい。data URI (data:...;base64,) の前置きも受け付ける。
 */
export function decodeBase64(input: string): Base64Decoded {
  const notes: Base64Note[] = [];
  let text = input;
  let offset = 0;
  let dataUriType: string | null = null;
  const m = /^\s*data:([^,;]*)((?:;[^,;]*)*);base64,/i.exec(text);
  if (m) {
    dataUriType = m[1] || 'text/plain';
    offset = m[0].length;
    notes.push({ level: 'info', text: `data URI (種類: ${dataUriType}) の前置きを取り除いて、データ部分をデコードしました。` });
  } else if (/^\s*data:[^,]*,/i.test(text)) {
    return { ok: false, error: 'Base64 ではない data URI です (「;base64,」がありません)。URL のタブでデコードしてください。', pos: 0 };
  }

  const n = text.length;
  const out = new Uint8Array(Math.ceil(((n - offset) * 3) / 4) + 3);
  let o = 0;
  let acc = 0;
  let bits = 0;
  let count = 0; // データの文字数
  let padStart = -1;
  let padCount = 0;
  let hasStd = false;
  let hasUrl = false;
  for (let i = offset; i < n; i++) {
    const c = text.charCodeAt(i);
    // 空白・改行は読み飛ばす (76 文字ごとに改行した MIME の形など)
    if (c === 32 || c === 9 || c === 10 || c === 13) continue;
    if (c === 61) {
      // =
      if (padStart < 0) padStart = i;
      padCount++;
      continue;
    }
    const v = c < 128 ? LOOKUP[c] : -1;
    if (v < 0) {
      const ch = String.fromCodePoint(text.codePointAt(i)!);
      return { ok: false, error: `Base64 に使えない文字 ${describeChar(ch)} があります。`, pos: i };
    }
    if (padStart >= 0) {
      return { ok: false, error: 'パディング (=) のあとに、さらにデータが続いています。複数の Base64 をつなげていないか確認してください。', pos: padStart };
    }
    if (c === 43 || c === 47) hasStd = true;
    if (c === 45 || c === 95) hasUrl = true;
    acc = (acc << 6) | v;
    bits += 6;
    count++;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (acc >> bits) & 0xff;
    }
  }
  if (count % 4 === 1) {
    return { ok: false, error: `長さが正しくありません (Base64 の文字が ${count} 文字で、4 で割ると 1 余ります)。途中で切れていないか確認してください。`, pos: n };
  }
  if (padCount > 0) {
    const expected = (4 - (count % 4)) % 4;
    if (padCount !== expected) notes.push({ level: 'warn', text: `パディング (=) の数が正しくありません (${padCount} 個。正しくは ${expected} 個)。無視してデコードしました。` });
  }
  if ((acc & ((1 << bits) - 1)) !== 0) {
    notes.push({ level: 'warn', text: '最後の文字に、使われないビットが立っています。途中で切れているか、Base64 として正しくない可能性があります。' });
  }
  if (hasStd && hasUrl) notes.push({ level: 'warn', text: '基本形の文字 (+ /) と URL 用の文字 (- _) が混ざっています。' });
  return { ok: true, bytes: out.slice(0, o), alphabet: hasUrl ? 'url' : hasStd ? 'standard' : 'unknown', dataUriType, notes };
}

/* ------------------------------------------------------------------ */
/* JWT                                                                  */
/* ------------------------------------------------------------------ */

export type JwtView = {
  header: string;
  payload: string;
  /** 署名の長さ (バイト)。署名なし (alg: none) なら 0 */
  signatureBytes: number;
  /** exp・iat・nbf の日時 */
  times: { claim: string; value: number; iso: string; local: string; expired?: boolean }[];
};

/** 入力が JWT (xxx.yyy.zzz) なら、ヘッダーとペイロードを読む。署名は検証しない */
export function parseJwt(input: string, nowMs = Date.now()): JwtView | null {
  const t = input.trim();
  const m = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]*)$/.exec(t);
  if (!m) return null;
  const part = (s: string): unknown => {
    const d = decodeBase64(s);
    if (!d.ok) return undefined;
    try {
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(d.bytes));
    } catch {
      return undefined;
    }
  };
  const header = part(m[1]);
  const payload = part(m[2]);
  if (!header || typeof header !== 'object' || !('alg' in header) || payload === undefined) return null;
  const sig = decodeBase64(m[3] || '');
  const times: JwtView['times'] = [];
  if (payload && typeof payload === 'object') {
    for (const claim of ['iat', 'nbf', 'exp']) {
      const v = (payload as Record<string, unknown>)[claim];
      if (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e13) {
        const d = new Date(v * 1000);
        times.push({
          claim,
          value: v,
          iso: d.toISOString().replace('.000Z', 'Z'),
          local: d.toLocaleString('ja-JP', { timeZoneName: 'short' }),
          expired: claim === 'exp' ? v * 1000 < nowMs : undefined,
        });
      }
    }
  }
  return {
    header: JSON.stringify(header, null, 2),
    payload: JSON.stringify(payload, null, 2),
    signatureBytes: sig.ok ? sig.bytes.length : 0,
    times,
  };
}
