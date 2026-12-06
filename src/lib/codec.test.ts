import { describe, expect, it } from 'vitest';
import { decodeBase64, encodeBase64, parseJwt } from './base64';
import { hexDump, looksBinary, utf8Encode } from './bytes';
import { charInfo, findSpecials, lengths } from './chars';
import { DEFAULT_SETTINGS, convert, detect, type Codec, type Direction, type Settings } from './codec';
import { decodeHtml, encodeHtml } from './html';
import { decodeUnicode, encodeUnicode } from './unicode';
import { decodeUrl, encodeUrl, parseUrlParts } from './url';

const s = (patch: Partial<{ [K in keyof Settings]: Partial<Settings[K]> }> = {}): Settings => ({
  base64: { ...DEFAULT_SETTINGS.base64, ...patch.base64 },
  url: { ...DEFAULT_SETTINGS.url, ...patch.url },
  html: { ...DEFAULT_SETTINGS.html, ...patch.html },
  unicode: { ...DEFAULT_SETTINGS.unicode, ...patch.unicode },
});
const run = (c: Codec, d: Direction, input: string, settings = s()) => convert(c, d, input, null, settings);
const sjis = (hex: string) => Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16)));

describe('Base64', () => {
  it('エンコード (基本形・URL 用・パディングなし・MIME)', () => {
    expect(encodeBase64(utf8Encode('hello'), 'standard')).toBe('aGVsbG8=');
    expect(encodeBase64(utf8Encode('日本語'), 'standard')).toBe('5pel5pys6Kqe');
    expect(encodeBase64(Uint8Array.from([0xfb, 0xff, 0xbf]), 'standard')).toBe('+/+/');
    expect(encodeBase64(Uint8Array.from([0xfb, 0xff, 0xbf]), 'url')).toBe('-_-_');
    expect(encodeBase64(utf8Encode('ab'), 'url', false)).toBe('YWI');
    const mime = encodeBase64(new Uint8Array(100), 'mime');
    expect(mime.split('\n').map((l) => l.length)).toEqual([76, 60]);
  });

  it('デコード: 空白・改行・パディングなし・URL 用の文字を受け付ける', () => {
    const dec = (t: string) => {
      const r = decodeBase64(t);
      if (!r.ok) throw new Error(r.error);
      return new TextDecoder().decode(r.bytes);
    };
    expect(dec('aGVs\nbG8=')).toBe('hello');
    expect(dec('aGVsbG8')).toBe('hello');
    expect(dec('5pel5pys6Kqe')).toBe('日本語');
    const r = decodeBase64('-_-_');
    expect(r.ok && Array.from(r.bytes)).toEqual([0xfb, 0xff, 0xbf]);
  });

  it('デコード: 不正な文字・長さの位置と説明', () => {
    const e1 = decodeBase64('aGVs*bG8=');
    expect(!e1.ok && [e1.error.includes('「*」'), e1.pos]).toEqual([true, 4]);
    const e2 = decodeBase64('aGVs\u200bbG8=');
    expect(!e2.ok && e2.error).toContain('ゼロ幅スペース');
    const e3 = decodeBase64('aGVsb');
    expect(!e3.ok && e3.error).toContain('長さ');
    const e4 = decodeBase64('aGU=aGU=');
    expect(!e4.ok && e4.error).toContain('パディング');
  });

  it('data URI の前置きを取り除く', () => {
    const r = decodeBase64('data:image/png;base64,iVBORw0KGgo=');
    expect(r.ok && r.dataUriType).toBe('image/png');
  });

  it('data URI としてエンコードする', () => {
    expect(run('base64', 'encode', 'hi', s({ base64: { dataUri: true } })).text).toBe('data:text/plain;charset=utf-8;base64,aGk=');
  });

  it('バイナリは 16 進ダンプで表示し、文字コードを選べる', () => {
    const r = run('base64', 'decode', 'iVBORw0KGgoAAAANSUhEUg==');
    expect(r.bytes?.shownAsHex).toBe(true);
    expect(r.text).toContain('89 50 4e 47');
    // Shift_JIS の「日本」
    const sj = encodeBase64(sjis('93fa967b'), 'standard');
    expect(run('base64', 'decode', sj).notes.map((n) => n.text).join()).toContain('UTF-8 として正しくない');
    expect(run('base64', 'decode', sj, s({ base64: { view: 'shift_jis' } })).text).toBe('日本');
  });

  it('JWT のヘッダーとペイロードを読む', () => {
    const h = encodeBase64(utf8Encode('{"alg":"HS256","typ":"JWT"}'), 'url', false);
    const p = encodeBase64(utf8Encode('{"sub":"123","name":"太郎","exp":1800000000}'), 'url', false);
    const j = parseJwt(`${h}.${p}.c2ln`, 1_700_000_000_000);
    expect(j?.payload).toContain('"name": "太郎"');
    expect(j?.times[0]).toMatchObject({ claim: 'exp', iso: '2027-01-15T08:00:00Z', expired: false });
    expect(parseJwt('a.b.c')).toBeNull();
  });
});

describe('URL', () => {
  it('エンコードの 3 つのモード', () => {
    const t = "a b&c=d/日?!'()*~";
    expect(encodeUrl(t, 'component').text).toBe('a%20b%26c%3Dd%2F%E6%97%A5%3F%21%27%28%29%2A~');
    expect(encodeUrl(t, 'form').text).toBe('a+b%26c%3Dd%2F%E6%97%A5%3F%21%27%28%29*%7E');
    expect(encodeUrl('https://example.com/パス?q=日本 語#x', 'uri').text).toBe('https://example.com/%E3%83%91%E3%82%B9?q=%E6%97%A5%E6%9C%AC%20%E8%AA%9E#x');
  });

  it('URL 全体のモードでは、すでにある %XX を二重にエンコードしない', () => {
    const r = encodeUrl('https://example.com/a%20b/日', 'uri');
    expect(r.text).toBe('https://example.com/a%20b/%E6%97%A5');
    expect(r.notes[0].text).toContain('二重');
  });

  it('デコード: + の扱い、正しくない %、文字コード', () => {
    expect(decodeUrl('a+b%20c', { plusAsSpace: true, charset: 'utf-8' }).text).toBe('a b c');
    expect(decodeUrl('a+b%20c', { plusAsSpace: false, charset: 'utf-8' }).text).toBe('a+b c');
    const bad = decodeUrl('100%+ok%2', { plusAsSpace: false, charset: 'utf-8' });
    expect([bad.text, bad.badPercent]).toEqual(['100%+ok%2', [3, 7]]);
    expect(decodeUrl('%93%FA%96%7B', { plusAsSpace: true, charset: 'shift_jis' }).text).toBe('日本');
    expect(decodeUrl('%93%FA', { plusAsSpace: true, charset: 'utf-8' }).notes[0].text).toContain('Shift_JIS');
    expect(decodeUrl('日本%E8%AA%9E', { plusAsSpace: true, charset: 'utf-8' }).text).toBe('日本語');
  });

  it('二重にエンコードされた入力を知らせる', () => {
    expect(run('url', 'decode', 'a%2520b')).toMatchObject({ text: 'a%20b', again: true });
  });

  it('URL を要素に分ける', () => {
    const p = parseUrlParts('https://user:pw@example.com:8443/a%20b?q=%E6%97%A5+x&n=1#frag');
    expect(p).toMatchObject({ protocol: 'https', username: 'user', password: '••••', hostname: 'example.com', port: '8443', pathname: '/a b', hash: 'frag' });
    expect(p?.params).toEqual([
      ['q', '日 x'],
      ['n', '1'],
    ]);
    expect(parseUrlParts('not a url')).toBeNull();
  });
});

describe('HTML エンティティ', () => {
  it('エンコード', () => {
    expect(encodeHtml(`<a href="x">'&'</a> 日`, 'minimal')).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt; 日');
    expect(encodeHtml('a 日😀', 'nonascii')).toBe('a &#x65E5;&#x1F600;');
    expect(encodeHtml('日', 'nonascii', 'dec')).toBe('&#26085;');
  });

  it('デコード (名前付き・数値) と注記', () => {
    expect(decodeHtml('&lt;p&gt; &hellip; &#x3042; &#12354; &nbsp;').text).toBe('<p> … あ あ \u00a0');
    const r = decodeHtml('&foo; &copy 2026 &#0;');
    expect(r.text).toBe('&foo; © 2026 \ufffd');
    const t = r.notes.map((n) => n.text).join('\n');
    expect(t).toContain('&foo;');
    expect(t).toContain('&copy');
    expect(t).toContain('&#0;');
  });

  it('二重にエスケープされた入力を知らせる', () => {
    expect(run('html', 'decode', '&amp;lt;b&amp;gt;')).toMatchObject({ text: '&lt;b&gt;', again: true });
  });
});

describe('Unicode エスケープ', () => {
  it('エンコードの形式', () => {
    expect(encodeUnicode('aあ😀', 'js', true)).toBe('a\\u3042\\ud83d\\ude00');
    expect(encodeUnicode('aあ😀', 'js', false)).toBe('\\u0061\\u3042\\ud83d\\ude00');
    expect(encodeUnicode('あ😀', 'es6', true)).toBe('\\u{3042}\\u{1f600}');
    expect(encodeUnicode('あ😀', 'python', true)).toBe('\\u3042\\U0001f600');
    expect(encodeUnicode('aあ😀', 'codepoint', true)).toBe('U+0061 U+3042 U+1F600');
  });

  it('デコード: サロゲートペア・各形式・単純なエスケープ', () => {
    expect(decodeUnicode('\\u3042\\uD83D\\uDE00 \\u{1F600} \\U0001F600 \\x41', true).text).toBe('あ😀 😀 😀 A');
    expect(decodeUnicode('U+3042 U+3044, U+1F600', true).text).toBe('あい😀');
    expect(decodeUnicode('line1\\nline2\\t\\"x\\"', true).text).toBe('line1\nline2\t"x"');
    expect(decodeUnicode('line1\\nline2', false).text).toBe('line1\\nline2');
    expect(decodeUnicode('文字 U+3042 の例', true).text).toBe('文字 あ の例');
  });

  it('対になっていないサロゲートを知らせる', () => {
    const r = decodeUnicode('\\ud83d x', true);
    expect(r.text).toBe('\ufffd x');
    expect(r.notes[0].text).toContain('サロゲート');
  });
});

describe('文字の情報', () => {
  it('見えない文字・紛らわしい文字を見つける', () => {
    const sp = findSpecials('a\u200bb\u3000c\u00a0ＡBOM\ufeff\u200b');
    expect(sp.map((x) => [x.code, x.count])).toEqual([
      ['U+200B', 2],
      ['U+3000', 1],
      ['U+00A0', 1],
      ['U+FF21', 1],
      ['U+FEFF', 1],
    ]);
    // 絵文字の中の ZWJ・異体字セレクタは数えない
    expect(findSpecials('👨\u200d👩\u200d👧 ❤\ufe0f a\u200db')).toEqual([expect.objectContaining({ code: 'U+200D', count: 1 })]);
    expect(charInfo(0x200b).kind).toBe('invisible');
    expect(charInfo(0xff21).name).toBe('全角の英数字・記号');
    expect(charInfo(0x41).kind).toBe('normal');
    expect(charInfo(0x0a).kind).toBe('normal');
  });

  it('長さの数え方', () => {
    expect(lengths('aあ😀👨\u200d👩\u200d👧')).toEqual({ codePoints: 8, utf16: 12, utf8: 1 + 3 + 4 + 18, graphemes: 4 });
  });

  it('16 進ダンプとバイナリの判定', () => {
    expect(hexDump(utf8Encode('ABC'))).toBe('00000000  41 42 43                                          |ABC|');
    expect(looksBinary(Uint8Array.from([0x89, 0x50, 0x00]))).toBe(true);
    expect(looksBinary(utf8Encode('hello\n'))).toBe(false);
  });
});

describe('形式の推定', () => {
  it('入力の形式を推定する', () => {
    expect(detect('a%20b')).toBe('url');
    expect(detect('&lt;p&gt;')).toBe('html');
    expect(detect('\\u3042')).toBe('unicode');
    expect(detect('aGVsbG8gd29ybGQ=')).toBe('base64');
    expect(detect('hello world')).toBeNull();
    expect(detect('password')).toBeNull();
  });
});
