#!/bin/bash
# Qwen3-TTS Server Stop Script
# Reference: Issue #18 - Implement local Qwen3-TTS integration

set -e

# Configuration
PID_FILE=".qwen-server.pid"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "🛑 Stopping Qwen3-TTS Server..."
echo ""

# Check if PID file exists
if [ ! -f "$PID_FILE" ]; then
    echo -e "${YELLOW}No PID file found. Server may not be running.${NC}"
    exit 0
fi

# Read PID
PID=$(cat "$PID_FILE")

# Check if process is running
if ps -p "$PID" > /dev/null 2>&1; then
    echo "Killing server process (PID: $PID)..."
    kill "$PID"

    # Wait for process to terminate
    for i in {1..10}; do
        if ! ps -p "$PID" > /dev/null 2>&1; then
            echo -e "${GREEN}✓ Server stopped successfully${NC}"
            rm "$PID_FILE"
            exit 0
        fi
        sleep 1
    done

    # Force kill if still running
    echo -e "${YELLOW}Force killing server...${NC}"
    kill -9 "$PID" 2>/dev/null || true
    rm "$PID_FILE"
    echo -e "${GREEN}✓ Server force stopped${NC}"
else
    echo -e "${YELLOW}Process not found (PID: $PID). Cleaning up...${NC}"
    rm "$PID_FILE"
fi
