import type { JwtView } from '../lib/base64';
import type { UrlParts } from '../lib/url';
import { CopyButton } from './CopyButton';

const CLAIM: Record<string, string> = { iat: '発行 (iat)', nbf: '有効になる日時 (nbf)', exp: '有効期限 (exp)' };

/** JWT のヘッダーとペイロード */
export function JwtPanel({ jwt }: { jwt: JwtView }) {
  return (
    <section className="tool-card">
      <div className="tool-card-head">
        <h2>JWT の中身</h2>
        <p>入力は JWT のようです。ヘッダーとペイロードを Base64 (URL 用) からデコードしました。署名は検証していません。</p>
      </div>
      <div className="tool-card-body two-cols">
        <div>
          <div className="mini-head">
            <h3>ヘッダー</h3>
            <CopyButton text={jwt.header} />
          </div>
          <pre className="code-block">{jwt.header}</pre>
        </div>
        <div>
          <div className="mini-head">
            <h3>ペイロード</h3>
            <CopyButton text={jwt.payload} />
          </div>
          <pre className="code-block">{jwt.payload}</pre>
        </div>
        {jwt.times.length > 0 && (
          <table className="data-table span-2">
            <tbody>
              {jwt.times.map((t) => (
                <tr key={t.claim}>
                  <th>{CLAIM[t.claim]}</th>
                  <td className="mono">{t.value}</td>
                  <td className="mono">{t.iso}</td>
                  <td>{t.local}</td>
                  <td>{t.expired === true ? <span className="badge-ng">期限切れ</span> : t.expired === false ? <span className="badge-ok">期限内</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="hint span-2">署名: {jwt.signatureBytes > 0 ? `${jwt.signatureBytes} バイト` : 'なし'}。トークンはブラウザの外へ送信していません。</p>
      </div>
    </section>
  );
}

/** URL の要素 */
export function UrlPartsPanel({ parts }: { parts: UrlParts }) {
  const rows: [string, string][] = [
    ['スキーム', parts.protocol],
    ['ユーザー', parts.username],
    ['パスワード', parts.password],
    ['ホスト', parts.hostname],
    ['ポート', parts.port],
    ['パス (デコード後)', parts.pathname],
    ['フラグメント (デコード後)', parts.hash],
  ].filter(([, v]) => v !== '') as [string, string][];
  return (
    <section className="tool-card">
      <div className="tool-card-head">
        <h2>URL の要素</h2>
        <p>入力の URL を要素に分けました。クエリ文字列は、名前と値をそれぞれデコードしています (「+」は空白)。</p>
      </div>
      <div className="tool-card-body">
        <table className="data-table kv">
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k}>
                <th>{k}</th>
                <td className="mono wrap">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {parts.params.length > 0 && (
          <>
            <h3 className="sub-title">クエリ パラメーター ({parts.params.length} 個)</h3>
            <table className="data-table">
              <thead>
                <tr>
                  <th>名前</th>
                  <th>値</th>
                </tr>
              </thead>
              <tbody>
                {parts.params.map(([k, v], i) => (
                  <tr key={i}>
                    <td className="mono wrap">{k}</td>
                    <td className="mono wrap">{v === '' ? <span className="sub">(空)</span> : v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </section>
  );
}
