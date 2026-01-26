#!/bin/bash
# Qwen3-TTS Server Startup Script
# Reference: Issue #18 - Implement local Qwen3-TTS integration

set -e

# Configuration
VENV_DIR="./qwen-env"
SERVER_PORT=8000
HOST="127.0.0.1"
PID_FILE=".qwen-server.pid"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "🚀 Starting Qwen3-TTS Server..."
echo ""

# Check if server is already running
if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    if ps -p "$PID" > /dev/null 2>&1; then
        echo -e "${YELLOW}Server is already running (PID: $PID)${NC}"
        echo "Use './scripts/qwen-stop.sh' to stop it first."
        exit 1
    else
        # Remove stale PID file
        rm "$PID_FILE"
    fi
fi

# Check if virtual environment exists
if [ ! -d "$VENV_DIR" ]; then
    echo -e "${RED}Virtual environment not found at $VENV_DIR${NC}"
    echo "Please set up the environment first:"
    echo "  python3.12 -m venv $VENV_DIR"
    echo "  source $VENV_DIR/bin/activate"
    echo "  pip install qwen-tts fastapi uvicorn torch flash-attn"
    exit 1
fi

# Activate virtual environment
echo "📦 Activating virtual environment..."
source "$VENV_DIR/bin/activate"

# Check if required packages are installed
echo "🔍 Checking dependencies..."
if ! python -c "import qwen_tts" 2>/dev/null; then
    echo -e "${RED}qwen-tts not installed. Installing...${NC}"
    pip install qwen-tts fastapi uvicorn torch flash-attn
fi

# Start the server in background
echo "🎤 Starting Qwen3-TTS server on http://$HOST:$SERVER_PORT..."
nohup python qwen_tts_server.py > .qwen-server.log 2>&1 &
SERVER_PID=$!

# Save PID
echo $SERVER_PID > "$PID_FILE"

# Wait for server to be ready
echo "⏳ Waiting for server to start..."
sleep 3

# Check if server started successfully
if ps -p "$SERVER_PID" > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Server started successfully (PID: $SERVER_PID)${NC}"
    echo ""
    echo "Server details:"
    echo "  URL: http://$HOST:$SERVER_PORT"
    echo "  Health: http://$HOST:$SERVER_PORT/health"
    echo "  Generate: POST http://$HOST:$SERVER_PORT/generate"
    echo ""
    echo "Logs: .qwen-server.log"
    echo "Stop: ./scripts/qwen-stop.sh"
else
    echo -e "${RED}✗ Failed to start server${NC}"
    rm "$PID_FILE"
    cat .qwen-server.log
    exit 1
fi
