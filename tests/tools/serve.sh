#!/bin/bash
# jalankan: serve.sh <dir-repo> ; menyalakan PHP built-in server di 127.0.0.1:8081
cd "$1"
export LF_DB_USER=lf LF_DB_PASS=lfpass
PHP_CLI_SERVER_WORKERS=8 php -d display_errors=0 -d log_errors=1 -d error_log=/tmp/php-error.log -S 127.0.0.1:8081 -t "$1" >/tmp/php-server.log 2>&1 &
echo $! > /tmp/php-server.pid
for i in $(seq 1 20); do curl -s -o /dev/null http://127.0.0.1:8081/api/kategori/list.php && break; sleep 0.5; done
