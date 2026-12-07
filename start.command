#!/bin/bash
# macOS: double-click (or run `bash start.command` in Terminal) to open the site.
cd "$(dirname "$0")"
PORT=8765
( sleep 1.2; open "http://localhost:$PORT/" ) &
if command -v python3 >/dev/null 2>&1; then
  python3 -m http.server "$PORT"
elif command -v ruby >/dev/null 2>&1; then
  ruby -run -e httpd . -p "$PORT"
else
  echo "需要 python3：在终端运行 xcode-select --install 安装后再试。"
  read -r
fi
