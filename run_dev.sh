#!/bin/bash
# Development mode: Run Flask and React dev server separately
# React will proxy API requests to Flask

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}╔════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║    ODE Visualizer - Development Mode   ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════╝${NC}"
echo

# Check if Python virtual environment exists
if [ ! -d ".venv" ]; then
    echo -e "${YELLOW}Creating Python virtual environment...${NC}"
    python3 -m venv .venv
fi

# Activate virtual environment
source .venv/bin/activate

# Install Python dependencies
echo -e "${GREEN}Installing Python dependencies...${NC}"
pip install -q -r requirements.txt

# Check if node_modules exists
if [ ! -d "frontend/node_modules" ]; then
    echo -e "${GREEN}Installing Node.js dependencies...${NC}"
    cd frontend
    npm install
    cd ..
fi

echo
echo -e "${GREEN}Starting development servers...${NC}"
echo -e "${BLUE}Flask API: http://localhost:5000${NC}"
echo -e "${BLUE}React App: http://localhost:3000${NC}"
echo

# Start Flask in background
python api.py &
FLASK_PID=$!

# Start React dev server
cd frontend
npm start &
REACT_PID=$!

# Wait and cleanup on exit
cleanup() {
    echo -e "\n${YELLOW}Shutting down servers...${NC}"
    kill $FLASK_PID 2>/dev/null
    kill $REACT_PID 2>/dev/null
    exit 0
}

trap cleanup SIGINT SIGTERM

# Wait for any process to exit
wait

