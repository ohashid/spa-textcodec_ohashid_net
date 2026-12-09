import type { JwtView } from '../lib/base64';
import type { UrlParts } from '../lib/url';
import { CopyButton } from './CopyButton';
import { t } from '../i18n/core';

const CLAIM: Record<string, string> = { iat: t.extras1, nbf: t.extras2, exp: t.extras3 };

/** JWT のヘッダーとペイロード */
export function JwtPanel({ jwt }: { jwt: JwtView }) {
  return (
    <section className="tool-card">
      <div className="tool-card-head">
        <h2>{t.extras4}</h2>
        <p>{t.extras5}</p>
      </div>
      <div className="tool-card-body two-cols">
        <div>
          <div className="mini-head">
            <h3>{t.extras6}</h3>
            <CopyButton text={jwt.header} />
          </div>
          <pre className="code-block">{jwt.header}</pre>
        </div>
        <div>
          <div className="mini-head">
            <h3>{t.extras7}</h3>
            <CopyButton text={jwt.payload} />
          </div>
          <pre className="code-block">{jwt.payload}</pre>
        </div>
        {jwt.times.length > 0 && (
          <table className="data-table span-2">
            <tbody>
              {jwt.times.map((tm) => (
                <tr key={tm.claim}>
                  <th>{CLAIM[tm.claim]}</th>
                  <td className="mono">{tm.value}</td>
                  <td className="mono">{tm.iso}</td>
                  <td>{tm.local}</td>
                  <td>{tm.expired === true ? <span className="badge-ng">{t.extras8}</span> : tm.expired === false ? <span className="badge-ok">{t.extras9}</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="hint span-2">{jwt.signatureBytes > 0 ? t.extras10(jwt.signatureBytes) : t.extras11}</p>
      </div>
    </section>
  );
}

/** URL の要素 */
export function UrlPartsPanel({ parts }: { parts: UrlParts }) {
  const rows: [string, string][] = [
    [t.extras12, parts.protocol],
    [t.extras13, parts.username],
    [t.extras14, parts.password],
    [t.extras15, parts.hostname],
    [t.extras16, parts.port],
    [t.extras17, parts.pathname],
    [t.extras18, parts.hash],
  ].filter(([, v]) => v !== '') as [string, string][];
  return (
    <section className="tool-card">
      <div className="tool-card-head">
        <h2>{t.extras19}</h2>
        <p>{t.extras20}</p>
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
            <h3 className="sub-title">{t.extras21(parts.params.length)}</h3>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t.extras22}</th>
                  <th>{t.extras23}</th>
                </tr>
              </thead>
              <tbody>
                {parts.params.map(([k, v], i) => (
                  <tr key={i}>
                    <td className="mono wrap">{k}</td>
                    <td className="mono wrap">{v === '' ? <span className="sub">{t.extras24}</span> : v}</td>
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
