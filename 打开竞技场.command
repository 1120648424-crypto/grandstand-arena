#!/bin/zsh
cd "${0:A:h}" || exit 1
node_bin=$(command -v node)
if [[ -z "$node_bin" && -x /Applications/ChatGPT.app/Contents/Resources/node ]]; then
  node_bin=/Applications/ChatGPT.app/Contents/Resources/node
fi
if [[ -z "$node_bin" ]]; then
  print '本地版需要 Node.js 18 或以上版本。也可以直接在浏览器打开已发布的竞技场。'
  read -r '?按回车退出'
  exit 1
fi
port=4191
while lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; do ((port++)); done
PORT=$port "$node_bin" server.mjs &
server_pid=$!
trap 'kill $server_pid 2>/dev/null' EXIT
for attempt in {1..30}; do
  curl --silent --fail "http://localhost:$port/arena-mode" >/dev/null && break
  sleep .1
done
for browser in 'Google Chrome' 'Microsoft Edge' 'Safari'; do
  if [[ -d "/Applications/$browser.app" ]]; then
    open -a "$browser" "http://localhost:$port/"
    break
  fi
done
print '竞技场已打开。关闭此窗口将结束本地服务。'
wait $server_pid
