# Voice Engine PoC - システムアーキテクチャ

## システム構成図

```
┌─────────────────────────────────────────────────────────────────┐
│                    Client (Debug Console)                        │
│                    Browser Foreground Only                       │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │                      Main UI                               │ │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐   │ │
│  │  │ Cockpit     │  │ Voice       │  │ Conversation    │   │ │
│  │  │ (User Mgmt) │  │ Interface   │  │ Log             │   │ │
│  │  │             │  │             │  │                 │   │ │
│  │  │ • Enrollment│  │ • Mode A/B  │  │ • Transcript    │   │ │
│  │  │ • Selection │  │ • Mute/Unmute│ │ • History       │   │ │
│  │  └─────────────┘  └─────────────┘  └─────────────────┘   │ │
│  │                                                           │ │
│  │  ┌───────────────────────────────────────────────────┐   │ │
│  │  │            Simulation Tools (同一画面)              │   │ │
│  │  │  ┌─────────────────┐  ┌─────────────────────┐     │   │ │
│  │  │  │ Location        │  │ Notification        │     │   │ │
│  │  │  │ Simulator       │  │ Simulator           │     │   │ │
│  │  │  │ (緯度経度/地名)  │  │ (テキスト入力)       │     │   │ │
│  │  │  └─────────────────┘  └─────────────────────┘     │   │ │
│  │  └───────────────────────────────────────────────────┘   │ │
│  └───────────────────────────────────────────────────────────┘ │
│                                                                 │
│  ┌───────────────┐  ┌───────────────┐                         │
│  │  Picovoice    │  │  Camera       │                         │
│  │  (WASM)       │  │  Bridge       │                         │
│  │               │  │               │                         │
│  │  Porcupine    │  │  capture_image│                         │
│  │  Eagle        │  │  → Base64     │                         │
│  └───────────────┘  └───────────────┘                         │
└────────────────────────────┬────────────────────────────────────┘
                             │ HTTP/WebSocket
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Server (Core Logic)                          │
│                    Next.js API Routes                           │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                    API Routes                             │  │
│  │                                                           │  │
│  │  POST /api/session                                       │  │
│  │  └─ Fetch Fact List → Issue VAPI Token                   │  │
│  │                                                           │  │
│  │  POST /api/webhooks/call-ended                           │  │
│  │  └─ Parse Logs → Extract Facts → Save to user_memories   │  │
│  │                                                           │  │
│  │  POST /api/tools/calendar                                │  │
│  │  POST /api/tools/docs                                    │  │
│  │  POST /api/tools/location                                │  │
│  │  POST /api/tools/memo                                    │  │
│  │                                                           │  │
│  │  POST /api/simulate/location                             │  │
│  │  POST /api/simulate/notification                         │  │
│  │                                                           │  │
│  │  POST /api/cockpit/enroll                                │  │
│  │  GET  /api/cockpit/users                                 │  │
│  │  POST /api/cockpit/select                                │  │
│  └──────────────────────────────────────────────────────────┘  │
│                             │                                   │
│                             ▼                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                    Database (Supabase)                    │  │
│  │                                                           │  │
│  │  user_profiles                                           │  │
│  │  ├─ id: UUID                                             │  │
│  │  └─ voice_profile_blob: TEXT (Base64)                    │  │
│  │                                                           │  │
│  │  user_memories                                           │  │
│  │  ├─ id: UUID                                             │  │
│  │  ├─ user_id: UUID → user_profiles.id                     │  │
│  │  ├─ fact: TEXT                                           │  │
│  │  ├─ source: TEXT (session_id reference)                  │  │
│  │  └─ created_at: TIMESTAMP                                │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    External Services                            │
│                                                                 │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐      │
│  │   VAPI.ai     │  │ Google APIs   │  │   Supabase    │      │
│  │               │  │               │  │   Auth        │      │
│  │  GPT-4o       │  │  Calendar     │  │               │      │
│  │  Vision       │  │  Docs         │  │               │      │
│  │  TTS/STT      │  │  Geocoding    │  │               │      │
│  └───────────────┘  └───────────────┘  └───────────────┘      │
└─────────────────────────────────────────────────────────────────┘
```

## 設計思想

### Client is Thin, Server is Fat

- **クライアント**: Debug Console として機能
  - 音声/模擬データを送信
  - サーバーからのレスポンスを確認
  - ブラウザForeground前提

- **サーバー**: Core Logic を完全集約
  - 記憶管理
  - 判断ロジック
  - ツール実行
  - **必須**: ネイティブアプリ移行時にAPIサーバーを修正なしで利用できる設計

## 接続フロー (Voice Pipeline)

```typescript
// Step 1: Client → POST /api/session
const response = await fetch('/api/session', {
  method: 'POST',
  body: JSON.stringify({ userId: selectedUserId })
});

// Step 2: API → Supabase (Fetch Fact List & Voice Settings)
const { data: profile } = await supabase
  .from('user_profiles')
  .select('*')
  .eq('id', userId)
  .single();

const { data: memories } = await supabase
  .from('user_memories')
  .select('fact')
  .eq('user_id', userId)
  .order('created_at', { ascending: false })
  .limit(20);

// Step 3: API → VAPI (Issue Token with System Prompt Injection)
const systemPrompt = buildSystemPrompt(profile, memories);
const vapiToken = await vapi.createToken({
  assistantId: VAPI_ASSISTANT_ID,
  systemPrompt: systemPrompt
});

// Step 4: Client ← VAPI (Connect using Token)
return { token: vapiToken };

// Client側でVAPIに接続
vapi.start({ token: response.token });
```

## 記憶システム (Implicit Memory)

### Fact抽出フロー

```
VAPI (Call Ended)
    ↓
POST /api/webhooks/call-ended (Next.js)
    ↓ 転送
Supabase Edge Function (extract-facts)
    ↓ OpenAI API呼び出し (gpt-4o-mini)
user_memories テーブル更新
```

### 採用理由: Supabase Edge Functions + OpenAI API

- Supabaseエコシステムに集約
- DBに近い場所で処理（Supabase内完結）
- Supabase Studioからメモリの直接編集可能

## 位置情報処理フロー

```
Client (シミュレータ or 本番GPS)
    ↓ { lat: 35.6762, lng: 139.6503 }
POST /api/tools/location (Next.js)
    ↓
┌─────────────────────────────────────┐
│ 1. Geocoding API (逆ジオコーディング) │
│    座標 → "渋谷区道玄坂1-2-3"        │
│                                      │
│ 2. Places API (周辺検索)             │
│    座標 → [渋谷駅, ハチ公像, ...]    │
│                                      │
│ 3. コンテキスト生成                   │
│    "渋谷駅付近。観光名所: ハチ公像"   │
└─────────────────────────────────────┘
    ↓ VAPI add-message (system)
AI: "渋谷駅に着きましたね！ここは若者に人気のスポットで、
     近くにはハチ公像があります。"
```

## データベーススキーマ

### user_profiles

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary Key, auto-generated |
| name | TEXT | ユーザー識別名（UI表示用） |
| voice_profile_blob | TEXT | Base64 encoded voice profile |
| created_at | TIMESTAMP | Auto-generated timestamp |

### user_memories

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary Key, auto-generated |
| user_id | UUID | Foreign Key → user_profiles.id |
| fact | TEXT | Extracted fact |
| source | TEXT | Session ID reference |
| created_at | TIMESTAMP | Auto-generated timestamp |

## 技術スタック

| Layer | Technology | Purpose |
|-------|------------|---------|
| Framework | Next.js 15 (App Router) | SSR, API Routes |
| Language | TypeScript 5.x | Type safety |
| UI | React 19, Tailwind CSS | Simple debug UI |
| Audio (Client) | Picovoice Web (WASM) | WakeWord, Voiceprint |
| Voice AI | VAPI.ai | GPT-4o, Vision, TTS/STT |
| Database | Supabase PostgreSQL | user_profiles, user_memories |
| External APIs | Google Calendar, Docs, Geocoding, Places | Tool execution |
