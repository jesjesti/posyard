#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "================================================"
echo "  PosYard Local Print Agent - Setup (macOS/Linux)"
echo "================================================"

PY_BIN=""
if command -v python3 >/dev/null 2>&1; then
  PY_BIN="python3"
elif command -v python >/dev/null 2>&1; then
  PY_BIN="python"
else
  echo "[ERROR] Python 3 is not installed."
  echo "Install it from https://www.python.org/downloads/ and try again."
  exit 1
fi

if [ ! -x "app_env/bin/python" ]; then
  echo "[1/3] Creating virtual environment..."
  "$PY_BIN" -m venv app_env
fi

echo "[2/3] Installing required packages..."
app_env/bin/python -m pip install --upgrade pip >/dev/null 2>&1 || true
app_env/bin/pip install -r requirements-common.txt

echo "[3/3] Starting PosYard Print Agent..."
exec app_env/bin/python main.py
