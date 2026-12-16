#!/bin/sh
set -eu

export PORT="${PORT:-80}"
envsubst '${PORT}' < /etc/nginx/conf.d/default.conf > /tmp/nginx.conf
mv /tmp/nginx.conf /etc/nginx/conf.d/default.conf

alembic upgrade head
exec supervisord -n -c /etc/supervisor/conf.d/supervisord.conf
