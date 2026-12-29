#!/bin/bash
mkdir -p /run/mysqld; chown mysql:mysql /run/mysqld
if ! mariadb -uroot -e "select 1" >/dev/null 2>&1; then
  (nohup mysqld_safe >/tmp/mysqld.log 2>&1 &)
  for i in $(seq 1 40); do mariadb -uroot -e "select 1" >/dev/null 2>&1 && break; sleep 1; done
fi
