# VulnBank — Banking Demo

VulnBankは、ローカル環境で送金処理とデータ更新を確認するためのオンラインバンキングデモです。実在の銀行サービスではありません。

> [!CAUTION]
> 会場デモ専用です。既定では`127.0.0.1`だけにバインドします。外部ネットワークへ公開せず、実在情報を入力しないでください。

## 起動

Node.js 22.5以上が必要です。Node.js 24を推奨します。外部パッケージ、Docker、別途起動するDBは不要です。

```powershell
node src/server.js
```

ブラウザで <http://127.0.0.1:3000> を開きます。

| ユーザー | パスワード |
|---|---|
| `alice` | `password123` |
| `bob` | `qwerty` |

データを初期状態に戻す場合は、サーバーを停止してから次を実行します。

```powershell
node scripts/reset-db.js
```

テストは次のコマンドで実行できます。

```powershell
node --test
```

## デモ画面

- ホーム：残高と最近の取引を表示
- 振込・送金：受取人、金額、通貨、メモを入力
- DBライブビュー：`users`の`id`、`username`、`balance`と、`transactions`の`from_user_id`、`to_user_id`、`amount`、`status`を表示

DBライブビューを送金の前後で再読込すると、残高と取引履歴の変化を確認できます。
