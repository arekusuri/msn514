#!/bin/bash
# Run the ODE Visualizer web application
# This script builds the React frontend and starts the Flask backend

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}╔════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║      ODE Visualizer Web Application    ║${NC}"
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

# Build React frontend
echo -e "${GREEN}Building React frontend...${NC}"
cd frontend
npm run build
cd ..

echo
echo -e "${GREEN}✓ Build complete!${NC}"
echo -e "${BLUE}Starting server at http://localhost:5000${NC}"
echo

# Run Flask server
python api.py

