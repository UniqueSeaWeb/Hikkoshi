# Hikkoshi

引っ越し時のあれこれを確認できるアプリです。手続きのチェックリストと、引っ越し・新居にかかる費用を 2 人で管理します。

- 機能案：[docs/feature-proposal.md](docs/feature-proposal.md)
- 構成：Cloudflare Pages（画面）＋ Pages Functions（API）＋ D1（データ）＋ Cloudflare Access（ログイン）

## できること（MVP）

### 手続きチェックリスト
- 登録・変更・削除と、完了のチェック
- 期限切れは赤、7 日以内は黄色で表示
- 担当での絞り込み、完了した項目を隠す切り替え、進捗バー
- 「入籍後にまとめて行う」フラグ
- 初期データとして、今回の引っ越し用の手続き 30 件を登録済み

### 費用
- 誰が・何に・いくらを登録・変更・削除
- 支払い済みのチェック
- **未払いの合計**、支払い済みの合計、総額、人別の内訳
- 誰が・未払いのみ、での絞り込み（絞り込んだ条件での未払い合計も表示）
- 返金はマイナスの金額で登録

### メンバー
- 「担当」「誰が」の選択肢（自分・彼女・2人・自分の親・彼女の親）を追加・名前変更・削除

## ファイル構成

```text
public/              画面（HTML / CSS / JS。ビルドは不要）
functions/api/       API（Pages Functions）
src/                 API の共通処理（入力チェック・DB 操作・Access の検証）
migrations/          D1 のテーブル定義と初期データ
wrangler.toml        Cloudflare の設定
```

## ローカルで動かす

```bash
npm install
```

```bash
cp .dev.vars.example .dev.vars
```

```bash
npm run db:migrate:local
```

```bash
npm run dev
```

http://localhost:8788 を開きます。`.dev.vars` の `DEV_MODE=1` で、ログインの確認を省略しています。

## Cloudflare に公開する

### 1. D1 データベースを作る

```bash
npx wrangler login
```

```bash
npx wrangler d1 create hikkoshi
```

表示された `database_id` を `wrangler.toml` に書き込み、コミットします。続けて本番のデータベースにテーブルと初期データを作ります。

```bash
npm run db:migrate:remote
```

### 2. Pages プロジェクトを GitHub と連携する

1. Cloudflare ダッシュボード → **Workers & Pages** → **作成** → **Pages** → **Git に接続** を選びます。
2. このリポジトリを選び、本番ブランチを `main` にします。
3. ビルドコマンドは空欄にし、出力ディレクトリは `public` にします。
4. 保存すると、以後は `main` に push するたびに自動でデプロイされます。

D1 のバインディング（`DB`）は `wrangler.toml` から読み込まれます。

### 3. ログインを設定する（Cloudflare Access）

API は Cloudflare Access のログインを通った人だけが使えます。**設定しないと API はエラーになり、データは誰にも見えません**（安全側に倒しています）。

1. ダッシュボード → **Zero Trust** → **Access** → **Applications** → **Add an application** → **Self-hosted** を選びます。
2. ドメインに `hikkoshi.pages.dev`（実際の Pages のドメイン）を設定します。
3. ポリシーに **Include → Emails** で 2 人のメールアドレスを登録します。ログイン方法は「One-time PIN」（メールに届くコードでログイン）が簡単です。
4. 作成したアプリケーションの **Application Audience (AUD) Tag** を控えます。
5. Pages プロジェクト → **設定** → **変数とシークレット** に、次の 2 つを登録して再デプロイします。

| 変数名 | 値 |
| --- | --- |
| `ACCESS_TEAM_DOMAIN` | `<チーム名>.cloudflareaccess.com` |
| `ACCESS_AUD` | 手順 4 の AUD タグ |

> 本番の環境変数に `DEV_MODE` は設定しないでください。設定するとログインの確認が省略されます。

### 4. スマホのホーム画面に追加する

- iPhone：Safari で開き、共有ボタン → **ホーム画面に追加**
- Android：Chrome で開き、メニュー → **ホーム画面に追加**

## データのバックアップ

```bash
npx wrangler d1 export hikkoshi --remote --output backup.sql
```
