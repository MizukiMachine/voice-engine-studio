# VAPI Assistant Setup Guide

## Mode 1a: OpenAI Realtime API

### Assistant Configuration

Create a new VAPI Assistant with the following settings:

**Basic Settings:**
- Name: `Voice Engine - Mode 1a (Realtime)`
- Model: `gpt-4o-realtime-preview` or `gpt-4o`
- First Message: `こんにちは！音声アシスタントです。何かお手伝いできることはありますか？`

**Voice Settings:**
- Provider: `OpenAI Realtime` (built-in)
- Voice: `alloy` or `nova`
- Input Transcription: Enabled (GPT-4o)
- Output Speech: Enabled (Realtime)

**Environment Variable:**
```
VAPI_ASSISTANT_ID_1A=<assistant-id-from-dashboard>
```

---

## Mode 1b: ElevenLabs (Baseline)

### Assistant Configuration

Create a new VAPI Assistant with the following settings:

**Basic Settings:**
- Name: `Voice Engine - Mode 1b (ElevenLabs)`
- Model: `gpt-4o`
- First Message: `こんにちは！音声アシスタントです。何かお手伝いできることはありますか？`

**Voice Settings:**
- Provider: `ElevenLabs`
- Voice ID: `21m00Tcm4TlvDq8ikWAM` (Rachel - Japanese friendly)
- Model: `eleven_multilingual_v2`
- Input Transcription: Enabled (Deepgram nova-3)
- Output Speech: Enabled (ElevenLabs)

**Environment Variable:**
```
VAPI_ASSISTANT_ID_1B=<assistant-id-from-dashboard>
```

---

## Mode 3: Qwen (Local TTS)

### Assistant Configuration

Create a new VAPI Assistant with the following settings:

**Basic Settings:**
- Name: `Voice Engine - Mode 3 (Qwen)`
- Model: `gpt-4o`
- First Message: `こんにちは！音声アシスタントです。何かお手伝いできることはありますか？`

**Voice Settings:**
- Provider: `Custom TTS Webhook`
- Webhook URL: `https://<your-domain>/api/vapi/tts`
- Input Transcription: Enabled (Deepgram nova-3)
- Output Speech: Disabled (handled by custom TTS)

**Environment Variable:**
```
VAPI_ASSISTANT_ID_QWEN=<assistant-id-from-dashboard>
QWEN_TTS_URL=http://127.0.0.1:8000
```

---

## Tool Functions Configuration

All three assistants should have the same tool functions configured:

### calendar_action
```json
{
  "name": "calendar_action",
  "description": "Googleカレンダーの予定を作成・確認・更新・削除する",
  "parameters": {
    "type": "object",
    "properties": {
      "action": {
        "type": "string",
        "enum": ["create", "read", "update", "delete"],
        "description": "実行するアクション"
      },
      "title": { "type": "string", "description": "予定のタイトル" },
      "start_time": { "type": "string", "format": "date-time", "description": "開始日時 (ISO 8601)" },
      "end_time": { "type": "string", "format": "date-time", "description": "終了日時 (ISO 8601)" },
      "description": { "type": "string", "description": "予定の詳細" }
    },
    "required": ["action"]
  }
}
```

**Server URL:** `https://<your-domain>/api/tools/calendar`

---

### docs_action
```json
{
  "name": "docs_action",
  "description": "Google Docsでドキュメントを作成・編集する",
  "parameters": {
    "type": "object",
    "properties": {
      "action": {
        "type": "string",
        "enum": ["create", "read", "append"],
        "description": "実行するアクション"
      },
      "title": { "type": "string", "description": "ドキュメントのタイトル" },
      "content": { "type": "string", "description": "ドキュメントの内容" }
    },
    "required": ["action"]
  }
}
```

**Server URL:** `https://<your-domain>/api/tools/docs`

---

### memo_action (REQUIREMENTS_v3 - Fixed Slots)
```json
{
  "name": "memo_action",
  "description": "ユーザーが覚えておいてほしいことを保存（スロット1-10）",
  "parameters": {
    "type": "object",
    "properties": {
      "content": {
        "type": "string",
        "maxLength": 200,
        "description": "保存する内容（最大200文字）"
      },
      "slotNumber": {
        "type": "number",
        "minimum": 1,
        "maximum": 10,
        "description": "スロット番号（省略時は最初の空きスロットを使用）"
      }
    },
    "required": ["content"]
  }
}
```

**Server URL:** `https://<your-domain>/api/tools/memo`

---

### map_action
```json
{
  "name": "map_action",
  "description": "現在位置の情報を取得する",
  "parameters": {
    "type": "object",
    "properties": {
      "action": {
        "type": "string",
        "enum": ["geocode", "nearby"],
        "description": "ジオコーディングまたは周辺施設検索"
      },
      "latitude": { "type": "number", "description": "緯度" },
      "longitude": { "type": "number", "description": "経度" }
    },
    "required": ["action", "latitude", "longitude"]
  }
}
```

**Server URL:** `https://<your-domain>/api/tools/location`

---

## Webhook Configuration

Set up the call-ended webhook (optional, for future use):

**URL:** `https://<your-domain>/api/webhooks/call-ended`

**Note:** In REQUIREMENTS_v3, automatic fact extraction is deprecated in favor of fixed memory slots. This webhook can be used for analytics or logging purposes.

---

## Testing

After creating the assistants:

1. Test each assistant using the VAPI dashboard "Test Call" feature
2. Verify tool calls are received by your server
3. Check voice quality and pronunciation for Japanese proper nouns
4. Measure latency for each mode

Expected results:
- **Mode 1a**: Lowest latency (STT/LLM/TTS in single model)
- **Mode 1b**: Baseline latency, good pronunciation
- **Mode 3**: Variable latency (depends on Qwen server), best Japanese pronunciation
