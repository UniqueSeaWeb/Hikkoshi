# Hikkoshi

引っ越し時のあれこれを確認できるアプリです。手続きのチェックリストと、引っ越し・新居にかかる費用を 2 人で管理します。

- 機能案：[docs/feature-proposal.md](docs/feature-proposal.md)
- 構成：Cloudflare Workers（画面の配信と API）＋ D1（データ）＋ Cloudflare Access（ログイン）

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
src/worker.js        Worker の入口（/api/ を処理し、それ以外は public/ を返す）
src/routes.js        API の処理（メンバー・手続き・費用）
src/                 そのほかの共通処理（入力チェック・DB 操作・Access の検証）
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

http://localhost:8787 を開きます。`.dev.vars` の `DEV_MODE=1` で、ログインの確認を省略しています。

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

### 2. Worker を GitHub と連携する

1. Cloudflare ダッシュボード → **Workers & Pages** → **Create** → **Import a repository** を選びます。
2. このリポジトリを選び、次のように設定します。
   - Project name：`hikkoshi`（`wrangler.toml` の `name` と同じにします）
   - Build command：空欄
   - Deploy command：`npx wrangler deploy`
3. 保存すると、以後は `main` に push するたびに自動でデプロイされます。

D1 のバインディング（`DB`）と画面のファイル（`public/`）は `wrangler.toml` から読み込まれます。

### 3. ログインを設定する（Cloudflare Access）

API は Cloudflare Access のログインを通った人だけが使えます。**設定しないと API はエラーになり、データは誰にも見えません**（安全側に倒しています）。

1. Worker → **Settings** → **Domains & Routes** の `workers.dev` の行で **Enable Cloudflare Access** を選びます。初めての場合は Zero Trust のチーム名と Free プランの選択を求められます。
2. 表示された **Manage Cloudflare Access** から Access アプリケーションを開き、ポリシーを **Include → Emails** で 2 人のメールアドレスだけにします。ログイン方法は「One-time PIN」が簡単です。
3. 同じ画面の **Application Audience (AUD) Tag** を控えます。チームドメインは Zero Trust の **Settings** で確認できます。
4. Worker → **Settings** → **Variables and Secrets** に、次の 2 つを登録します（保存すると反映されます）。

| 変数名 | 値 |
| --- | --- |
| `ACCESS_TEAM_DOMAIN` | `<チーム名>.cloudflareaccess.com` |
| `ACCESS_AUD` | 手順 3 の AUD タグ |

> `wrangler.toml` の `keep_vars = true` により、ダッシュボードで登録した変数は次のデプロイでも消えません。
> 本番の変数に `DEV_MODE` は設定しないでください。設定するとログインの確認が省略されます。

### 4. スマホのホーム画面に追加する

- iPhone：Safari で開き、共有ボタン → **ホーム画面に追加**
- Android：Chrome で開き、メニュー → **ホーム画面に追加**

## データのバックアップ

```bash
npx wrangler d1 export hikkoshi --remote --output backup.sql
```
