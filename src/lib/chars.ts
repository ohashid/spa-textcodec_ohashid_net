/**
 * 文字の情報。見えない文字・紛らわしい文字 (コピー & ペーストで紛れ込み、設定ファイルやコマンドで問題になりやすいもの) を見分ける。
 */
import { t } from '../i18n/core';

const NAMES: Record<number, string> = {
  0x00: t.chars1,
  0x09: t.chars2,
  0x0a: t.chars3,
  0x0d: t.chars4,
  0x1b: t.chars5,
  0x7f: 'DEL',
  0x85: t.chars6,
  0xa0: t.chars7,
  0xad: t.chars8,
  0x034f: t.chars9,
  0x061c: t.chars10,
  0x115f: t.chars11,
  0x1160: t.chars12,
  0x180e: t.chars13,
  0x2000: t.chars14,
  0x2001: t.chars15,
  0x2002: t.chars16,
  0x2003: t.chars17,
  0x2004: t.chars18,
  0x2005: t.chars19,
  0x2006: t.chars20,
  0x2007: t.chars21,
  0x2008: t.chars22,
  0x2009: t.chars23,
  0x200a: t.chars24,
  0x200b: t.chars25,
  0x200c: t.chars26,
  0x200d: t.chars27,
  0x200e: t.chars28,
  0x200f: t.chars29,
  0x2028: t.chars30,
  0x2029: t.chars31,
  0x202a: t.chars32,
  0x202b: t.chars33,
  0x202c: t.chars34,
  0x202d: t.chars35,
  0x202e: t.chars36,
  0x202f: t.chars37,
  0x205f: t.chars38,
  0x2060: t.chars39,
  0x2061: t.chars40,
  0x2062: t.chars41,
  0x2063: t.chars42,
  0x2064: t.chars43,
  0x2066: t.chars44,
  0x2067: t.chars45,
  0x2068: t.chars46,
  0x2069: t.chars47,
  0x3000: t.chars48,
  0x3164: t.chars49,
  0xfeff: t.chars50,
  0xfffc: t.chars51,
  0xfffd: t.chars52,
};

export type CharKind = 'normal' | 'invisible' | 'notice';

export type CharInfo = {
  cp: number;
  ch: string;
  /** U+XXXX */
  code: string;
  kind: CharKind;
  /** 見えない文字・注意する文字の名前 */
  name: string | null;
  /** 種類 (文字・数字・記号など) */
  category: string;
};

export const codeOf = (cp: number) => 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');

function category(ch: string): string {
  if (/\p{Cc}/u.test(ch)) return t.chars53;
  if (/\p{Cf}/u.test(ch)) return t.chars54;
  if (/\p{Zs}/u.test(ch)) return t.charTable9;
  if (/\p{Zl}|\p{Zp}/u.test(ch)) return t.chars55;
  if (/\p{M}/u.test(ch)) return t.chars56;
  if (/\p{Script=Han}/u.test(ch)) return t.chars57;
  if (/\p{Script=Hiragana}/u.test(ch)) return t.chars58;
  if (/\p{Script=Katakana}/u.test(ch)) return t.chars59;
  if (/\p{L}/u.test(ch)) return t.charTable7;
  if (/\p{N}/u.test(ch)) return t.chars60;
  if (/\p{P}/u.test(ch)) return t.chars61;
  if (/\p{Extended_Pictographic}/u.test(ch)) return t.chars62;
  if (/\p{S}/u.test(ch)) return t.chars63;
  if (/\p{Co}/u.test(ch)) return t.chars64;
  if (/\p{Cs}/u.test(ch)) return t.chars65;
  if (/\p{Cn}/u.test(ch)) return t.chars66;
  return t.chars67;
}

export function charInfo(cp: number): CharInfo {
  const ch = String.fromCodePoint(cp);
  const cat = category(ch);
  let name = NAMES[cp] ?? null;
  let kind: CharKind = 'normal';
  if (cp === 0x09 || cp === 0x0a || cp === 0x0d) kind = 'normal';
  else if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f)) {
    kind = 'invisible';
    name ??= t.chars68(codeOf(cp));
  } else if ((cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef)) {
    kind = 'invisible';
    name = t.chars69;
  } else if (cp >= 0xe0000 && cp <= 0xe007f) {
    kind = 'invisible';
    name = t.chars70;
  } else if (cp === 0xfffd) {
    kind = 'notice';
  } else if (name || /\p{Cf}|\p{Zs}|\p{Zl}|\p{Zp}/u.test(ch)) {
    if (cp !== 0x20) kind = 'invisible';
  } else if (cp >= 0xff01 && cp <= 0xff5e) {
    kind = 'notice';
    name = t.chars71;
  } else if (cp >= 0xff61 && cp <= 0xff9f) {
    kind = 'notice';
    name = t.chars72;
  } else if (/\p{Cs}/u.test(ch)) {
    kind = 'notice';
    name = t.chars73;
  }
  if (kind === 'invisible' && !name) name = `${cat} (${codeOf(cp)})`;
  return { cp, ch, code: codeOf(cp), kind, name, category: cat };
}

/** 文字列のコードポイントの一覧 (対になっていないサロゲートも 1 つとして数える) */
export function codePoints(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) out.push(ch.codePointAt(0)!);
  return out;
}

const PICTO = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;

/**
 * 絵文字の一部として正しく使われている、見えない文字か。
 * 例: 👨‍👩‍👧 の間のゼロ幅接合子 (U+200D)、❤️ のあとの異体字セレクタ (U+FE0F)
 */
export function isEmojiPart(prev: string | undefined, cp: number, next: string | undefined): boolean {
  if (cp === 0x200d) return !!prev && !!next && PICTO.test(prev) && PICTO.test(next);
  if (cp === 0xfe0f || cp === 0xfe0e) return !!prev && (PICTO.test(prev) || /[0-9#*]/.test(prev));
  if (cp >= 0xe0020 && cp <= 0xe007f) return !!prev; // 旗の絵文字のタグ
  return false;
}

export type Special = { name: string; code: string; kind: CharKind; count: number; first: number };

/** 見えない文字・注意する文字を数える。first は最初に出てくる位置 (UTF-16 のオフセット) */
export function findSpecials(text: string): Special[] {
  const map = new Map<number, Special>();
  let pos = 0;
  const chars = Array.from(text);
  for (let k = 0; k < chars.length; k++) {
    const ch = chars[k];
    const cp = ch.codePointAt(0)!;
    // 速くするため、ASCII の印字できる文字・改行・タブは調べない
    if (!((cp >= 0x20 && cp < 0x7f) || cp === 0x0a || cp === 0x0d || cp === 0x09)) {
      const info = charInfo(cp);
      // 絵文字の中の ZWJ などは、正しい使い方なので数えない (直前が ZWJ・異体字セレクタのこともあるので、1 つ前の文字で見る)
      if (info.kind !== 'normal' && !isEmojiPart(chars[k - 1], cp, chars[k + 1])) {
        const s = map.get(cp);
        if (s) s.count++;
        else map.set(cp, { name: info.name ?? info.code, code: info.code, kind: info.kind, count: 1, first: pos });
      }
    }
    pos += ch.length;
  }
  return [...map.values()];
}

/** 長さの数え方いろいろ */
export function lengths(text: string): { codePoints: number; utf16: number; utf8: number; graphemes: number | null } {
  let graphemes: number | null = null;
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl && text.length <= 200_000) {
    graphemes = 0;
    for (const _ of new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(text)) graphemes++;
  }
  return { codePoints: codePoints(text).length, utf16: text.length, utf8: new TextEncoder().encode(text).length, graphemes };
}
