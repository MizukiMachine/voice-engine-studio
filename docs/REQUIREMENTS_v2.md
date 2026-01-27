# Voice Engine PoC - 要件定義 v2

## 1. プロジェクト目的

iOS ネイティブ / Meta Glass アプリ開発の前段として、
音声AIバックエンドの疎通確認とロジック検証を行う Web ベースの PoC。

---

## 2. アーキテクチャ基本方針

### 2.1 Client is Thin, Server is Fat

| 層 | 責務 |
|----|------|
| **クライアント** | 音声の入出力（録音・再生）とUIのみ。ロジックを持たない |
| **サーバー** | 記憶、判断、音声変換、ツール実行の **全て** を集約 |

クライアントが行うのは:
- マイクから音声を取得し、サーバーに送る
- サーバーから返された音声を再生する
- UIを表示する

クライアントが行わ **ない** こと:
- 音声認識 (STT)
- LLM呼び出し
- 音声合成 (TTS)
- 記憶の管理
- ツール実行の判断

### 2.2 One API 原則

```
https://<server-base-url>/api/*
```

- **全てのクライアント（Web / iOS / Meta Glass）が同一のAPI群を使う**
- クライアント固有のエンドポイントは作らない
- Cloud Run 等にデプロイした1つのサーバーが全クライアントに対応
- クライアントは Base URL さえ知っていれば動作する

### 2.3 移行要件

> ネイティブアプリ移行時に、APIサーバーを **修正なし** で利用できる設計とする

- Web PoC で検証した API をそのまま iOS / Meta Glass から呼ぶ
- VAPI SDK はクライアント側ライブラリ（Web / iOS 各版あり）なので、サーバーAPIは共通

---

## 3. 音声パイプライン

日本語固有名詞の発音問題を解決するため、4つのモードを検証する。

### 3.1 モード一覧

| # | モード名 | STT | LLM | TTS | 目的 |
|---|---------|-----|-----|-----|------|
| 1a | OpenAI Realtime | OpenAI一体型 | OpenAI一体型 | OpenAI一体型 | リアルタイムモデルの日本語発音評価 |
| 1b | VAPI + ElevenLabs | Deepgram | GPT | ElevenLabs | 問題のベースライン（誤読の再現） |
| 2 | Kuroshiro + ElevenLabs | Deepgram | GPT | Kuroshiro前処理 → ElevenLabs | かな変換でElevenLabsが改善するか検証 |
| 3 | Qwen独立パイプライン | Whisper API | GPT | Qwen3-TTS (ローカル) | 日本語ネイティブモデルの実力検証 |

### 3.2 パイプライン構成図

#### Route A: VAPI経由（Mode 1a / 1b / 2）

```
クライアント
  │
  │  POST /api/session { userId, voiceMode }
  ▼
サーバー
  │  Supabaseからユーザー記憶取得
  │  System Prompt 構築
  │  voiceMode → VAPI Assistant ID マッピング
  │  VAPI Token 発行
  ▼
クライアント
  │  VAPI SDK で接続 (Web: @vapi-ai/web, iOS: vapi-ios)
  ▼
VAPI (クラウド)
  ├── STT: 音声→テキスト
  ├── LLM: テキスト→応答
  └── TTS: 応答→音声
        │
        ├─ Mode 1a: OpenAI Realtime (一体型、カスタムTTSなし)
        ├─ Mode 1b: ElevenLabs (VAPI内蔵TTS)
        └─ Mode 2:  POST /api/vapi/tts (カスタムTTSエンドポイント)
                     │  Kuroshiro漢字→ひらがな変換
                     └→ ElevenLabs に変換済みテキストを送信
```

#### Route B: Qwen独立パイプライン（Mode 3）

```
クライアント (Push-to-Talk)
  │
  │  ① ボタン押下で録音開始
  │  ② ボタン離すと録音停止
  │
  │  POST /api/voice/talk { sessionId, audio (WAV/base64) }
  ▼
サーバー（全処理をサーバーで実行）
  │
  │  1. STT: Whisper API で音声→テキスト
  │  2. LLM: OpenAI GPT で応答生成（System Prompt + 記憶注入）
  │  3. TTS: Qwen3-TTS で応答→音声
  │
  │  レスポンス: { audio (WAV/base64), userTranscript, assistantResponse }
  ▼
クライアント
  │  受信した音声を再生
  │  トランスクリプトをログに表示
```

**Mode 3 のポイント**:
- クライアントは「録音→送信→再生」のみ。ロジックゼロ
- VAPI 非依存。サーバーが STT / LLM / TTS の全パイプラインを実行
- Push-to-Talk 方式（PoCではリアルタイム割り込み不要）
- 将来: ボイスクローン、話者切替等の Qwen 固有機能を拡張可能

### 3.3 セッション管理

**全モード共通**: セッション開始は `/api/session` を起点とする。

```
POST /api/session
  Request:  { userId: UUID, voiceMode: "1a" | "1b" | "kuroshiro" | "qwen" }
  Response:
    Mode 1a/1b/2: { sessionId, token, mode: "vapi" }
    Mode 3:       { sessionId, mode: "qwen" }
```

クライアントは `mode` フィールドを見て接続方法を切り替える:
- `"vapi"` → VAPI SDK で `token` を使って接続
- `"qwen"` → `/api/voice/talk` に音声を POST

---

## 4. API 一覧

### 4.1 セッション・音声

| Method | Endpoint | 説明 | 使用モード |
|--------|----------|------|-----------|
| POST | `/api/session` | セッション作成 | 全モード |
| POST | `/api/vapi/tts` | VAPI Custom TTS webhook | Mode 2 |
| POST | `/api/voice/talk` | 音声会話 (Push-to-Talk) | Mode 3 |
| POST | `/api/tts/qwen` | Qwen TTS 単体テスト | Mode 3 (テスト用) |

### 4.2 記憶・ツール（既存、全モード共通）

| Method | Endpoint | 説明 |
|--------|----------|------|
| POST | `/api/webhooks/call-ended` | 会話終了→記憶抽出 |
| POST | `/api/tools/calendar` | Google Calendar 操作 |
| POST | `/api/tools/docs` | Google Docs 操作 |
| POST | `/api/tools/location` | 位置情報→コンテキスト生成 |
| POST | `/api/tools/memo` | 明示的メモ保存 |

### 4.3 シミュレーション・管理（既存、全モード共通）

| Method | Endpoint | 説明 |
|--------|----------|------|
| POST | `/api/simulate/location` | 位置シミュレーション |
| POST | `/api/simulate/notification` | 通知シミュレーション |
| POST | `/api/cockpit/enroll` | 声紋登録 |
| GET | `/api/cockpit/users` | ユーザー一覧 |
| POST | `/api/cockpit/select` | ユーザー選択 |

---

## 5. 日本語発音検証

### 5.1 テストケース

| 漢字 | 正しい読み | 期待結果 |
|------|-----------|---------|
| 清水寺 | きよみずでら | Mode 2, 3 で正しく発音 |
| 金閣寺 | きんかくじ | 全モードで確認 |
| 銀閣寺 | ぎんかくじ | 全モードで確認 |
| 浅草寺 | せんそうじ | 全モードで確認 |
| 秋葉原 | あきはばら | 全モードで確認 |

### 5.2 評価指標

| 指標 | 計測方法 |
|------|---------|
| 発音正確度 | 人間が聴いて 5段階評価 |
| TTS レイテンシ | テキスト送信→音声返却の時間 (ms) |
| E2E レイテンシ | 発話終了→応答音声開始の時間 (ms) |

### 5.3 判定基準

A/Bテスト後、以下で本番モードを決定:
1. **発音正確度** > 90% (固有名詞で正しく読めるか)
2. **E2E レイテンシ** < 2秒
3. **運用コスト** (VAPI課金 vs ローカルQwen)

---

## 6. データベース（既存、変更なし）

### user_profiles

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary Key |
| name | TEXT | ユーザー識別名 |
| voice_profile_blob | TEXT | Base64 声紋データ |
| created_at | TIMESTAMP | 作成日時 |

### user_memories

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary Key |
| user_id | UUID | FK → user_profiles.id |
| fact | TEXT | 抽出されたファクト |
| source | TEXT | セッションID |
| created_at | TIMESTAMP | 作成日時 |

---

## 7. 技術スタック

| Layer | Technology | Purpose |
|-------|------------|---------|
| Framework | Next.js 15 (App Router) | API Routes + Debug UI |
| Language | TypeScript 5.x | 型安全性 |
| UI | React 19, Tailwind CSS | 開発者用デバッグUI |
| Voice (Mode 1a/1b/2) | VAPI.ai | リアルタイム音声会話基盤 |
| Voice (Mode 3) | Qwen3-TTS (ローカル) | 日本語ネイティブTTS |
| STT (Mode 3) | OpenAI Whisper API | 音声→テキスト |
| LLM | OpenAI GPT | 応答生成 |
| TTS前処理 | Kuroshiro | 漢字→ひらがな変換 |
| Database | Supabase PostgreSQL | ユーザー・記憶管理 |
| External APIs | Google Calendar, Docs, Geocoding | ツール実行 |
| Deploy Target | Cloud Run | 本番デプロイ先 |

---

## 8. 優先度ルール

| 優先度 | 対象 |
|--------|------|
| **High** | サーバーサイドロジック（API, DB, Webhook） |
| **High** | 音声パイプラインの疎通確認（4モード） |
| **High** | 日本語発音の比較検証 |
| **Low** | UIデザイン（開発者用管理画面レベルでOK） |
| **Low** | Picovoice統合、Camera Bridge |

---

## 9. 厳守事項

1. **Web固有のハック禁止**: スリープ対策、WakeLock等に工数を使わない
2. **Client is Thin**: クライアントにロジックを実装しない
3. **One API**: 全クライアントが同一APIを利用する
4. **ブラウザ Foreground 前提**: 表示状態で検証する
5. **移行互換性**: APIサーバーはネイティブアプリから修正なしで利用可能にする
