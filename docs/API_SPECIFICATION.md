# Voice Engine PoC - API仕様書

## 概要

すべてのAPIはNext.js App Routerを使用して実装。
サーバーサイドのCore Logicを完全集約し、クライアント（ネイティブアプリ含む）からの変更なしで利用可能な設計。

---

## Session API

### POST /api/session

セッション開始。VAPIトークンを発行し、System Promptにユーザーのメモリを注入。

**Request**:
```json
{
  "userId": "uuid-string"
}
```

**Response (200)**:
```json
{
  "token": "vapi-token-string",
  "sessionId": "session-uuid"
}
```

**処理フロー**:
1. Supabaseから`user_profiles`取得
2. Supabaseから`user_memories`取得（最新20件）
3. System Promptを構築
4. VAPI APIでトークン発行
5. クライアントへ返却

---

## Webhook API

### POST /api/webhooks/call-ended

VAPI通話終了時のWebhook。会話ログからFactを抽出してDBに保存。

**Request** (VAPI形式):
```json
{
  "type": "call-ended",
  "callId": "call-uuid",
  "transcript": "会話のトランスクリプト全文",
  "userId": "uuid-string"
}
```

**Response (200)**:
```json
{
  "success": true,
  "factsCount": 3
}
```

**処理フロー**:
1. VAPIからのWebhookを受信
2. Supabase Edge Function `extract-facts` を呼び出し
3. OpenAI API (gpt-4o-mini) でFact抽出
4. `user_memories`テーブルに保存
5. 結果を返却

---

## Tools API

### POST /api/tools/calendar

Google Calendarとの連携。予定の取得・作成。

**Request**:
```json
{
  "action": "list" | "create",
  "userId": "uuid-string",
  "event": {
    "summary": "予定タイトル",
    "start": "2024-01-15T10:00:00",
    "end": "2024-01-15T11:00:00"
  }
}
```

**Response (200)**:
```json
{
  "success": true,
  "events": [
    {
      "id": "event-id",
      "summary": "予定タイトル",
      "start": "2024-01-15T10:00:00",
      "end": "2024-01-15T11:00:00"
    }
  ]
}
```

### POST /api/tools/docs

Google Docsとの連携。ドキュメントの作成・編集。

**Request**:
```json
{
  "action": "create" | "read" | "append",
  "userId": "uuid-string",
  "documentId": "doc-id (optional)",
  "title": "ドキュメントタイトル (for create)",
  "content": "追加するコンテンツ (for append)"
}
```

**Response (200)**:
```json
{
  "success": true,
  "documentId": "doc-id",
  "content": "ドキュメント内容"
}
```

### POST /api/tools/memo

明示的なメモ保存。ユーザーが「これを覚えておいて」と言った場合に使用。

**Request**:
```json
{
  "userId": "uuid-string",
  "content": "覚えておきたい内容",
  "sessionId": "session-uuid"
}
```

**Response (200)**:
```json
{
  "success": true,
  "memoId": "memo-uuid"
}
```

### POST /api/tools/location

位置情報処理。逆ジオコーディングと周辺施設検索。

**Request**:
```json
{
  "lat": 35.6762,
  "lng": 139.6503,
  "userId": "uuid-string",
  "vapiSessionId": "vapi-session-id (optional)"
}
```

**Response (200)**:
```json
{
  "success": true,
  "location": {
    "address": "東京都渋谷区道玄坂1-2-3",
    "nearbyPlaces": ["渋谷駅", "ハチ公像", "渋谷109"],
    "summary": "渋谷区道玄坂1-2-3付近。周辺の観光スポット: 渋谷駅, ハチ公像, 渋谷109"
  }
}
```

**処理フロー**:
1. Google Geocoding APIで逆ジオコーディング
2. Google Places APIで周辺施設検索
3. コンテキスト生成
4. (オプション) VAPIセッションにコンテキスト注入

---

## Simulate API

### POST /api/simulate/location

位置シミュレーション。GPSがない環境でのテスト用。

**Request**:
```json
{
  "input": "東京駅" | { "lat": 35.6812, "lng": 139.7671 },
  "userId": "uuid-string",
  "vapiSessionId": "vapi-session-id"
}
```

**Response (200)**:
```json
{
  "success": true,
  "location": {
    "address": "東京都千代田区丸の内1丁目",
    "nearbyPlaces": ["東京駅", "丸の内ビル", "皇居"],
    "summary": "東京駅付近。周辺の観光スポット: 丸の内ビル, 皇居"
  },
  "injected": true
}
```

### POST /api/simulate/notification

通知シミュレーション。Push通知がない環境でのテスト用。

**Request**:
```json
{
  "message": "新着メッセージがあります",
  "userId": "uuid-string",
  "vapiSessionId": "vapi-session-id"
}
```

**Response (200)**:
```json
{
  "success": true,
  "injected": true
}
```

**処理フロー**:
1. メッセージを受信
2. VAPIセッションに割り込みメッセージを注入
3. AI側でTTS生成・発話

---

## Cockpit API

### POST /api/cockpit/enroll

新規ユーザー声紋登録。

**Request**:
```json
{
  "name": "ユーザー名",
  "voiceProfileBlob": "base64-encoded-voice-profile"
}
```

**Response (200)**:
```json
{
  "success": true,
  "userId": "new-user-uuid"
}
```

### GET /api/cockpit/users

登録済みユーザー一覧取得。

**Response (200)**:
```json
{
  "users": [
    {
      "id": "user-uuid-1",
      "name": "田中太郎",
      "createdAt": "2024-01-15T10:00:00Z",
      "hasVoiceProfile": true
    },
    {
      "id": "user-uuid-2",
      "name": "山田花子",
      "createdAt": "2024-01-14T09:00:00Z",
      "hasVoiceProfile": false
    }
  ]
}
```

### POST /api/cockpit/select

検証用ユーザー選択。

**Request**:
```json
{
  "userId": "user-uuid"
}
```

**Response (200)**:
```json
{
  "success": true,
  "selectedUserId": "user-uuid"
}
```

---

## VAPI Tool Definitions

VAPIのAssistantに設定するTool定義。

### calendar_action

```json
{
  "name": "calendar_action",
  "description": "Google Calendarで予定を取得または作成する",
  "parameters": {
    "type": "object",
    "properties": {
      "action": {
        "type": "string",
        "enum": ["list", "create"]
      },
      "event": {
        "type": "object",
        "properties": {
          "summary": { "type": "string" },
          "start": { "type": "string" },
          "end": { "type": "string" }
        }
      }
    },
    "required": ["action"]
  },
  "serverUrl": "https://your-domain.com/api/tools/calendar"
}
```

### docs_action

```json
{
  "name": "docs_action",
  "description": "Google Docsでドキュメントを作成・読取・追記する",
  "parameters": {
    "type": "object",
    "properties": {
      "action": {
        "type": "string",
        "enum": ["create", "read", "append"]
      },
      "documentId": { "type": "string" },
      "title": { "type": "string" },
      "content": { "type": "string" }
    },
    "required": ["action"]
  },
  "serverUrl": "https://your-domain.com/api/tools/docs"
}
```

### map_action

```json
{
  "name": "map_action",
  "description": "現在位置の情報を取得する",
  "parameters": {
    "type": "object",
    "properties": {
      "lat": { "type": "number" },
      "lng": { "type": "number" }
    },
    "required": ["lat", "lng"]
  },
  "serverUrl": "https://your-domain.com/api/tools/location"
}
```

### memo_action

```json
{
  "name": "memo_action",
  "description": "ユーザーが覚えておいてほしいことを保存する",
  "parameters": {
    "type": "object",
    "properties": {
      "content": { "type": "string" }
    },
    "required": ["content"]
  },
  "serverUrl": "https://your-domain.com/api/tools/memo"
}
```

### capture_image

```json
{
  "name": "capture_image",
  "description": "カメラで写真を撮影してAIに送る（クライアント側で処理）",
  "parameters": {
    "type": "object",
    "properties": {}
  },
  "clientSide": true
}
```

---

## エラーレスポンス

すべてのAPIは以下の形式でエラーを返す。

**Response (4xx/5xx)**:
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "エラーの説明"
  }
}
```

### エラーコード一覧

| Code | HTTP Status | Description |
|------|-------------|-------------|
| INVALID_REQUEST | 400 | リクエストパラメータが不正 |
| USER_NOT_FOUND | 404 | 指定されたユーザーが存在しない |
| SESSION_NOT_FOUND | 404 | 指定されたセッションが存在しない |
| VAPI_ERROR | 502 | VAPI APIとの通信エラー |
| SUPABASE_ERROR | 502 | Supabaseとの通信エラー |
| GOOGLE_API_ERROR | 502 | Google APIとの通信エラー |
| INTERNAL_ERROR | 500 | 内部エラー |
