- ベースURL : `https://voice-engine-studio-66gzzihauq-an.a.run.app`

---

## ■ はじめに 全体のサマリー

- これはなにか
    - Cloud Run にデプロイしたサーバー経由で OpenAI Realtime API を使うための iOS クライアント実装者向けドキュメント
    - 役割は「①セッションを作る」「②WebRTCで接続する」「③関数呼び出し結果を受け取る」
    - これを決められた形で呼ぶだけで済むようにすること
    - クライアントは秘密鍵を持たず、サーバーが代わりに OpenAI とやり取りします
- どういう思考で準備したか
    - 安全に : API キーをクライアントに渡さず、一時トークン（Ephemeral Token）方式を採用
    - 多デバイス共通化 : Web / iOS / Meta Glass が「同一エンドポイント」で動くように設計
    - リアルタイム前提 : WebRTC (Data Channel) で双方向イベントをリアルタイムにやり取り
- どう役立つか
    - まずセッションを作る : `POST /api/session` を叩くと「一時トークン」と「セッションID」がもらえる
    - WebRTC 接続 : RTCPeerConnection で OpenAI Realtime API に直接接続
    - 関数呼び出し : Data Channel 経由で関数実行指示が飛んでくる → サーバーの `/api/tools/*` にルーティング
    - 終わるとき : RTCPeerConnection を閉じるだけで OK

<aside>

- **POST /api/session** : セッション作成 → 「Create Session API」
- **GET /api/health** : ヘルスチェック → 「Health Check API」
- **~~POST /api/tools/\**: 関数呼び出し（Calendar/Docs/Memo/Location）~~
- **~~POST /api/cockpit/\**: ユーザー管理（開発用）~~
</aside>

---

## ■ セッション関連 API

- セッションの作成：`POST /api/session`
    - 新しい Realtime セッションを作成し、一時トークン（Ephemeral Token）を返す
    - 認証: なし（公開エンドポイント）
    - リクエストボディ (JSON)
        - `userId` (必須): UUID v4 形式のユーザーID
    - **レスポンス例**
        
        ```json
        {
          "sessionId": "550e8400-e29b-41d4-a716-446655440000",
          "clientSecret": "sk-proj-...",
          "model": "gpt-4o-realtime-preview-2024-12-17"
        }
        ```
        
    - cURL 例
        
        ```bash
        curl -X POST <https://voice-engine-studio-66gzzihauq-an.a.run.app/api/session> \\
          -H "Content-Type: application/json" \\
          -d '{"userId":"550e8400-e29b-41d4-a716-446655440000"}'
        ```
        
    - 補足
        - `clientSecret` は OpenAI Realtime API の一時トークン（有効期限あり）
        - このトークンで WebRTC SDP Exchange を行う
        - セッションはサーバー側で 1 時間で自動削除

---

## ■ WebRTC 接続フロー

OpenAI Realtime API に WebRTC で直接接続する手順です

### 接続シーケンス

1. **セッション作成** : `POST /api/session` で `clientSecret` を取得
2. **RTCPeerConnection 作成** : iOS なら `RTCPeerConnection` をインスタンス化
3. **リモオーディオ設定** : `didAdd` デリゲートで音声ストリームを受信
4. **ローカルマイク追加** : `AVAudioEngine` などからトラックを追加
5. **Data Channel 作成** : `oai-events` という名前で作成
6. **SDP Offer 作成** : `createOffer` でローカル SDP を作成
7. **SDP Exchange** : `https://api.openai.com/v1/realtime?model={model}` に POST
    - ヘッダー: `Authorization: Bearer {clientSecret}`
    - Content-Type: `application/sdp`
    - ボディ: Offer SDP
8. **SDP Answer 設定** : レスポンス（Answer SDP）を `setRemoteDescription` に設定
9. **接続完了** : Data Channel 経由でイベントの送受信を開始

### Data Channel イベント

| イベント名 | 方向 | 説明 |
| --- | --- | --- |
| `session.created` | 受信 | セッション作成通知 |
| `response.audio_transcript.done` | 受信 | AI 回答テキスト確定 |
| `response.audio.delta` | 受信 | AI 回答音声チャンク |
| `conversation.item.input_audio_transcription.completed` | 受信 | ユーザー音声認識結果 |
| `error` | 受信 | エラー通知 |

---

---

## ■ ヘルスチェック

サーバーの稼働状態を確認します。

**エンドポイント**: `GET /api/health`

**レスポンス例**:

```json
{
  "status": "healthy",
  "timestamp": "2026-01-27T16:11:10.787Z",
  "traceId": "869167f7-b757-4c36-a5ca-af0101efc714",
  "services": {
    "supabase": true,
    "openai": true
  },
  "version": "0.1.0",
  "environment": "production"
}
```

---

---

## ■ クライアント 実装時のポイント

### 音声入力

- `AVAudioEngine` で PCM データを取得
- サンプリングレート: 24kHz, モノラル
- RTCPeerConnection の `addTrack` でマイクトラックを追加

### 音声再生

- `RTCPeerConnection` の `didAdd` デリゲートでリモオーディオストリームを受信
- `AVAudioPlayer` または `AVAudioEngine` で再生

### Data Channel 実装

- `RTCDataChannel` を作成し、`oai-events` という名前を指定
- `didOpen` デリゲートで接続完了を検知
- `didReceiveMessage` デリゲートでイベントを受信
- `sendData` メソッドでイベントを送信

### 関数呼び出しハンドリング

1. Data Channel で `response.function_call_arguments.done` を受信
2. `arguments` を JSON デコード
3. 対応する `/api/tools/*` に POST リクエスト
4. 結果を Data Channel で送信

### エラーハンドリング

| エラーコード | HTTP | 説明 |
| --- | --- | --- |
| `INVALID_REQUEST` | 400 | リクエストパラメータ不正 |
| `USER_NOT_FOUND` | 404 | ユーザーが存在しない |
| `OPENAI_ERROR` | 502 | OpenAI API エラー |
| `SUPABASE_ERROR` | 500 | Supabase 接続エラー |
| `INTERNAL_ERROR` | 500 | サーバー内部エラー |

---

## ■ 環境変数（サーバー側）

iOS クライアントからは直接参照しませんが、サーバー側で設定されている環境変数は以下の通りです。

| 変数名 | 用途 |
| --- | --- |
| `OPENAI_API_KEY` | OpenAI Realtime API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase RLS bypass |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Anon Key |
| `GOOGLE_CLIENT_ID` | Google OAuth |
| `GOOGLE_CLIENT_SECRET` | Google OAuth |
| `GOOGLE_REFRESH_TOKEN` | Google OAuth |
| `GOOGLE_MAPS_API_KEY` | Maps/Geocoding |

---

---

## ■ ⚠️ 注意点

- ユーザー ID は UUID v4 形式である必要があります