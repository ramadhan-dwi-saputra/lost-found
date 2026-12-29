#!/bin/bash
# Menjalankan semua tes terhadap sebuah salinan repo.
#   bash tests/jalankan-semua.sh [folder-repo] [be|fe|kontrak] [berkas-tes]    (tanpa folder-repo = repo induk folder ini; tanpa argumen ke-2 = semua)
# Mandiri: memasang PHP, MariaDB, dan jsdom bila belum ada. Aman dijalankan dari folder mana pun.
# Proses latar belakang di sandbox mati di akhir tiap panggilan bash, jadi satu panggilan = satu kali jalan.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "${1:-$HERE/..}" && pwd)
ONLY=${2:-all}
FILTER=${3:-}   # opsional: hanya berkas tes ini (mis. be-klaim.mjs)
export NODE_PATH="$HERE/node_modules" LF_REPO="$REPO"

if ! command -v php >/dev/null || ! command -v mariadb >/dev/null; then
  apt-get update -qq >/dev/null 2>&1
  apt-get install -y -qq php-cli php-mysql php-mbstring mariadb-server >/dev/null 2>&1
fi
[ -d "$HERE/node_modules/jsdom" ] || (cd "$HERE" && npm ci >/dev/null 2>&1 || npm install >/dev/null 2>&1)
bash "$HERE/tools/env.sh"

fresh_db() {
  mariadb -uroot -e "DROP DATABASE IF EXISTS lostfound" && mariadb -uroot < "$REPO/database/schema.sql"
  mariadb -uroot -e "CREATE USER IF NOT EXISTS 'lf'@'127.0.0.1' IDENTIFIED BY 'lfpass'; GRANT ALL ON lostfound.* TO 'lf'@'127.0.0.1'; CREATE USER IF NOT EXISTS 'lf'@'localhost' IDENTIFIED BY 'lfpass'; GRANT ALL ON lostfound.* TO 'lf'@'localhost';"
}
start_be() { rm -rf /tmp/be && cp -r "$REPO" /tmp/be && rm -rf /tmp/be/tests /tmp/be/.git && cp /tmp/be/api/_lib/config.example.php /tmp/be/api/_lib/config.php && bash "$HERE/tools/serve.sh" /tmp/be; }
stop_be() { [ -f /tmp/php-server.pid ] && kill "$(cat /tmp/php-server.pid)" 2>/dev/null; true; }
run_be()  { fresh_db; start_be; (cd "$HERE" && timeout 240 node "$1"); local rc=$?; stop_be; return $rc; }
run_fe()  {
  rm -rf /tmp/fe && cp -r "$REPO/frontend" /tmp/fe && sed -i 's/USE_MOCK: false/USE_MOCK: true/' /tmp/fe/assets/js/config.js
  php -S 127.0.0.1:8082 -t /tmp/fe >/tmp/fe.log 2>&1 & local pid=$!; sleep 1
  (cd "$HERE" && timeout 240 node "$1"); local rc=$?; kill $pid 2>/dev/null; return $rc
}
run_kontrak() { fresh_db; start_be; (cd "$HERE" && timeout 120 node kontrak-mock-vs-be.mjs); local rc=$?; stop_be; return $rc; }

declare -A R
if [ "$ONLY" = all ] || [ "$ONLY" = be ]; then
  for t in $(cd "$HERE" && ls be-*.mjs); do [ -n "$FILTER" ] && [ "$t" != "$FILTER" ] && continue; echo "### $t"; run_be "$t" 2>&1 | grep -E "GAGAL|HASIL|ERROR"; R[$t]=${PIPESTATUS[0]}; done
fi
if [ "$ONLY" = all ] || [ "$ONLY" = fe ]; then
  for t in $(cd "$HERE" && ls fe-*.js); do [ -n "$FILTER" ] && [ "$t" != "$FILTER" ] && continue; echo "### $t"; run_fe "$t" 2>&1 | grep -E "GAGAL|HASIL|error JS|ERROR"; R[$t]=${PIPESTATUS[0]}; done
fi
if { [ "$ONLY" = all ] || [ "$ONLY" = kontrak ]; } && [ -z "$FILTER" ]; then
  echo "### kontrak-mock-vs-be.mjs"; run_kontrak 2>&1 | grep -E "BEDA|beda|KONTRAK|ADA PERBEDAAN|ERROR"; R[kontrak]=${PIPESTATUS[0]}
fi
echo; echo "=== RINGKASAN ==="; bad=0
for k in $(printf '%s\n' "${!R[@]}" | sort); do [ "${R[$k]}" = 0 ] && echo "LULUS  $k" || { echo "GAGAL  $k (kode ${R[$k]})"; bad=1; }; done
exit $bad
