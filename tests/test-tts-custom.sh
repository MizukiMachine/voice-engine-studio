#!/bin/bash
# Test script for /api/tts/custom endpoint

BASE_URL="${BASE_URL:-http://localhost:3000}"

echo "Testing /api/tts/custom endpoint"
echo "================================"
echo ""

# Test 1: Health check
echo "1. GET Health Check"
curl -s "$BASE_URL/api/tts/custom" | jq .
echo ""
echo ""

# Test 2: Single kanji conversion (清水寺)
echo "2. POST 清水寺"
curl -s -X POST "$BASE_URL/api/tts/custom" \
  -H "Content-Type: application/json" \
  -d '{"text":"清水寺","mode":"hiragana","fallback":true}' | jq .
echo ""
echo ""

# Test 3: Single kanji conversion (金閣寺)
echo "3. POST 金閣寺"
curl -s -X POST "$BASE_URL/api/tts/custom" \
  -H "Content-Type: application/json" \
  -d '{"text":"金閣寺","mode":"hiragana","fallback":true}' | jq .
echo ""
echo ""

# Test 4: Single kanji conversion (銀閣寺)
echo "4. POST 銀閣寺"
curl -s -X POST "$BASE_URL/api/tts/custom" \
  -H "Content-Type: application/json" \
  -d '{"text":"銀閣寺","mode":"hiragana","fallback":true}' | jq .
echo ""
echo ""

# Test 5: Sentence with kanji
echo "5. POST 清水寺に行きます"
curl -s -X POST "$BASE_URL/api/tts/custom" \
  -H "Content-Type: application/json" \
  -d '{"text":"清水寺に行きます","mode":"hiragana","fallback":true}' | jq .
echo ""
echo ""

# Test 6: Katakana mode
echo "6. POST 東京 (katakana mode)"
curl -s -X POST "$BASE_URL/api/tts/custom" \
  -H "Content-Type: application/json" \
  -d '{"text":"東京","mode":"katakana","fallback":true}' | jq .
echo ""
echo ""

# Test 7: Error handling - missing text
echo "7. POST Error: missing text"
curl -s -X POST "$BASE_URL/api/tts/custom" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
echo ""
echo ""

echo "================================"
echo "Tests completed"
