# エンコード・デコード ツール (spa-textcodec)

Base64・URL (パーセントエンコード)・HTML エンティティ・Unicode エスケープのエンコードとデコードを、ブラウザだけで行う SPA。
変換はすべてブラウザ内で行い、入力した内容をサーバーへ送信・保存する処理はない。
ただし、広告 (Google AdSense) のため Google のスクリプトを読み込む。

## 機能

| 形式 | エンコード | デコード |
|---|---|---|
| Base64 | 標準・URL 用 (パディングの有無)・76 文字で改行 (MIME)・data URI。ファイルそのもの (10 MB まで) も | 空白・改行・パディングなしも可。バイナリは 16 進ダンプで表示し、ファイルとして保存できる。文字コード (Shift_JIS など) を選べる。JWT ならヘッダー・ペイロード・有効期限を表示 |
| URL | パラメーターの値など (RFC 3986)・URL 全体・フォームの形式 (空白は +) | 「+」の扱いと文字コードを選べる。URL なら要素とクエリ パラメーターの一覧を表示 |
| HTML エンティティ | & < > " ' だけ、または ASCII 以外も数値参照に | 名前付き参照 (2,000 以上) と数値参照のすべて。知らない参照などを知らせる |
| Unicode | \uXXXX・\u{…}・\UXXXXXXXX・U+XXXX | 上のすべてと \xXX・\n など。文字の内訳 (コードポイント・UTF-8・UTF-16・種類) を表示 |

- 見えない文字 (ゼロ幅スペース・全角スペース・NBSP・BOM など) や全角英数字を知らせる。
- 二重にエンコードされた入力を見つけて、もう一度デコードできる。入力の形式を推定して、合うタブを勧める。
- 入力した内容は、localStorage にも URL にも入れない。localStorage に保存するのは、タブ・向き・設定 (`textcodec.state`) だけ。
- 実行時の依存は react と [entities](https://github.com/fb55/entities) (HTML エンティティのデコード) だけ。

## 開発

Node.js が必要。

```bash
npm install
npm run dev        # 開発サーバー (http://localhost:5173)
npm test           # ロジックのテスト (Vitest)
npm run build      # 型チェックとビルド (dist/ に出力)
npm run preview    # ビルド結果の確認 (http://localhost:4173)
```

## デプロイ

インフラ (S3 + CloudFront) は `1-s3-spa.yml` で作る (既定値はこのツール用)。作成手順とキャッシュ設定の考え方は [how-to-deploy.md](how-to-deploy.md) を参照。
(`1-s3-spa.yml` のコメントにある `README.md` は、`how-to-deploy.md` のことを指す。)

```bash
# スタックの作成 (初回だけ)
aws cloudformation deploy --profile ohashid2-admin --region ap-northeast-1 \
  --template-file 1-s3-spa.yml --stack-name spa-textcodec-ohashid-net

# ビルドとアップロード
AWS_PROFILE=ohashid2-admin AWS_REGION=ap-northeast-1 STACK_NAME=spa-textcodec-ohashid-net scripts/deploy.sh
```

| オプション | 内容 |
|---|---|
| `--skip-build` | ビルドとテストをせず、今の `dist/` をそのまま上げる |
| `--invalidate` | 最後に `/index.html` の invalidation を作る (通常は不要) |

### 本番環境

| 項目 | 値 |
|---|---|
| URL | https://spa-textcodec.ohashid.net |
| AWS アカウント / プロファイル | 585768154407 / `ohashid2-admin` (MFA が必要) |
| リージョン / スタック名 | `ap-northeast-1` / `spa-textcodec-ohashid-net` |
| パラメータ | AppName `spa-textcodec`、DistributionCNAME `spa-textcodec.ohashid.net`、ACM 証明書はほかのツールと同じ (`*.ohashid.net`、us-east-1) |
| S3 バケット | `bucket-spa-textcodec-585768154407-ap-northeast-1` (ログ: `bucket-spa-textcodec-logs-585768154407-ap-northeast-1`) |
| CloudFront | `ELF2ANVHS2P7E` (`d2jjwud7doe1jg.cloudfront.net`) |
| DNS | `ohashid.net` のホストゾーンは別アカウント (307706663051、プロファイル `ohashid-admin`)。`spa-textcodec.ohashid.net` の A / AAAA の ALIAS レコードを、スタックの Output `DistributionDomain` に向けて手動で作った (2026-12-06、テンプレートの管理外) |

## 広告 (Google AdSense)

ほかのツールと同じ。`index.html` の `<head>` に AdSense のコード (`ca-pub-4891652781987475`) を入れ、ヘッダーの下とフッターの上に広告ユニットを置く (`src/components/AdSlot.tsx`)。
広告ユニットはほかのツールのものを使い回す。ID はビルド時の環境変数で渡し、未設定なら広告枠を表示しない。

```bash
VITE_AD_SLOT_TOP=<広告ユニット ID> VITE_AD_SLOT_BOTTOM=<広告ユニット ID> AWS_PROFILE=ohashid2-admin STACK_NAME=spa-textcodec-ohashid-net scripts/deploy.sh
```

## ルートサイト (ohashid.net)

`ohashid.net` のトップページ (ツール一覧)、プライバシーポリシー、`ads.txt` は、別のリポジトリ `ohashid-net-root` で運用している。
このツールの機能を変えたときは、そちらのトップページにある説明も更新する。

## ドキュメント

- [docs/design.md](docs/design.md) — 設計書 (各形式の規則、見えない文字の判定、JWT・URL の要素)
