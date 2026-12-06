/**
 * 文字の情報。見えない文字・紛らわしい文字 (コピー & ペーストで紛れ込み、設定ファイルやコマンドで問題になりやすいもの) を見分ける。
 */

const NAMES: Record<number, string> = {
  0x00: 'NUL (ヌル文字)',
  0x09: 'タブ',
  0x0a: '改行 (LF)',
  0x0d: '復帰 (CR)',
  0x1b: 'ESC (エスケープ)',
  0x7f: 'DEL',
  0x85: '次行 (NEL)',
  0xa0: 'ノーブレークスペース (NBSP)',
  0xad: 'ソフトハイフン',
  0x034f: '書記素結合子 (CGJ)',
  0x061c: 'アラビア文字マーク',
  0x115f: 'ハングル初声フィラー',
  0x1160: 'ハングル中声フィラー',
  0x180e: 'モンゴル母音区切り',
  0x2000: 'EN QUAD (幅のある空白)',
  0x2001: 'EM QUAD (幅のある空白)',
  0x2002: 'EN SPACE (幅のある空白)',
  0x2003: 'EM SPACE (幅のある空白)',
  0x2004: '1/3 EM の空白',
  0x2005: '1/4 EM の空白',
  0x2006: '1/6 EM の空白',
  0x2007: '数字幅の空白',
  0x2008: '句読点幅の空白',
  0x2009: '細い空白 (THIN SPACE)',
  0x200a: 'ごく細い空白 (HAIR SPACE)',
  0x200b: 'ゼロ幅スペース (ZWSP)',
  0x200c: 'ゼロ幅非接合子 (ZWNJ)',
  0x200d: 'ゼロ幅接合子 (ZWJ)',
  0x200e: '左から右へのマーク (LRM)',
  0x200f: '右から左へのマーク (RLM)',
  0x2028: '行区切り (LINE SEPARATOR)',
  0x2029: '段落区切り (PARAGRAPH SEPARATOR)',
  0x202a: '双方向テキストの制御 (LRE)',
  0x202b: '双方向テキストの制御 (RLE)',
  0x202c: '双方向テキストの制御 (PDF)',
  0x202d: '双方向テキストの制御 (LRO)',
  0x202e: '双方向テキストの制御 (RLO、文字の向きを逆にする)',
  0x202f: '狭いノーブレークスペース',
  0x205f: '数学用の空白',
  0x2060: '単語結合子 (WJ)',
  0x2061: '不可視の関数適用',
  0x2062: '不可視の乗算',
  0x2063: '不可視の区切り',
  0x2064: '不可視の加算',
  0x2066: '双方向テキストの分離 (LRI)',
  0x2067: '双方向テキストの分離 (RLI)',
  0x2068: '双方向テキストの分離 (FSI)',
  0x2069: '双方向テキストの分離 (PDI)',
  0x3000: '全角スペース',
  0x3164: 'ハングルフィラー',
  0xfeff: 'BOM / ゼロ幅ノーブレークスペース',
  0xfffc: 'オブジェクト置換文字',
  0xfffd: '置換文字 (文字化けの印)',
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
  if (/\p{Cc}/u.test(ch)) return '制御文字';
  if (/\p{Cf}/u.test(ch)) return '書式制御 (見えない)';
  if (/\p{Zs}/u.test(ch)) return '空白';
  if (/\p{Zl}|\p{Zp}/u.test(ch)) return '区切り';
  if (/\p{M}/u.test(ch)) return '結合文字';
  if (/\p{Script=Han}/u.test(ch)) return '漢字';
  if (/\p{Script=Hiragana}/u.test(ch)) return 'ひらがな';
  if (/\p{Script=Katakana}/u.test(ch)) return 'カタカナ';
  if (/\p{L}/u.test(ch)) return '文字';
  if (/\p{N}/u.test(ch)) return '数字';
  if (/\p{P}/u.test(ch)) return '句読点';
  if (/\p{Extended_Pictographic}/u.test(ch)) return '絵文字';
  if (/\p{S}/u.test(ch)) return '記号';
  if (/\p{Co}/u.test(ch)) return '私用領域';
  if (/\p{Cs}/u.test(ch)) return 'サロゲート (対になっていない)';
  if (/\p{Cn}/u.test(ch)) return '未割り当て';
  return 'その他';
}

export function charInfo(cp: number): CharInfo {
  const ch = String.fromCodePoint(cp);
  const cat = category(ch);
  let name = NAMES[cp] ?? null;
  let kind: CharKind = 'normal';
  if (cp === 0x09 || cp === 0x0a || cp === 0x0d) kind = 'normal';
  else if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f)) {
    kind = 'invisible';
    name ??= `制御文字 (${codeOf(cp)})`;
  } else if ((cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef)) {
    kind = 'invisible';
    name = '異体字セレクタ';
  } else if (cp >= 0xe0000 && cp <= 0xe007f) {
    kind = 'invisible';
    name = 'タグ文字';
  } else if (cp === 0xfffd) {
    kind = 'notice';
  } else if (name || /\p{Cf}|\p{Zs}|\p{Zl}|\p{Zp}/u.test(ch)) {
    if (cp !== 0x20) kind = 'invisible';
  } else if (cp >= 0xff01 && cp <= 0xff5e) {
    kind = 'notice';
    name = '全角の英数字・記号';
  } else if (cp >= 0xff61 && cp <= 0xff9f) {
    kind = 'notice';
    name = '半角カナ';
  } else if (cat === 'サロゲート (対になっていない)') {
    kind = 'notice';
    name = '対になっていないサロゲート';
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
