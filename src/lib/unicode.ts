export type UnicodeFormat = 'js' | 'es6' | 'python' | 'codepoint';
export type Note = { level: 'info' | 'warn'; text: string };

const hex = (n: number, w: number) => n.toString(16).padStart(w, '0');

/**
 * Unicode エスケープにする。
 * - js: \uXXXX (JSON・JavaScript・Java・C#)。U+10000 以上はサロゲートペア (😀)
 * - es6: \u{XXXX} (JavaScript ES2015 以降・Rust・Swift は \u{...})
 * - python: \uXXXX、U+10000 以上は \UXXXXXXXX (Python・C・C++)
 * - codepoint: U+XXXX を空白で区切る (すべての文字)
 * nonAsciiOnly: ASCII の文字 (改行などを含む) はそのまま残す。codepoint では使わない
 */
export function encodeUnicode(text: string, format: UnicodeFormat, nonAsciiOnly: boolean): string {
  if (format === 'codepoint') {
    return Array.from(text, (ch) => 'U+' + hex(ch.codePointAt(0)!, 4).toUpperCase()).join(' ');
  }
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (nonAsciiOnly && cp < 0x80) {
      out += ch;
      continue;
    }
    if (format === 'es6') out += `\\u{${hex(cp, 4)}}`;
    else if (format === 'python' && cp > 0xffff) out += `\\U${hex(cp, 8)}`;
    else if (cp > 0xffff) {
      const v = cp - 0x10000;
      out += `\\u${hex(0xd800 + (v >> 10), 4)}\\u${hex(0xdc00 + (v & 0x3ff), 4)}`;
    } else out += `\\u${hex(cp, 4)}`;
  }
  return out;
}

const SIMPLE: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0', '\\': '\\', '"': '"', "'": "'", '/': '/' };

/**
 * Unicode エスケープを文字に戻す。\uXXXX (サロゲートペアはつなぐ)・\u{...}・\UXXXXXXXX・\xXX・U+XXXX を読む。
 * simpleEscapes: \n \t \\ \" などの、Unicode 以外のエスケープも戻す
 */
export function decodeUnicode(input: string, simpleEscapes: boolean): { text: string; notes: Note[]; count: number } {
  const notes: Note[] = [];
  let count = 0;
  const lone: string[] = [];
  const bad: string[] = [];

  // U+XXXX だけが並んでいる (空白・カンマ区切り) なら、区切りを除いてつなぐ
  if (/^\s*(?:U\+[0-9A-Fa-f]{4,6}[\s,]*)+$/.test(input)) {
    const cps = [...input.matchAll(/U\+([0-9A-Fa-f]{4,6})/g)].map((m) => parseInt(m[1], 16));
    let out = '';
    for (const cp of cps) {
      if (cp > 0x10ffff) bad.push('U+' + cp.toString(16).toUpperCase());
      else out += String.fromCodePoint(cp);
    }
    if (bad.length) notes.push({ level: 'warn', text: `Unicode の範囲 (U+10FFFF まで) を超える値は無視しました: ${bad.join(' ')}` });
    return { text: out, notes, count: cps.length };
  }

  const re = /\\u\{([0-9A-Fa-f]{1,8})\}|\\u([0-9A-Fa-f]{4})|\\U([0-9A-Fa-f]{8})|\\x([0-9A-Fa-f]{2})|U\+([0-9A-Fa-f]{4,6})\b|\\(.)/g;
  // まず各エスケープをコード単位 (サロゲートを含む) の並びにしてから、サロゲートペアをつなぐ
  const units: (string | number)[] = [];
  let last = 0;
  for (const m of input.matchAll(re)) {
    const i = m.index!;
    if (m[6] !== undefined) {
      // \n などの単純なエスケープ
      if (!simpleEscapes || !(m[6] in SIMPLE)) continue;
      units.push(input.slice(last, i), SIMPLE[m[6]]);
      last = i + m[0].length;
      count++;
      continue;
    }
    const v = parseInt(m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5], 16);
    units.push(input.slice(last, i));
    last = i + m[0].length;
    if (v > 0x10ffff) {
      bad.push(m[0]);
      units.push(m[0]);
      continue;
    }
    count++;
    if (m[2] !== undefined && v >= 0xd800 && v <= 0xdfff) units.push(v);
    else units.push(String.fromCodePoint(v));
  }
  units.push(input.slice(last));

  let out = '';
  for (let k = 0; k < units.length; k++) {
    const u = units[k];
    if (typeof u === 'string') {
      out += u;
      continue;
    }
    const next = units[k + 1] === '' ? units[k + 2] : undefined;
    if (u <= 0xdbff && typeof next === 'number' && next >= 0xdc00 && next <= 0xdfff) {
      out += String.fromCharCode(u, next);
      k += 2;
    } else {
      lone.push('\\u' + hex(u, 4));
      out += '\ufffd';
    }
  }
  if (lone.length) notes.push({ level: 'warn', text: `対になっていないサロゲートがあり、U+FFFD (\ufffd) にしました: ${[...new Set(lone)].slice(0, 10).join(' ')}` });
  if (bad.length) notes.push({ level: 'warn', text: `Unicode の範囲 (U+10FFFF まで) を超える値は、そのまま残しました: ${[...new Set(bad)].slice(0, 10).join(' ')}` });
  return { text: out, notes, count };
}
