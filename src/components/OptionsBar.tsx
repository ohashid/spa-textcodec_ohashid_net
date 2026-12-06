import { CHARSETS, CHARSET_LABEL, type Charset } from '../lib/bytes';
import type { ByteView, Codec, Direction, Settings } from '../lib/codec';

function Check({ checked, onChange, children, title }: { checked: boolean; onChange: (v: boolean) => void; children: string; title?: string }) {
  return (
    <label className="inline" title={title}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <label className="inline">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

const charsetOptions = CHARSETS.map((c) => [c, CHARSET_LABEL[c]] as [Charset, string]);

/** 形式ごと・向きごとの設定 */
export function OptionsBar({ codec, dir, settings, onChange }: { codec: Codec; dir: Direction; settings: Settings; onChange: (s: Settings) => void }) {
  const set = <C extends Codec>(c: C, patch: Partial<Settings[C]>) => onChange({ ...settings, [c]: { ...settings[c], ...patch } });

  if (codec === 'base64') {
    const o = settings.base64;
    if (dir === 'encode') {
      return (
        <div className="options">
          <Select
            label="形式"
            value={o.variant}
            onChange={(v) => set('base64', { variant: v })}
            options={[
              ['standard', '標準 (+ / =)'],
              ['url', 'URL 用 (- _)'],
              ['mime', '76 文字で改行 (MIME)'],
            ]}
          />
          {o.variant === 'url' && (
            <Check checked={o.pad} onChange={(v) => set('base64', { pad: v })}>
              パディング (=) を付ける
            </Check>
          )}
          <Check checked={o.dataUri} onChange={(v) => set('base64', { dataUri: v })} title="data:<種類>;base64,... の形にします (HTML・CSS への埋め込み用)">
            data URI にする
          </Check>
        </div>
      );
    }
    return (
      <div className="options">
        <Select<ByteView>
          label="表示"
          value={o.view}
          onChange={(v) => set('base64', { view: v })}
          options={[['auto', '自動 (テキストなら UTF-8)'], ...charsetOptions.map(([c, l]) => [c, `テキスト (${l})`] as [ByteView, string]), ['hex', '16 進ダンプ']]}
        />
      </div>
    );
  }

  if (codec === 'url') {
    const o = settings.url;
    if (dir === 'encode') {
      return (
        <div className="options">
          <Select
            label="対象"
            value={o.mode}
            onChange={(v) => set('url', { mode: v })}
            options={[
              ['component', 'パラメーターの値など (英数字と - . _ ~ 以外をすべて)'],
              ['uri', 'URL 全体 (/ ? & = などの区切りは残す)'],
              ['form', 'フォームの形式 (空白は +)'],
            ]}
          />
        </div>
      );
    }
    return (
      <div className="options">
        <Check checked={o.plusAsSpace} onChange={(v) => set('url', { plusAsSpace: v })} title="クエリ文字列やフォームの形式では「+」は空白を表します">
          「+」を空白にする
        </Check>
        <Select label="文字コード" value={o.charset} onChange={(v) => set('url', { charset: v })} options={charsetOptions} />
      </div>
    );
  }

  if (codec === 'html') {
    const o = settings.html;
    if (dir === 'encode') {
      return (
        <div className="options">
          <Select
            label="対象"
            value={o.mode}
            onChange={(v) => set('html', { mode: v })}
            options={[
              ['minimal', '& < > " \' だけ'],
              ['nonascii', 'ASCII 以外の文字も数値参照に'],
            ]}
          />
          {o.mode === 'nonascii' && (
            <Select
              label="数値の書き方"
              value={o.numeric}
              onChange={(v) => set('html', { numeric: v })}
              options={[
                ['hex', '16 進数 (&#x3042;)'],
                ['dec', '10 進数 (&#12354;)'],
              ]}
            />
          )}
        </div>
      );
    }
    return (
      <div className="options">
        <span className="hint-inline">名前付き参照 (&amp;hellip; など 2,000 以上) と数値参照をすべて戻します。</span>
      </div>
    );
  }

  const o = settings.unicode;
  if (dir === 'encode') {
    return (
      <div className="options">
        <Select
          label="形式"
          value={o.format}
          onChange={(v) => set('unicode', { format: v })}
          options={[
            ['js', '\\uXXXX (JSON・JavaScript・Java)'],
            ['es6', '\\u{XXXX} (JavaScript ES2015)'],
            ['python', '\\uXXXX と \\UXXXXXXXX (Python・C)'],
            ['codepoint', 'U+XXXX (コードポイント)'],
          ]}
        />
        {o.format !== 'codepoint' && (
          <Check checked={o.nonAsciiOnly} onChange={(v) => set('unicode', { nonAsciiOnly: v })}>
            ASCII の文字はそのまま
          </Check>
        )}
      </div>
    );
  }
  return (
    <div className="options">
      <Check checked={o.simpleEscapes} onChange={(v) => set('unicode', { simpleEscapes: v })} title="\n \t \\ \&quot; などのエスケープも文字に戻します">
        {'\\n \\t などのエスケープも戻す'}
      </Check>
    </div>
  );
}
