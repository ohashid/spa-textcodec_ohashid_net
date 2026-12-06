import { decodeHTML, decodeHTMLStrict } from 'entities';

export type HtmlMode = 'minimal' | 'nonascii';
export type Note = { level: 'info' | 'warn'; text: string; at?: number };

const MINIMAL: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * HTML の文字参照にする。
 * - minimal: & < > " ' だけ (HTML に埋め込むときに最低限必要なもの)。' は古いブラウザでも使える &#39; にする
 * - nonascii: さらに ASCII 以外の文字も数値文字参照にする (&#x3042; や &#12354;)
 */
export function encodeHtml(text: string, mode: HtmlMode, numeric: 'hex' | 'dec' = 'hex'): string {
  let out = '';
  for (const ch of text) {
    const m = MINIMAL[ch];
    if (m) out += m;
    else if (mode === 'nonascii' && ch.codePointAt(0)! > 0x7e) {
      const cp = ch.codePointAt(0)!;
      out += numeric === 'hex' ? `&#x${cp.toString(16).toUpperCase()};` : `&#${cp};`;
    } else out += ch;
  }
  return out;
}

const REF = /&(#[xX][0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*)(;?)/g;

/**
 * HTML の文字参照をデコードする (HTML の仕様にある 2,000 以上の名前付き参照すべてと、数値文字参照)。
 * 知らない名前・セミコロンのない参照・正しくない数値は、注記で知らせる。
 */
export function decodeHtml(text: string): { text: string; notes: Note[] } {
  const notes: Note[] = [];
  const unknown: string[] = [];
  const noSemicolon: string[] = [];
  const badNumber: string[] = [];
  let unknownAt = -1;
  for (const m of text.matchAll(REF)) {
    const [whole, body, semi] = m;
    if (body.startsWith('#')) {
      const cp = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!semi) noSemicolon.push(whole);
      if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff) || !Number.isFinite(cp)) badNumber.push(whole);
      continue;
    }
    if (semi) {
      if (decodeHTMLStrict(whole) === whole) {
        unknown.push(whole);
        if (unknownAt < 0) unknownAt = m.index!;
      }
    } else if (decodeHTML(whole + 'x') !== whole + 'x') {
      // セミコロンなしでも解釈される古い参照 (&copy や &amp など)
      noSemicolon.push(whole);
    }
  }
  const uniq = (a: string[]) => [...new Set(a)].slice(0, 10).join('  ');
  if (unknown.length > 0) {
    notes.push({ level: 'warn', text: `HTML にない名前の参照があり、そのまま残しました: ${uniq(unknown)}`, at: unknownAt });
  }
  if (noSemicolon.length > 0) {
    notes.push({ level: 'info', text: `セミコロン (;) のない参照を、ブラウザと同じように解釈しました: ${uniq(noSemicolon)}` });
  }
  if (badNumber.length > 0) {
    notes.push({ level: 'warn', text: `文字として正しくない数値文字参照があり、U+FFFD (\ufffd) にしました: ${uniq(badNumber)}` });
  }
  return { text: decodeHTML(text), notes };
}

/** デコードした結果に、まだ文字参照が残っているか (二重にエスケープされていた) */
export function stillHasEntities(text: string): boolean {
  for (const m of text.matchAll(REF)) {
    if (m[2] && decodeHTMLStrict(m[0]) !== m[0]) return true;
  }
  return false;
}
