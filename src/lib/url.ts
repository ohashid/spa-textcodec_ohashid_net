import { decodeBytes, hasLoneSurrogate, utf8Encode, type Charset } from './bytes';

export type UrlMode = 'component' | 'uri' | 'form';

export type Note = { level: 'info' | 'warn'; text: string };

/** そのまま残す文字 (ASCII)。ほかの文字は、UTF-8 のバイトごとに %XX にする */
const KEEP: Record<UrlMode, RegExp> = {
  // RFC 3986 の非予約文字。encodeURIComponent と違い ! ' ( ) * も %XX にする
  component: /[A-Za-z0-9\-._~]/,
  // URL 全体: 予約文字 (: / ? # [ ] @ ! $ & ' ( ) * + , ; =) も残す。encodeURI と同じ考え方 (ただし [ ] も残す)
  uri: /[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=]/,
  // application/x-www-form-urlencoded (HTML のフォーム)。空白は + にする
  form: /[A-Za-z0-9*\-._]/,
};

/**
 * URL エンコード (パーセントエンコード)。文字は UTF-8 のバイトにしてから %XX にする。
 * keepPercent: URL 全体のモードで、すでにある %XX をそのまま残す (二重にエンコードしない)
 */
export function encodeUrl(text: string, mode: UrlMode): { text: string; notes: Note[] } {
  const notes: Note[] = [];
  if (hasLoneSurrogate(text)) notes.push({ level: 'warn', text: '対になっていないサロゲートがあり、UTF-8 にできないため U+FFFD (\ufffd) としてエンコードしました。' });
  let out = '';
  let keptPercent = 0;
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    const ch = String.fromCodePoint(cp);
    i += ch.length;
    if (mode === 'form' && ch === ' ') {
      out += '+';
    } else if (mode === 'uri' && ch === '%' && /^[0-9A-Fa-f]{2}$/.test(text.slice(i, i + 2))) {
      out += '%';
      keptPercent++;
    } else if (cp < 0x80 && KEEP[mode].test(ch)) {
      out += ch;
    } else {
      for (const b of utf8Encode(ch)) out += '%' + b.toString(16).toUpperCase().padStart(2, '0');
    }
  }
  if (keptPercent > 0) notes.push({ level: 'info', text: `すでにエンコードされている %XX (${keptPercent} 個) は、二重にエンコードしないようそのまま残しました。` });
  return { text: out, notes };
}

export type UrlDecoded = { text: string; notes: Note[]; plusCount: number; badPercent: number[] };

/**
 * URL デコード。%XX をバイトにし、指定の文字コードでテキストにする。
 * 正しくない % (後ろが 16 進数 2 桁でない) は、そのまま残して知らせる (ブラウザと同じ扱い)。
 */
export function decodeUrl(input: string, opts: { plusAsSpace: boolean; charset: Charset }): UrlDecoded {
  const notes: Note[] = [];
  const bytes: number[] = [];
  const badPercent: number[] = [];
  let plusCount = 0;
  let pending = '';
  const parts: string[] = [];
  // ASCII 以外の文字 (すでにデコードされている部分) は、そのまま残す。%XX の並びだけを文字コードでテキストにする
  const flush = () => {
    if (bytes.length > 0) {
      const d = decodeBytes(Uint8Array.from(bytes), opts.charset);
      if (d.invalid) invalid = true;
      parts.push(d.text);
      bytes.length = 0;
    }
    if (pending) {
      parts.push(pending);
      pending = '';
    }
  };
  let invalid = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '%' && /^[0-9A-Fa-f]{2}$/.test(input.slice(i + 1, i + 3))) {
      if (pending) {
        parts.push(pending);
        pending = '';
      }
      bytes.push(parseInt(input.slice(i + 1, i + 3), 16));
      i += 2;
      continue;
    }
    if (c === '%') badPercent.push(i);
    if (bytes.length > 0) flush();
    if (c === '+' && opts.plusAsSpace) {
      pending += ' ';
      plusCount++;
    } else {
      pending += c;
    }
  }
  flush();
  if (invalid) {
    notes.push({
      level: 'warn',
      text: `%XX の並びに、${opts.charset === 'utf-8' ? 'UTF-8' : opts.charset} として正しくないバイトがあり、U+FFFD (\ufffd) に置き換えました。古いサイトの URL なら、文字コードを Shift_JIS などに変えてみてください。`,
    });
  }
  if (badPercent.length > 0) {
    notes.push({ level: 'warn', text: `後ろに 16 進数 2 桁が続かない「%」が ${badPercent.length} 個あり、そのまま残しました。` });
  }
  if (plusCount > 0) notes.push({ level: 'info', text: `「+」(${plusCount} 個) を空白にしました (フォームの形式・クエリ文字列での意味)。` });
  return { text: parts.join(''), notes, plusCount, badPercent };
}

export type UrlParts = {
  href: string;
  protocol: string;
  username: string;
  password: string;
  hostname: string;
  port: string;
  pathname: string;
  params: [string, string][];
  hash: string;
};

/** 入力が URL なら、要素に分ける (パスとフラグメントはデコードし、クエリは名前と値に分けてデコードする) */
export function parseUrlParts(input: string): UrlParts | null {
  const t = input.trim();
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/\S+$/.test(t)) return null;
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return null;
  }
  const safe = (s: string) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
  return {
    href: u.href,
    protocol: u.protocol.replace(/:$/, ''),
    username: safe(u.username),
    password: u.password ? '••••' : '',
    hostname: u.hostname,
    port: u.port,
    pathname: safe(u.pathname),
    params: [...u.searchParams.entries()],
    hash: safe(u.hash.replace(/^#/, '')),
  };
}
