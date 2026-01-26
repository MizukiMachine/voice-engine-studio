# Voice Engine Studio - セッションサマリー

最終更新: 2026-01-24

## プロジェクト概要

**Voice Engine Studio** は、iOSネイティブ/Meta Glassアプリ開発の前段として、VAPI.aiを使った音声AIアシスタントのAPIとバックエンドロジックを検証するWebベースのPoCです。

## 現在のステータス

### 完了済み
- [x] Next.js 15 プロジェクト構築
- [x] Supabase統合（user_profiles, user_memories テーブル）
- [x] Google OAuth設定（Calendar, Docs API）
- [x] VAPI Assistant設定（4つのTools登録済み）
- [x] 全API実装（13エンドポイント）
- [x] E2Eテスト実装（70テスト通過）
- [x] Debug Console UI

### 進行中 - Issue #15
**VAPI Web SDK統合** - 実際の音声通話機能の実装

現在、VoiceInterfaceコンポーネントは:
- セッション作成APIを呼び出す ✅
- 実際のVAPI音声接続（WebRTC）を確立する ❌

## 環境設定

### .env に設定済みの値
```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://diaroeomiyinntmjrpuw.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGci...

# VAPI
VAPI_PRIVATE_KEY=2d19b84c-1919-4a89-8837-5f9f83acc455
VAPI_ASSISTANT_ID=ab86c67d-ec15-4d1a-af47-5b9bc6239121
NEXT_PUBLIC_VAPI_PUBLIC_KEY=703c11ae-7555-4363-bdb9-da5f7faa5c08

# Google OAuth (whisper-poc-485210 プロジェクト)
GOOGLE_MAPS_API_KEY=AIzaSyB4bztceUaoINQe0ImZp839HSquyX1auio
GOOGLE_CLIENT_ID=608392850079-...apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-...
GOOGLE_REFRESH_TOKEN=1//044RKWoMCjPmO...

# OpenAI
OPENAI_API_KEY=sk-proj-Y49-...
```

### 追加が必要な環境変数
```bash
# Issue #15 で必要
NEXT_PUBLIC_VAPI_ASSISTANT_ID=ab86c67d-ec15-4d1a-af47-5b9bc6239121
```

## VAPI Assistant 設定状況

- **Assistant ID**: ab86c67d-ec15-4d1a-af47-5b9bc6239121
- **Model**: GPT 5.2 (OpenAI) - ダッシュボードまたはコードで指定
- **Server URL**: ngrok経由で設定（`https://xxx.ngrok-free.app`）
- **登録済みTools**:
  1. `calendar_action` - Google Calendar操作
  2. `docs_action` - Google Docs操作
  3. `memo_action` - ユーザーメモ保存
  4. `map_action` - 位置情報取得

## 次の作業: Issue #15 の実装

### やること
1. `@vapi-ai/web` SDKをインストール済み（スタッシュ内）
2. `src/app/hooks/useVapi.ts` を作成 - VAPI SDKラッパーフック
3. `src/app/components/voice/VoiceInterface.tsx` を修正 - 実際の音声接続

### スタッシュされた作業
```bash
git stash list
# stash@{0}: On main: WIP: VAPI SDK integration for voice interface
git stash pop  # 作業を復元
```

### 実装計画
詳細は `/home/mizuki/.claude/plans/purring-churning-koala.md` を参照

### 検証手順
1. 開発サーバー起動: `npm run dev`
2. ngrok起動: `ngrok http 3000`
3. VAPIダッシュボードでServer URLを更新
4. ブラウザで `http://localhost:3000` を開く
5. ユーザー選択 → Start Session → 音声通話テスト

## GitHub Issues

| Issue | タイトル | ステータス |
|-------|---------|----------|
| #8 | Picovoice Wake Word | Open (低優先度) |
| #9 | Camera Bridge | Open (低優先度) |
| #15 | VAPI Web SDK Integration | Open (作業中) |

## ディレクトリ構造（主要）

```
voice-engine-studio/
├── src/app/
│   ├── api/
│   │   ├── session/route.ts       # VAPIセッション作成
│   │   ├── cockpit/               # ユーザー管理API
│   │   ├── tools/                 # VAPI Tool handlers
│   │   ├── webhooks/              # VAPI Webhook handlers
│   │   └── simulate/              # シミュレーター API
│   ├── components/
│   │   ├── voice/VoiceInterface.tsx  # ← 修正対象
│   │   ├── cockpit/CockpitPanel.tsx
│   │   └── log/ConversationLog.tsx
│   ├── hooks/
│   │   └── useVapi.ts             # ← 新規作成
│   └── lib/
│       ├── vapi.ts                # サーバーサイドVAPI
│       ├── supabase.ts
│       └── errors.ts
├── docs/
│   ├── ARCHITECTURE.md
│   ├── IMPLEMENTATION_PLAN.md
│   ├── API_SPECIFICATION.md
│   └── logs/                      # 作業ログ
└── __tests__/                     # テストファイル
```

## コマンドリファレンス

```bash
# 開発
npm run dev              # 開発サーバー起動
npm run build            # ビルド
npm test                 # テスト実行

# Git
git stash list           # スタッシュ一覧
git stash pop            # スタッシュ復元

# ngrok (Webhook用)
ngrok http 3000          # トンネル開始

# GitHub CLI
gh issue list            # Issue一覧
gh issue view 15         # Issue #15 詳細
```

## 注意事項

1. **`.env`の末尾スペース**: Supabase URLなどに末尾スペースがあると接続エラーになる
2. **VAPI model override**: `assistantOverrides.model`を使う場合、`provider`フィールドが必須
3. **ngrok URL**: 毎回変わるので、VAPIダッシュボードのServer URL更新が必要
