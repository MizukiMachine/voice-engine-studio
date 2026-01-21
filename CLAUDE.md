# Voice Engine PoC - Claude Code 作業ガイドライン

## プロジェクト概要

**目的**: iOSネイティブ/Meta Glassアプリ開発の前段として、APIの疎通確認とバックエンドロジックの検証を行うWebベースのPoC

**設計思想**: Client is Thin, Server is Fat
- クライアント: Debug Console（音声/模擬データ送信、レスポンス確認）
- サーバー: Core Logic（記憶、判断、ツール実行の完全集約）
- **必須**: ネイティブアプリ移行時にAPIサーバーを修正なしで利用できる設計

## ログ駆動開発 (Log-Driven Development)

### 概要

このプロジェクトでは「ログ駆動開発」を採用する。すべての実装作業は、作業ログとして記録しながら進める。

### ログの目的

1. **一貫性の維持**: 過去のやり取りや決定事項がブレないようにする
2. **追跡可能性**: 何をいつ実装したか、なぜその決定をしたかを明確にする
3. **引き継ぎ**: 新しいセッションでも文脈を失わずに作業を継続できる
4. **デバッグ**: 問題発生時に実装経緯を遡れる

### ログの構造

```
docs/
├── ARCHITECTURE.md          # システム構成・技術スタック
├── IMPLEMENTATION_PLAN.md   # 実装計画（Issue分解・DAG）
├── API_SPECIFICATION.md     # API仕様書
└── logs/
    ├── YYYY-MM-DD-001.md    # 日次作業ログ（連番）
    ├── YYYY-MM-DD-002.md
    └── ...
```

### 作業ログのフォーマット

各作業ログファイルは以下の形式で記載する：

```markdown
# 作業ログ: YYYY-MM-DD-NNN

## セッション情報
- 開始時刻: HH:MM
- 対象Phase/Issue: Phase X, Issue #Y

## 作業目標
- 本セッションで達成すること

## 実装内容

### 1. [作業項目]
- 実装したファイル: `path/to/file.ts`
- 変更内容の概要
- 重要な決定事項とその理由

### 2. [作業項目]
...

## 発生した問題と解決策
- 問題: XXX
- 解決策: YYY

## 次回への申し送り
- 未完了タスク
- 注意点

## 作成・更新ファイル一覧
- `path/to/file1.ts` - 新規作成
- `path/to/file2.ts` - 更新
```

### 作業開始時のルーティン

1. `docs/logs/` に新しいログファイルを作成
2. 前回のログを確認し、申し送り事項を把握
3. 本セッションの作業目標を記載
4. 実装を開始

### 作業終了時のルーティン

1. 実装内容をログに記録
2. 発生した問題と解決策を記載
3. 次回への申し送りを記載
4. 作成・更新ファイル一覧を更新

## 優先度ルール

- **High**: サーバーサイドロジック（API, DB, Webhook）の完成度
- **High**: シミュレータ機能によるバックエンドロジックの網羅的テスト
- **Low**: UIデザイン（開発者用管理画面レベルでOK）

## 厳守事項

> **strict_rule**: Web固有のハック（スリープ対策等）に工数を使わず、APIの疎通確認に集中すること

- ブラウザForeground前提で動作確認
- WakeLock/黒画面対策は実装しない
- UIは開発者用管理画面レベルでOK

## 技術スタック

| Layer | Technology | Purpose |
|-------|------------|---------|
| Framework | Next.js 15 (App Router) | SSR, API Routes |
| Language | TypeScript 5.x | Type safety |
| UI | React 19, Tailwind CSS | Simple debug UI |
| Audio (Client) | Picovoice Web (WASM) | WakeWord, Voiceprint |
| Voice AI | VAPI.ai | GPT-4o, Vision, TTS/STT |
| Database | Supabase PostgreSQL | user_profiles, user_memories |
| External APIs | Google Calendar, Docs, Geocoding | Tool execution |

## ディレクトリ構造

```
voice-engine-full/
├── CLAUDE.md                 # このファイル
├── docs/
│   ├── ARCHITECTURE.md       # システム構成図
│   ├── IMPLEMENTATION_PLAN.md # 実装計画
│   ├── API_SPECIFICATION.md  # API仕様
│   └── logs/                 # 作業ログ
├── src/
│   └── app/
│       ├── page.tsx          # Main debug console
│       ├── api/
│       │   ├── session/route.ts
│       │   ├── webhooks/
│       │   │   └── call-ended/route.ts
│       │   ├── tools/
│       │   │   ├── calendar/route.ts
│       │   │   ├── docs/route.ts
│       │   │   ├── location/route.ts
│       │   │   └── memo/route.ts
│       │   ├── simulate/
│       │   │   ├── location/route.ts
│       │   │   └── notification/route.ts
│       │   └── cockpit/
│       │       ├── enroll/route.ts
│       │       ├── users/route.ts
│       │       └── select/route.ts
│       ├── components/
│       │   ├── cockpit/
│       │   ├── voice/
│       │   ├── simulator/
│       │   └── log/
│       └── lib/
│           ├── supabase.ts
│           └── vapi.ts
├── supabase/
│   └── functions/
│       └── extract-facts/
│           └── index.ts
└── types/
```

## 環境変数

```bash
# ============================================================
# 公開しても安全（クライアントで使用 - NEXT_PUBLIC_* プレフィックス）
# ============================================================

# VAPI (Public Key はクライアント接続用、公開前提)
NEXT_PUBLIC_VAPI_PUBLIC_KEY=

# Supabase (Anon Key はRLSで保護、公開前提)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# Picovoice (Access Key はWASM用、公開前提)
NEXT_PUBLIC_PICOVOICE_ACCESS_KEY=

# App URL (デプロイ先URL - Webhook設定等で使用)
NEXT_PUBLIC_APP_URL=

# ============================================================
# 絶対に公開禁止（サーバーサイドのみ）
# ============================================================

# VAPI (Private Key - 絶対に公開禁止)
VAPI_PRIVATE_KEY=
VAPI_ASSISTANT_ID=
# VAPI_WEBHOOK_SECRET=  # Webhook署名検証用（本番時に追加）

# Supabase (Service Role Key - RLSをバイパス、絶対に公開禁止)
SUPABASE_SERVICE_ROLE_KEY=

# Google Cloud (OAuth認証情報 - 絶対に公開禁止)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REFRESH_TOKEN=
GOOGLE_MAPS_API_KEY=

# OpenAI (API Key - 絶対に公開禁止)
OPENAI_API_KEY=
```

### Supabase Edge Functions用シークレット

Edge Functions内で使用する環境変数は、Supabaseシークレットとして別途設定が必要:

```bash
# Supabase CLIでシークレット設定
supabase secrets set OPENAI_API_KEY=sk-xxx
```
