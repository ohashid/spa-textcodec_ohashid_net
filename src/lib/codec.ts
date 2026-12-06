import { decodeBase64, encodeBase64, parseJwt, type Base64Variant } from './base64';
import { CHARSET_LABEL, decodeBytes, formatBytes, hasLoneSurrogate, hexDump, looksBinary, utf8Encode, type Charset } from './bytes';
import { decodeHtml, encodeHtml, stillHasEntities, type HtmlMode } from './html';
import { decodeUnicode, encodeUnicode, type UnicodeFormat } from './unicode';
import { decodeUrl, encodeUrl, type UrlMode } from './url';

export type Codec = 'base64' | 'url' | 'html' | 'unicode';
export type Direction = 'encode' | 'decode';
export type Note = { level: 'info' | 'warn'; text: string; at?: number };

export const CODEC_LABEL: Record<Codec, string> = {
  base64: 'Base64',
  url: 'URL',
  html: 'HTML エンティティ',
  unicode: 'Unicode',
};

/** デコードした結果の表示: auto はテキストかバイナリかを自動で判断する */
export type ByteView = 'auto' | Charset | 'hex';

export type Settings = {
  base64: { variant: Base64Variant; pad: boolean; dataUri: boolean; view: ByteView };
  url: { mode: UrlMode; plusAsSpace: boolean; charset: Charset };
  html: { mode: HtmlMode; numeric: 'hex' | 'dec' };
  unicode: { format: UnicodeFormat; nonAsciiOnly: boolean; simpleEscapes: boolean };
};

export const DEFAULT_SETTINGS: Settings = {
  base64: { variant: 'standard', pad: true, dataUri: false, view: 'auto' },
  url: { mode: 'component', plusAsSpace: true, charset: 'utf-8' },
  html: { mode: 'minimal', numeric: 'hex' },
  unicode: { format: 'js', nonAsciiOnly: true, simpleEscapes: true },
};

/** Base64 でエンコードするファイル */
export type InputFile = { name: string; type: string; bytes: Uint8Array };

export type Result = {
  /** 出力。エラーなら null */
  text: string | null;
  error?: { message: string; pos: number };
  notes: Note[];
  /** Base64 のデコード結果のバイト列 (ファイルとして保存できる) */
  bytes?: { data: Uint8Array; type: string | null; shownAsHex: boolean };
  /** デコードした結果が、まだ同じ形式でエンコードされているように見える (二重のエンコード) */
  again?: boolean;
};

function bytesToView(bytes: Uint8Array, view: ByteView): { text: string; notes: Note[]; hex: boolean } {
  const notes: Note[] = [];
  if (view === 'hex' || (view === 'auto' && looksBinary(bytes))) {
    if (view === 'auto') notes.push({ level: 'info', text: `テキストではない (バイナリの) データのようなので、16 進ダンプで表示しています (${formatBytes(bytes.length)})。「ファイルとして保存」で元のデータを保存できます。` });
    return { text: hexDump(bytes), notes, hex: true };
  }
  const charset: Charset = view === 'auto' ? 'utf-8' : view;
  const d = decodeBytes(bytes, charset);
  if (d.invalid) {
    notes.push({
      level: 'warn',
      text: `${CHARSET_LABEL[charset]} として正しくないバイトがあり、U+FFFD (\ufffd) に置き換えました。文字化けしている場合は、表示する文字コードを変えるか、16 進ダンプで確認してください。`,
    });
  }
  return { text: d.text, notes, hex: false };
}

export function convert(codec: Codec, dir: Direction, input: string, file: InputFile | null, s: Settings): Result {
  switch (codec) {
    case 'base64': {
      const o = s.base64;
      if (dir === 'encode') {
        const notes: Note[] = [];
        if (!file && hasLoneSurrogate(input)) notes.push({ level: 'warn', text: '対になっていないサロゲートがあり、UTF-8 にできないため U+FFFD (\ufffd) としてエンコードしました。' });
        const bytes = file ? file.bytes : utf8Encode(input);
        let text = encodeBase64(bytes, o.variant, o.pad);
        if (o.dataUri) text = `data:${file ? file.type || 'application/octet-stream' : 'text/plain;charset=utf-8'};base64,${text.replace(/\n/g, '')}`;
        if (!file && /[^\x00-\x7f]/.test(input)) notes.push({ level: 'info', text: 'テキストは UTF-8 のバイト列にしてからエンコードしています。' });
        return { text, notes };
      }
      const jwt = parseJwt(input);
      if (jwt) {
        return { text: jwt.payload, notes: [{ level: 'info', text: '入力は JWT (ヘッダー.ペイロード.署名) なので、ペイロードをデコードして出力しています。ヘッダーと日時は下の「JWT の中身」にあります。' }] };
      }
      const d = decodeBase64(input);
      if (!d.ok) return { text: null, error: { message: d.error, pos: d.pos }, notes: [] };
      const v = bytesToView(d.bytes, o.view);
      const notes: Note[] = [...d.notes, ...v.notes];
      const again = !v.hex && v.text.length >= 16 && /^[A-Za-z0-9+/]+={0,2}$/.test(v.text.trim()) && v.text.trim().length % 4 === 0;
      return { text: v.text, notes, bytes: { data: d.bytes, type: d.dataUriType, shownAsHex: v.hex }, again };
    }
    case 'url': {
      const o = s.url;
      if (dir === 'encode') {
        const r = encodeUrl(input, o.mode);
        return { text: r.text, notes: r.notes };
      }
      const r = decodeUrl(input, { plusAsSpace: o.plusAsSpace, charset: o.charset });
      const notes: Note[] = r.notes.map((n) => (n.text.includes('「%」') ? { ...n, at: r.badPercent[0] } : n));
      return { text: r.text, notes, again: /%[0-9A-Fa-f]{2}/.test(r.text) };
    }
    case 'html': {
      const o = s.html;
      if (dir === 'encode') return { text: encodeHtml(input, o.mode, o.numeric), notes: [] };
      const r = decodeHtml(input);
      return { text: r.text, notes: r.notes, again: stillHasEntities(r.text) };
    }
    case 'unicode': {
      const o = s.unicode;
      if (dir === 'encode') return { text: encodeUnicode(input, o.format, o.nonAsciiOnly), notes: [] };
      const r = decodeUnicode(input, o.simpleEscapes);
      return { text: r.text, notes: r.notes, again: /\\u[0-9A-Fa-f]{4}/.test(r.text) };
    }
  }
}

/** 入力がどの形式でエンコードされているように見えるか (デコードのときに、ほかのタブを勧めるため) */
export function detect(input: string): Codec | null {
  const t = input.trim();
  if (t === '') return null;
  if (parseJwt(t)) return 'base64';
  if (/\\u[0-9A-Fa-f]{4}|\\u\{[0-9A-Fa-f]+\}|\\U[0-9A-Fa-f]{8}|^\s*U\+[0-9A-Fa-f]{4}/.test(t)) return 'unicode';
  if (/&(#[xX][0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/.test(t) && stillHasEntities(t)) return 'html';
  if (/%[0-9A-Fa-f]{2}/.test(t)) return 'url';
  const compact = t.replace(/\s+/g, '');
  if (/^data:[^,]*;base64,/i.test(compact)) return 'base64';
  if (compact.length >= 8 && /^[A-Za-z0-9+/_-]+={0,2}$/.test(compact) && /[0-9+/=_-]|[a-z].*[A-Z]|[A-Z].*[a-z]/.test(compact)) {
    const d = decodeBase64(compact);
    if (d.ok && d.notes.every((n) => n.level !== 'warn')) return 'base64';
  }
  return null;
}
