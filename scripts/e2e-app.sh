#!/usr/bin/env bash
# E2E настоящего приложения в Linux-контейнере (docs/TESTING.md, раздел 6.2).
#  1. Образ: сборщик Tauri (docker/Dockerfile.linux) + Xvfb, WebKitWebDriver, tauri-driver, sshd.
#  2. Отладочная сборка приложения — свои node_modules и target в томах Docker:
#     папки хоста (macOS) не перезаписываются линуксовыми бинарниками.
#  3. sshd с пользователем e2e, ключ с passphrase, чистая папка данных приложения,
#     ssh-agent; tauri-driver на виртуальном экране; сценарии — node --test e2e/app.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# 1. Образы (контекст — только docker/: файлы проекта образу не нужны)
if ! docker image inspect devconsole-hub-linux-builder >/dev/null 2>&1; then
    docker build -f "$ROOT/docker/Dockerfile.linux" -t devconsole-hub-linux-builder "$ROOT/docker"
fi

docker build -q -f "$ROOT/docker/Dockerfile.e2e" -t devconsole-hub-e2e "$ROOT/docker" >/dev/null

# 2–3. Сборка и сценарии
docker run --rm \
    -v "$ROOT:/app" \
    -v devconsole-hub-e2e-node-modules:/app/node_modules \
    -v devconsole-hub-cargo-registry:/root/.cargo/registry \
    -v devconsole-hub-cargo-git:/root/.cargo/git \
    -v devconsole-hub-target:/app/src-tauri/target \
    devconsole-hub-e2e bash -c '
set -euo pipefail

echo "==> Сборка (debug)"
npm ci --no-audit --no-fund >/dev/null 2>&1
npx tauri build --debug --no-bundle >/tmp/build.log 2>&1 || { tail -50 /tmp/build.log; exit 1; }

echo "==> sshd и ключ"
/usr/sbin/sshd
ssh-keygen -q -t ed25519 -N kp -C e2e -f /root/e2e_key
install -d -o e2e -g e2e -m 700 /home/e2e/.ssh
install -o e2e -g e2e -m 600 /root/e2e_key.pub /home/e2e/.ssh/authorized_keys

export E2E_APP=/app/src-tauri/target/debug/consoles-work
export E2E_KEY=/root/e2e_key
export CONSOLES_DATA_DIR="$(mktemp -d)"
eval "$(ssh-agent -s)" >/dev/null

echo "==> Сценарии"
dbus-run-session -- xvfb-run -a -s "-screen 0 1400x900x24" bash -c "
  tauri-driver >/tmp/tauri-driver.log 2>&1 &
  sleep 2
  node --test --test-concurrency=1 e2e/app/app.test.mjs
"
'
