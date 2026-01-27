#!/bin/bash
# Pre-startup cleanup script
# Ensures clean state before starting dev servers
# Resolves: stale lock files, port conflicts, corrupted Turbopack cache

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

NEXT_PORT=${NEXT_PORT:-3000}
QWEN_PORT=${QWEN_PORT:-8000}

# --- 1. Kill stale processes on dev ports ---
for PORT in $NEXT_PORT $QWEN_PORT; do
  PIDS=$(lsof -ti:"$PORT" 2>/dev/null || true)
  if [ -n "$PIDS" ]; then
    echo "[cleanup] Killing stale process on port $PORT (PIDs: $PIDS)"
    echo "$PIDS" | xargs kill 2>/dev/null || true
    sleep 1
    # Force kill if still alive
    PIDS=$(lsof -ti:"$PORT" 2>/dev/null || true)
    if [ -n "$PIDS" ]; then
      echo "$PIDS" | xargs kill -9 2>/dev/null || true
    fi
  fi
done

# --- 2. Remove stale Next.js lock file ---
LOCK_FILE="$PROJECT_DIR/.next/dev/lock"
if [ -f "$LOCK_FILE" ]; then
  echo "[cleanup] Removing stale lock file: $LOCK_FILE"
  rm -f "$LOCK_FILE"
fi

# --- 3. Repair corrupted Turbopack cache ---
# If .next exists but internal SST files are missing/corrupt, wipe and rebuild
if [ -d "$PROJECT_DIR/.next" ]; then
  # Check for the specific corruption pattern: .meta files referencing missing .sst files
  CORRUPT=false
  if [ -d "$PROJECT_DIR/.next/dev" ]; then
    # Quick heuristic: if dev/lock was stale, cache may be corrupt
    # Also check for zero-byte SST files
    find "$PROJECT_DIR/.next" -name "*.sst" -empty 2>/dev/null | head -1 | grep -q . && CORRUPT=true
    # Check if any .meta files exist without corresponding .sst
    while IFS= read -r meta; do
      sst="${meta%.meta}.sst"
      if [ ! -f "$sst" ]; then
        CORRUPT=true
        break
      fi
    done < <(find "$PROJECT_DIR/.next" -name "*.meta" -type f 2>/dev/null)
  fi

  if [ "$CORRUPT" = true ]; then
    echo "[cleanup] Corrupted Turbopack cache detected, removing .next/"
    rm -rf "$PROJECT_DIR/.next"
  fi
fi

# --- 4. Clean stale Qwen PID file ---
PID_FILE="$PROJECT_DIR/.qwen-server.pid"
if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if ! ps -p "$PID" > /dev/null 2>&1; then
    echo "[cleanup] Removing stale Qwen PID file (PID $PID not running)"
    rm -f "$PID_FILE"
  fi
fi

echo "[cleanup] Done"
