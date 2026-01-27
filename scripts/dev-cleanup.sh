#!/bin/bash
# Pre-startup cleanup script
# Ensures clean state before starting dev servers
# Resolves: stale lock files, port conflicts, corrupted Turbopack cache
# WARNING: Kills ALL Next.js and Qwen processes for this project

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
PROJECT_NAME="$(basename "$PROJECT_DIR")"

NEXT_PORT=${NEXT_PORT:-3000}
QWEN_PORT=${QWEN_PORT:-8000}

# Set SKIP_QWEN_CLEANUP=true to preserve Qwen TTS server during cleanup
# Useful for development where Qwen runs as a persistent service
SKIP_QWEN_CLEANUP=${SKIP_QWEN_CLEANUP:-false}

echo "[cleanup] 🔥 Aggressive cleanup for $PROJECT_NAME"
if [ "$SKIP_QWEN_CLEANUP" = true ]; then
  echo "[cleanup] ⚠️  SKIP_QWEN_CLEANUP=true - preserving Qwen TTS server"
fi
echo ""

# --- 1. Kill ALL Next.js processes for this project (by command line) ---
# This catches processes that may not be on the expected port
echo "[cleanup] Killing Next.js processes..."
NEXT_PIDS=$(ps aux | grep -E "next dev|next-server" | grep -v grep | grep "$PROJECT_DIR" | awk '{print $2}' || true)
if [ -n "$NEXT_PIDS" ]; then
  echo "[cleanup]   Found Next.js PIDs: $NEXT_PIDS"
  echo "$NEXT_PIDS" | xargs -r kill 2>/dev/null || true
  sleep 1
  # Force kill any survivors
  NEXT_PIDS=$(ps aux | grep -E "next dev|next-server" | grep -v grep | grep "$PROJECT_DIR" | awk '{print $2}' || true)
  if [ -n "$NEXT_PIDS" ]; then
    echo "[cleanup]   Force killing: $NEXT_PIDS"
    echo "$NEXT_PIDS" | xargs -r kill -9 2>/dev/null || true
  fi
else
  echo "[cleanup]   No Next.js processes found"
fi

# --- 2. Kill ALL Qwen TTS server processes for this project ---
# Skip if SKIP_QWEN_CLEANUP=true (persistent service mode)
if [ "$SKIP_QWEN_CLEANUP" = true ]; then
  echo "[cleanup] Skipping Qwen TTS server cleanup (persistent mode)"
else
  echo "[cleanup] Killing Qwen TTS server processes..."
  QWEN_PIDS=$(ps aux | grep -E "qwen_tts_server.py" | grep -v grep | awk '{print $2}' || true)
  if [ -n "$QWEN_PIDS" ]; then
    echo "[cleanup]   Found Qwen PIDs: $QWEN_PIDS"
    echo "$QWEN_PIDS" | xargs -r kill 2>/dev/null || true
    sleep 1
    # Force kill any survivors
    QWEN_PIDS=$(ps aux | grep -E "qwen_tts_server.py" | grep -v grep | awk '{print $2}' || true)
    if [ -n "$QWEN_PIDS" ]; then
      echo "[cleanup]   Force killing: $QWEN_PIDS"
      echo "$QWEN_PIDS" | xargs -r kill -9 2>/dev/null || true
    fi
  else
    echo "[cleanup]   No Qwen processes found"
  fi
fi

# --- 3. Kill any process holding our ports (final sweep) ---
# Respect SKIP_QWEN_CLEANUP for Qwen port
echo "[cleanup] Port sweep..."
for PORT in $NEXT_PORT; do
  PORT_PIDS=$(lsof -ti:"$PORT" 2>/dev/null || true)
  if [ -n "$PORT_PIDS" ]; then
    echo "[cleanup]   Port $PORT held by PIDs: $PORT_PIDS - killing"
    echo "$PORT_PIDS" | xargs -r kill -9 2>/dev/null || true
  fi
done

if [ "$SKIP_QWEN_CLEANUP" = false ]; then
  for PORT in $QWEN_PORT; do
    PORT_PIDS=$(lsof -ti:"$PORT" 2>/dev/null || true)
    if [ -n "$PORT_PIDS" ]; then
      echo "[cleanup]   Port $PORT held by PIDs: $PORT_PIDS - killing"
      echo "$PORT_PIDS" | xargs -r kill -9 2>/dev/null || true
    fi
  done
fi

# --- 4. Remove ALL Next.js lock files ---
echo "[cleanup] Removing lock files..."
find "$PROJECT_DIR/.next" -name "lock" -type f -delete 2>/dev/null || true
rm -f "$PROJECT_DIR/.next/dev/lock" 2>/dev/null || true

# --- 5. Remove corrupted Turbopack cache ---
# If cache corruption is detected, wipe entire .next directory
if [ -d "$PROJECT_DIR/.next" ]; then
  CORRUPT=false
  if [ -d "$PROJECT_DIR/.next/dev" ]; then
    # Check for zero-byte SST files (corruption marker)
    if find "$PROJECT_DIR/.next" -name "*.sst" -empty 2>/dev/null | head -1 | grep -q .; then
      CORRUPT=true
    fi
    # Check for .meta without .sst
    while IFS= read -r meta; do
      sst="${meta%.meta}.sst"
      if [ ! -f "$sst" ]; then
        CORRUPT=true
        break
      fi
    done < <(find "$PROJECT_DIR/.next" -name "*.meta" -type f 2>/dev/null)
  fi

  if [ "$CORRUPT" = true ]; then
    echo "[cleanup] ⚠️  Corrupted cache detected - wiping .next/"
    rm -rf "$PROJECT_DIR/.next"
  fi
fi

# --- 6. Clean stale PID files ---
echo "[cleanup] Cleaning PID files..."
if [ -f "$PROJECT_DIR/.qwen-server.pid" ]; then
  PID=$(cat "$PROJECT_DIR/.qwen-server.pid")
  if ! ps -p "$PID" > /dev/null 2>&1; then
    rm -f "$PROJECT_DIR/.qwen-server.pid"
  fi
fi

# --- 7. Verify ports are free ---
echo "[cleanup] Verifying ports are free..."
BLOCKED=false
for PORT in $NEXT_PORT $QWEN_PORT; do
  if lsof -ti:"$PORT" > /dev/null 2>&1; then
    echo "[cleanup] ⚠️  Port $PORT still blocked!"
    BLOCKED=true
  fi
done

if [ "$BLOCKED" = false ]; then
  echo "[cleanup] ✅ All ports free - ready to start"
else
  echo "[cleanup] ❌ Some ports still blocked - this should not happen"
  exit 1
fi
