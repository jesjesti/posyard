#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

if [ -x "app_env/bin/python" ]; then
  exec app_env/bin/python main.py
else
  echo "Virtual environment not found. Running setup first..."
  exec bash setup_and_run.sh
fi
