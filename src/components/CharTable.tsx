import { useState } from 'react';
import { toHex, utf8Encode } from '../lib/bytes';
import { charInfo, isEmojiPart, lengths } from '../lib/chars';

const STEP = 300;

/** 文字の内訳: 1 文字ずつ、コードポイント・UTF-8・UTF-16・種類を示す。見えない文字は色を付けて名前を出す */
export function CharTable({ text, title }: { text: string; title: string }) {
  const [limit, setLimit] = useState(STEP);
  const chars = Array.from(text);
  const len = lengths(text);
  return (
    <section className="tool-card">
      <div className="tool-card-head">
        <h2>文字の内訳</h2>
        <p>{title}</p>
      </div>
      <div className="tool-card-body">
        <p className="len-summary">
          {len.graphemes !== null && (
            <span>
              見た目の文字数 <b>{len.graphemes.toLocaleString()}</b>
            </span>
          )}
          <span>
            コードポイント <b>{len.codePoints.toLocaleString()}</b>
          </span>
          <span>
            UTF-16 の長さ (JavaScript の length) <b>{len.utf16.toLocaleString()}</b>
          </span>
          <span>
            UTF-8 のバイト数 <b>{len.utf8.toLocaleString()}</b>
          </span>
        </p>
        {chars.length === 0 ? (
          <p className="hint">文字がありません。</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="num">#</th>
                  <th>文字</th>
                  <th>コードポイント</th>
                  <th>UTF-8</th>
                  <th>UTF-16</th>
                  <th>種類</th>
                </tr>
              </thead>
              <tbody>
                {chars.slice(0, limit).map((ch, i) => {
                  const cp = ch.codePointAt(0)!;
                  const info = charInfo(cp);
                  const emoji = isEmojiPart(chars[i - 1], cp, chars[i + 1]);
                  const kind = emoji ? 'normal' : info.kind;
                  const u16 = Array.from({ length: ch.length }, (_, k) => ch.charCodeAt(k).toString(16).toUpperCase().padStart(4, '0')).join(' ');
                  return (
                    <tr key={i} className={kind !== 'normal' ? `row-${kind}` : undefined}>
                      <td className="num">{i + 1}</td>
                      <td className="ch">
                        {info.kind === 'invisible' || ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r' ? (
                          <span className={kind === 'invisible' ? 'ch-name' : 'ch-name muted'}>{ch === ' ' ? '空白' : info.name ?? info.code}{emoji ? ' (絵文字の一部)' : ''}</span>
                        ) : (
                          ch
                        )}
                      </td>
                      <td className="mono">{info.code}</td>
                      <td className="mono">{toHex(utf8Encode(ch), ' ').toUpperCase()}</td>
                      <td className="mono">{u16}</td>
                      <td>
                        {info.category}
                        {kind === 'notice' && info.name && <span className="sub"> ・ {info.name}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {chars.length > limit && (
          <button type="button" className="more" onClick={() => setLimit(limit + STEP * 3)}>
            さらに表示 (残り {(chars.length - limit).toLocaleString()} 文字)
          </button>
        )}
      </div>
    </section>
  );
}
