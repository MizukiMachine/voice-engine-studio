# 通知・位置情報機能仕様

このドキュメントは、プッシュ通知読み上げ機能（TTS）と位置情報連動POI（Point of Interest）通知機能の要件と実装について記述しています。

---

## 1. プッシュ通知読み上げ機能

### 概要

デバイスで受信したプッシュ通知を音声で読み上げる機能。通知のタイミングや読み上げ内容をユーザー設定でカスタマイズ可能。

### サーバー側機能

**APIエンドポイント**: `POST /api/simulate/notification`

| 機能 | 説明 |
|------|------|
| **TTS生成** | TTSプロバイダーを使用して通知テキストを音声合成 |
| **ユーザー設定対応** | `user_profiles`テーブルから各ユーザーの設定を取得 |
| **テキストクリーンアップ** | 絵文字・URL削除、空白圧縮 |
| **文字数制限** | 最大文字数を超える場合、単語境界で切り捨て |

#### ユーザー設定 (`user_profiles`テーブル)

| 設定項目 | カラム名 | 型 | デフォルト | 説明 |
|----------|----------|----|-----------|------|
| 通知TTS有効/無効 | `notification_tts_enabled` | BOOLEAN | true | 読み上げ機能のオン/オフ |
| 最大文字数 | `notification_tts_max_length` | INTEGER | 200 | 読み上げ最大文字数 |
| タイトル読み上げ | `notification_tts_include_title` | BOOLEAN | true | タイトルを読み上げるか |
| 本文読み上げ | `notification_tts_include_body` | BOOLEAN | true | 本文を読み上げるか |

#### リクエスト形式

```json
{
  "userId": "string (任意)",
  "type": "message | calendar | reminder | alert | custom",
  "title": "string (任意)",
  "content": "string (必須)",
  "appName": "string (任意)"
}
```

#### レスポンス形式

TTS無効時:
```json
{
  "success": true,
  "skipped": true,
  "reason": "Notification TTS is disabled"
}
```

TTS生成時:
```json
{
  "success": true,
  "skipped": false,
  "notification": {
    "type": "message",
    "title": "string",
    "content": "string",
    "appName": "string"
  },
  "tts": {
    "text": "読み上げテキスト",
    "audio": "base64エンコードされた音声データ"
  }
}
```

#### TTSメッセージテンプレート

| タイプ | テンプレート |
|-------|-------------|
| メッセージ | `{appName}から通知です。{title}。{content}` |
| カレンダー | `{appName}から通知です。カレンダーのリマインダーです。{title}。{content}` |
| リマインダー | `{appName}から通知です。リマインダーです。{title}。{content}` |
| アラート | `{appName}から通知です。重要な通知です。{title}。{content}` |
| カスタム | `{appName}から通知です。{title}。{content}` |

#### テキスト処理ルール

- 絵文字削除（Unicode範囲: U+1F600-U+1F64F, U+1F300-U+1F5FF, U+1F680-U+1F6FF, U+2600-U+26FF, U+2700-U+27BF）
- URL削除（http://, https://）
- 複数の空白を単一の空白に圧縮
- 最大文字数超過時、単語境界で切り捨て
- 切り捨てたテキストには"..."を付加

#### 音声設定

- **プロバイダー**: 設定されたTTSプロバイダー
- **ボイス**: ユーザーのカスタムボイス（会話設定と同じ）
- **速度**: 1.0（通知用に固定）

#### プライバシー

- **サーバー保存**: なし（保存しない）
- **ログ**: メタ情報のみ（通知内容はログに出力しない）
- **保持期間**: 即時破棄（メモリ上のみ）

---

### シミュレーター機能 (WebブラウザUI)

**UIコンポーネント**: `SimulatorPanel.tsx`

| 入力項目 | フィールド名 | 型 | 必須 | プレースホルダー |
|----------|-------------|----|----|----------------|
| タイプ | `type` | select | - | message/calendar/reminder/alert/custom |
| タイトル | `title` | text | - | "例: 会議のリマインダー" |
| 本文 | `content` | textarea | 必須 | "通知内容..." |
| アプリ名 | `appName` | text | - | "例: LINE" |

**アクションボタン**: "通知を送信"（紫）

---

## 2. 位置情報連動POI通知機能

### 概要

ユーザーの位置情報に基づいて近くのPOI（Point of Interest）を検出し、音声説明を提供する機能。同じPOIに対する重複通知を防ぐクールタイム管理を含む。

### サーバー側機能

**APIエンドポイント**: `POST /api/tools/location`（Vapi Function Call用）

| 機能 | 説明 |
|------|------|
| **逆ジオコーディング** | 緯度経度を住所に変換 |
| **周辺POI検索** | Google Places APIで近隣の場所を検索 |
| **POI説明生成** | 文脈に応じた説明を生成（1文、50文字以内） |
| **POI TTS** | 説明文を音声合成 |
| **クールタイム管理** | 同一POIへの重複通知を抑制 |

#### ユーザー設定 (`user_profiles`テーブル)

| 設定項目 | カラム名 | 型 | デフォルト | 説明 |
|----------|----------|----|-----------|------|
| クールタイム | `location_cool_time` | INTEGER | 1800000 (30分) | 同一POI再通知までの待機時間(ms) |
| 検索半径 | `location_search_radius` | INTEGER | 100 | POI検索半径(メートル) |

#### 通知履歴 (`user_poi_notifications`テーブル)

| カラム名 | 型 | 説明 |
|----------|----|------|
| `id` | UUID | 主キー |
| `user_id` | UUID | user_profiles.idの外部キー |
| `poi_id` | TEXT | Google Places place_id |
| `poi_name` | TEXT | POI名 |
| `notified_at` | TIMESTAMP | 通知時刻 |
| `latitude` | REAL | 通知時の緯度 |
| `longitude` | REAL | 通知時の経度 |

**インデックス**: `idx_user_poi (user_id, poi_id, notified_at)`

#### Vapi Function Call形式

```json
{
  "message": {
    "toolCallList": [{
      "id": "string",
      "function": {
        "name": "string",
        "arguments": {
          "action": "reverse_geocode | nearby_places",
          "latitude": number,
          "longitude": number,
          "userId": "string (任意)",
          "type": "string (任意)",
          "radius": "number (任意)"
        }
      }
    }]
  }
}
```

#### レスポンス形式 (nearby_places)

クールタイム中:
```json
{
  "success": true,
  "skipped": true,
  "remainingTime": number,
  "lastNotification": {
    "poi_name": "string",
    "notified_at": "string"
  },
  "places": [...]
}
```

通知生成時:
```json
{
  "success": true,
  "skipped": false,
  "places": [
    {
      "place_id": "string",
      "name": "string",
      "address": "string",
      "types": ["string"],
      "rating": number,
      "reviewCount": number
    }
  ],
  "poi": {
    "name": "string",
    "types": ["string"],
    "description": "string",
    "audio": "base64音声"
  },
  "count": number,
  "searchRadius": number
}
```

#### 処理フロー

1. クライアントから座標を受信
2. Google Places APIで近くのPOIを検索（半径設定可能）
3. クールタイムチェック → 通知履歴をクエリ
4. クールタイム中 → スキップ（remaining_timeを返却）
5. 通知OK → 説明文生成 + TTS合成
6. 通知履歴を記録
7. 説明文 + 音声をクライアントに返却

#### クールタイムロジック

- `user_id + poi_id` の最新通知履歴をクエリ
- `notified_at` がクールタイム期間内の場合 → スキップ
- それ以外 → 通知実行
- エラー時 → フェイルオープン（通知許可）

---

### シミュレーター機能 (WebブラウザUI)

**APIエンドポイント**: `POST /api/simulate/location`

| 入力項目 | フィールド名 | 型 | 必須 | プレースホルダー | デフォルト |
|----------|-------------|----|----|----------------|-----------|
| 緯度 | `latitude` | number | 必須 | - | 35.6812 |
| 経度 | `longitude` | number | 必須 | - | 139.7671 |
| 場所名 | `placeName` | text | - | "例: 東京駅" | - |

#### クライアント側処理（計画中）

- クライアント側でGoogle Maps Geocoding APIを呼び出し
- 場所名（例: "東京駅"）→ 座標に変換
- 変換後の座標を `/api/simulate/location` に送信

**アクションボタン**: "位置情報を送信"（緑）

**注意**: 現在の実装はシステム通知メッセージを作成するのみで、実際のセッションへの注入はTODOとして未実装。

---

## 3. 設定管理API

シミュレーター機能で使用されるユーザー設定は以下のAPIで管理:

| エンドポイント | メソッド | 説明 |
|----------------|----------|------|
| `/api/cockpit/settings` | GET | ユーザー設定取得 |
| `/api/cockpit/settings` | PUT | ユーザー設定更新 |

---

## 4. 外部API

| API | 用途 |
|-----|------|
| **Google Maps Geocoding API** | 場所名を座標に変換 |
| **Google Maps Places API** | 近隣POI検索 |
| **TTSプロバイダー** | 通知・POI説明の音声合成 |

---

## 5. データベーススキーマ

### user_profiles

```sql
CREATE TABLE user_profiles (
  id UUID PRIMARY KEY,
  name TEXT,
  voice_profile_blob TEXT,

  -- 位置情報設定
  location_cool_time INTEGER DEFAULT 1800000,
  location_search_radius INTEGER DEFAULT 100,

  -- 通知設定
  notification_tts_enabled BOOLEAN DEFAULT true,
  notification_tts_max_length INTEGER DEFAULT 200,
  notification_tts_include_title BOOLEAN DEFAULT true,
  notification_tts_include_body BOOLEAN DEFAULT true,

  created_at TIMESTAMP DEFAULT NOW()
);
```

### user_poi_notifications

```sql
CREATE TABLE user_poi_notifications (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES user_profiles(id),
  poi_id TEXT,
  poi_name TEXT,
  notified_at TIMESTAMP DEFAULT NOW(),
  latitude REAL,
  longitude REAL
);

CREATE INDEX idx_user_poi ON user_poi_notifications(user_id, poi_id, notified_at);
```

---

## 6. 設計原則

- **Client is Thin, Server is Fat**: 全てのロジック（STT/LLM/TTS）をサーバー側で実行
- **One API**: 全クライアント（Web/iOS/Meta Glass）で同一のAPIセットを使用
- **WebRTCクライアント**: クライアントはWebRTC接続を維持
- **サーバー側プロキシ**: サーバーがWebRTCとTTSプロバイダー間を中継
- **プライバシー優先**: 通知内容はログ出力や保存を行わない
