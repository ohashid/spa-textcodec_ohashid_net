import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AdSlot } from './components/AdSlot';
import { CharTable } from './components/CharTable';
import { CopyButton } from './components/CopyButton';
import { JwtPanel, UrlPartsPanel } from './components/Extras';
import { Notes, type UiNote } from './components/Notes';
import { OptionsBar } from './components/OptionsBar';
import { parseJwt } from './lib/base64';
import { formatBytes } from './lib/bytes';
import { findSpecials, lengths } from './lib/chars';
import { CODEC_LABEL, DEFAULT_SETTINGS, convert, detect, type Codec, type Direction, type InputFile, type Note, type Settings } from './lib/codec';
import { ReadFileError, fileNameFor, readFileBytes, readTextFile, saveBytes, sniffType } from './lib/readFile';
import { parseUrlParts } from './lib/url';

/** localStorage に保存するのは、タブ・向き・設定だけ。入力した内容は保存しない (docs/design.md) */
const STATE_KEY = 'textcodec.state';
const CODECS: Codec[] = ['base64', 'url', 'html', 'unicode'];

type Saved = { codec: Codec; dir: Direction; settings: Settings };

function loadState(): Saved {
  const d: Saved = { codec: 'base64', dir: 'encode', settings: DEFAULT_SETTINGS };
  try {
    const v = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null');
    if (v && typeof v === 'object') {
      if (CODECS.includes(v.codec)) d.codec = v.codec;
      if (v.dir === 'encode' || v.dir === 'decode') d.dir = v.dir;
      if (v.settings && typeof v.settings === 'object') {
        // 項目が増えても壊れないよう、既定値に上書きする
        const s = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
        for (const c of CODECS) s[c] = { ...DEFAULT_SETTINGS[c], ...(typeof v.settings[c] === 'object' ? v.settings[c] : {}) };
        d.settings = s as Settings;
      }
    }
  } catch {
    /* 無視 */
  }
  return d;
}

const DESCRIPTION: Record<Codec, Record<Direction, string>> = {
  base64: {
    encode: 'テキスト (UTF-8) やファイルを Base64 にします。',
    decode: 'Base64 を元のテキストやデータに戻します。JWT なら中身も表示します。',
  },
  url: {
    encode: '文字を %XX の形 (パーセントエンコード、UTF-8) にします。',
    decode: '%XX の形を文字に戻します。URL なら要素にも分けます。',
  },
  html: {
    encode: '& < > などを &amp; &lt; &gt; の形 (文字参照) にします。',
    decode: '&amp;lt; や &amp;#x3042; などの文字参照を文字に戻します。',
  },
  unicode: {
    encode: '文字を \\u3042 などのエスケープや U+3042 の形にします。',
    decode: '\\u3042・\\u{1F600}・U+3042 などを文字に戻します。',
  },
};

function toUi(notes: Note[], onJump: (pos: number) => void): UiNote[] {
  return notes.map((n) => ({
    level: n.level,
    text:
      n.at !== undefined && n.at >= 0 ? (
        <>
          {n.text}{' '}
          <button type="button" className="link-btn" onClick={() => onJump(n.at!)}>
            位置へ移動
          </button>
        </>
      ) : (
        n.text
      ),
  }));
}

/** 見えない文字・紛らわしい文字の注記 */
function specialsNotes(text: string, where: string, onJump?: (pos: number) => void): UiNote[] {
  if (text.length > 2_000_000) return [];
  const sp = findSpecials(text);
  const inv = sp.filter((s) => s.kind === 'invisible');
  const notice = sp.filter((s) => s.kind === 'notice');
  const list = (a: typeof sp) => a.map((s) => `${s.name} (${s.code}) ${s.count} 個`).join('、');
  const out: UiNote[] = [];
  if (inv.length > 0) {
    out.push({
      level: 'warn',
      text: (
        <>
          {where}に見えない文字があります: {list(inv)}。{' '}
          {onJump && (
            <button type="button" className="link-btn" onClick={() => onJump(Math.min(...inv.map((s) => s.first)))}>
              最初の位置へ移動
            </button>
          )}
        </>
      ),
    });
  }
  if (notice.length > 0) out.push({ level: 'info', text: `${where}に注意が必要な文字があります: ${list(notice)}。` });
  return out;
}

export default function App() {
  const initial = useMemo(loadState, []);
  const [codec, setCodec] = useState<Codec>(initial.codec);
  const [dir, setDir] = useState<Direction>(initial.dir);
  const [settings, setSettings] = useState<Settings>(initial.settings);
  const [input, setInput] = useState('');
  const [file, setFile] = useState<InputFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ codec, dir, settings }));
    } catch {
      /* 無視 */
    }
  }, [codec, dir, settings]);

  // ファイルを使うのは、Base64 のエンコードのときだけ
  const fileMode = codec === 'base64' && dir === 'encode';
  const activeFile = fileMode ? file : null;

  const deferred = useDeferredValue(input);
  const result = useMemo(() => (deferred === '' && !activeFile ? null : convert(codec, dir, deferred, activeFile, settings)), [codec, dir, deferred, activeFile, settings]);
  const output = result?.text ?? null;

  const detected = useMemo(() => (dir === 'decode' ? detect(deferred) : null), [dir, deferred]);
  const jwt = useMemo(() => (codec === 'base64' && dir === 'decode' ? parseJwt(deferred) : null), [codec, dir, deferred]);
  const urlParts = useMemo(() => (codec === 'url' ? parseUrlParts(dir === 'decode' ? deferred : (output ?? '')) : null), [codec, dir, deferred, output]);
  const len = useMemo(() => (input.length <= 2_000_000 ? lengths(input) : null), [input]);

  const jumpTo = (pos: number) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const p = Math.min(Math.max(pos, 0), ta.value.length);
    ta.focus();
    ta.setSelectionRange(p, Math.min(p + 1, ta.value.length));
    const line = ta.value.slice(0, p).split('\n').length;
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18;
    ta.scrollTop = Math.max(0, (line - 1) * lh - ta.clientHeight / 3);
  };

  const openFile = async (f: File) => {
    try {
      if (fileMode) {
        const bytes = await readFileBytes(f);
        setFile({ name: f.name, type: f.type || sniffType(bytes) || '', bytes });
      } else {
        setInput(await readTextFile(f));
        setFile(null);
      }
      setFileError(null);
    } catch (e) {
      setFileError(e instanceof ReadFileError ? `${f.name}: ${e.message}` : `${f.name} を読み込めませんでした。`);
    }
  };
  const openFileRef = useRef(openFile);
  openFileRef.current = openFile;

  // ファイルは、画面のどこにドロップしても読み込む
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = 'copy';
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const f = e.dataTransfer!.files[0];
      if (f) void openFileRef.current(f);
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  const swap = () => {
    if (output === null || result?.bytes?.shownAsHex) return;
    setInput(output);
    setFile(null);
    setDir(dir === 'encode' ? 'decode' : 'encode');
    textareaRef.current?.focus();
  };

  // 入力の注記
  const inputNotes: UiNote[] = [];
  if (fileError) inputNotes.push({ level: 'error', text: fileError });
  if (result?.error) {
    inputNotes.push({
      level: 'error',
      text: (
        <>
          {result.error.message}{' '}
          {result.error.pos >= 0 && result.error.pos < deferred.length && (
            <button type="button" className="link-btn" onClick={() => jumpTo(result.error!.pos)}>
              位置へ移動
            </button>
          )}
        </>
      ),
    });
  }
  if (detected && detected !== codec && (result?.error || output === deferred)) {
    inputNotes.push({
      level: 'info',
      text: (
        <>
          入力は {CODEC_LABEL[detected]} でエンコードされているようです。{' '}
          <button type="button" onClick={() => setCodec(detected)}>
            {CODEC_LABEL[detected]} のタブでデコードする
          </button>
        </>
      ),
    });
  }
  if (!activeFile && dir === 'encode') inputNotes.push(...specialsNotes(deferred, '入力', jumpTo));

  // 出力の注記
  const outputNotes: UiNote[] = result ? toUi(result.notes, jumpTo) : [];
  if (result?.again && output !== null) {
    outputNotes.push({
      level: 'info',
      text: (
        <>
          結果に、まだ {CODEC_LABEL[codec]} でエンコードされた部分があります (二重にエンコードされていた可能性があります)。{' '}
          <button type="button" onClick={() => setInput(output)}>
            もう一度デコードする
          </button>
        </>
      ),
    });
  }
  if (dir === 'decode' && output !== null && !result?.bytes?.shownAsHex) outputNotes.push(...specialsNotes(output, '結果'));

  const plain = dir === 'encode' ? deferred : (output ?? '');

  return (
    <div className="app">
      <header className="app-head">
        <h1>エンコード・デコード ツール</h1>
        <p className="tagline">
          Base64・URL・HTML エンティティ・Unicode の各エンコードとデコードをします。入力した内容はブラウザ内で処理し、サーバーへの送信や保存はしません
          (広告配信のため Google のスクリプトを読み込みます)。
        </p>
      </header>

      <AdSlot slot={import.meta.env.VITE_AD_SLOT_TOP} position="top" />

      <div className="tabs" role="tablist" aria-label="形式">
        {CODECS.map((c) => (
          <button key={c} type="button" role="tab" aria-selected={codec === c} onClick={() => setCodec(c)}>
            {CODEC_LABEL[c]}
          </button>
        ))}
      </div>

      <div className="dir-bar">
        <div className="seg" role="radiogroup" aria-label="向き">
          {(['encode', 'decode'] as const).map((d) => (
            <button key={d} type="button" role="radio" aria-checked={dir === d} className={dir === d ? 'on' : ''} onClick={() => setDir(d)}>
              {d === 'encode' ? 'エンコード' : 'デコード'}
            </button>
          ))}
        </div>
        <p className="dir-desc">{DESCRIPTION[codec][dir]}</p>
      </div>

      <div className={`workspace${deferred !== input ? ' stale' : ''}`}>
        <section className="pane" aria-labelledby="input-title">
          <div className="pane-head">
            <h2 id="input-title">入力</h2>
            <span className="spacer" />
            <button type="button" onClick={() => fileRef.current?.click()}>
              ファイルを開く…
            </button>
            <input
              ref={fileRef}
              type="file"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void openFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={input === '' && !activeFile}
              onClick={() => {
                setInput('');
                setFile(null);
                setFileError(null);
                textareaRef.current?.focus();
              }}
            >
              クリア
            </button>
          </div>
          {activeFile ? (
            <div className="file-box">
              <p>
                <b>{activeFile.name}</b>
                <br />
                <span className="sub">
                  {formatBytes(activeFile.bytes.length)}
                  {activeFile.type && ` ・ ${activeFile.type}`}
                </span>
              </p>
              <p className="sub">ファイルの中身 (バイト列) をそのまま Base64 にしています。</p>
              <button type="button" onClick={() => setFile(null)}>
                ファイルをやめて、テキストを入力する
              </button>
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              className="code"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              aria-label="入力"
              placeholder={
                dir === 'encode'
                  ? `ここにエンコードするテキストを入力します。${fileMode ? '\nファイルを開くと、ファイルそのものを Base64 にします。' : ''}\nファイルは、この画面のどこにドラッグ & ドロップしても読み込めます。`
                  : 'ここにデコードするテキストを貼り付けます。\nファイルは、この画面のどこにドラッグ & ドロップしても読み込めます。'
              }
            />
          )}
          <div className="pane-foot">
            {len && !activeFile && (
              <>
                <span>{len.codePoints.toLocaleString()} 文字</span>
                <span>UTF-8 で {len.utf8.toLocaleString()} バイト</span>
              </>
            )}
            <span className="spacer" />
            <span>ファイルはドラッグ & ドロップでも読み込めます</span>
          </div>
          <Notes notes={inputNotes} />
        </section>

        <section className="pane" aria-labelledby="output-title">
          <div className="pane-head">
            <h2 id="output-title">出力</h2>
            <span className="spacer" />
            <CopyButton text={output ?? ''} disabled={output === null} />
            {result?.bytes && (
              <button type="button" onClick={() => saveBytes(result.bytes!.data, fileNameFor(result.bytes!.type ?? sniffType(result.bytes!.data)), result.bytes!.type)}>
                ファイルとして保存
              </button>
            )}
            <button type="button" disabled={output === null || !!result?.bytes?.shownAsHex} onClick={swap} title="出力を入力に移し、エンコードとデコードを入れ替えます">
              ⇄ 逆に変換
            </button>
          </div>
          <OptionsBar codec={codec} dir={dir} settings={settings} onChange={setSettings} />
          <textarea className="code output" value={output ?? ''} readOnly spellCheck={false} aria-label="出力" placeholder="入力すると、ここに結果が表示されます。" />
          <div className="pane-foot">
            {output !== null && <span>{output.length.toLocaleString()} 文字</span>}
            {result?.bytes && <span>デコードしたデータ: {formatBytes(result.bytes.data.length)}</span>}
          </div>
          <Notes notes={outputNotes} />
        </section>
      </div>

      {jwt && <JwtPanel jwt={jwt} />}
      {urlParts && <UrlPartsPanel parts={urlParts} />}
      {codec === 'unicode' && <CharTable text={plain} title={dir === 'encode' ? '入力の文字を 1 文字ずつ示します。見えない文字・紛らわしい文字には色を付けています。' : 'デコードした結果の文字を 1 文字ずつ示します。'} />}

      <AdSlot slot={import.meta.env.VITE_AD_SLOT_BOTTOM} position="bottom" />

      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          <p>{fileMode ? 'ここにドロップすると、ファイルを Base64 にします' : 'ここにドロップすると、ファイルを入力に読み込みます'}</p>
        </div>
      )}

      <footer className="app-foot">
        <span>変換結果の正確さは保証しません。本番環境の設定など重要なものは、ほかの方法での確認もあわせて行ってください。</span>
        <nav className="foot-links">
          <a href="https://ohashid.net/">ohashid.net ツール一覧</a>
          <a href="https://ohashid.net/privacy.html">プライバシーポリシー</a>
        </nav>
      </footer>
    </div>
  );
}
