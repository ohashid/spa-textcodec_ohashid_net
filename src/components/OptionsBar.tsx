import { CHARSETS, CHARSET_LABEL, type Charset } from '../lib/bytes';
import type { ByteView, Codec, Direction, Settings } from '../lib/codec';
import { t } from '../i18n/core';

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
            label={t.app24}
            value={o.variant}
            onChange={(v) => set('base64', { variant: v })}
            options={[
              ['standard', t.optionsBar1],
              ['url', t.optionsBar2],
              ['mime', t.optionsBar3],
            ]}
          />
          {o.variant === 'url' && (
            <Check checked={o.pad} onChange={(v) => set('base64', { pad: v })}>{t.optionsBar4}</Check>
          )}
          <Check checked={o.dataUri} onChange={(v) => set('base64', { dataUri: v })} title={t.optionsBar5}>{t.optionsBar6}</Check>
        </div>
      );
    }
    return (
      <div className="options">
        <Select<ByteView>
          label={t.optionsBar7}
          value={o.view}
          onChange={(v) => set('base64', { view: v })}
          options={[['auto', t.optionsBar8], ...charsetOptions.map(([c, l]) => [c, t.optionsBar9(l)] as [ByteView, string]), ['hex', t.optionsBar10]]}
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
            label={t.optionsBar11}
            value={o.mode}
            onChange={(v) => set('url', { mode: v })}
            options={[
              ['component', t.optionsBar12],
              ['uri', t.optionsBar13],
              ['form', t.optionsBar14],
            ]}
          />
        </div>
      );
    }
    return (
      <div className="options">
        <Check checked={o.plusAsSpace} onChange={(v) => set('url', { plusAsSpace: v })} title={t.optionsBar15}>{t.optionsBar16}</Check>
        <Select label={t.optionsBar17} value={o.charset} onChange={(v) => set('url', { charset: v })} options={charsetOptions} />
      </div>
    );
  }

  if (codec === 'html') {
    const o = settings.html;
    if (dir === 'encode') {
      return (
        <div className="options">
          <Select
            label={t.optionsBar11}
            value={o.mode}
            onChange={(v) => set('html', { mode: v })}
            options={[
              ['minimal', t.optionsBar18],
              ['nonascii', t.optionsBar19],
            ]}
          />
          {o.mode === 'nonascii' && (
            <Select
              label={t.optionsBar20}
              value={o.numeric}
              onChange={(v) => set('html', { numeric: v })}
              options={[
                ['hex', t.optionsBar21],
                ['dec', t.optionsBar22],
              ]}
            />
          )}
        </div>
      );
    }
    return (
      <div className="options">
        <span className="hint-inline">{t.optionsBar23}</span>
      </div>
    );
  }

  const o = settings.unicode;
  if (dir === 'encode') {
    return (
      <div className="options">
        <Select
          label={t.app24}
          value={o.format}
          onChange={(v) => set('unicode', { format: v })}
          options={[
            ['js', t.optionsBar24],
            ['es6', '\\u{XXXX} (JavaScript ES2015)'],
            ['python', t.optionsBar25],
            ['codepoint', t.optionsBar26],
          ]}
        />
        {o.format !== 'codepoint' && (
          <Check checked={o.nonAsciiOnly} onChange={(v) => set('unicode', { nonAsciiOnly: v })}>{t.optionsBar27}</Check>
        )}
      </div>
    );
  }
  return (
    <div className="options">
      <Check checked={o.simpleEscapes} onChange={(v) => set('unicode', { simpleEscapes: v })} title={t.optionsBar28}>
        {t.optionsBar29}
      </Check>
    </div>
  );
}
