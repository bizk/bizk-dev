#!/bin/bash
set -eu
cd /etc/simulacion-transporte
install -m 644 site.inc /etc/nginx/snippets/simulacion-transporte.inc
config=/etc/nginx/conf.d/simulacion-transporte.conf
if [ ! -e "$config" ]; then
    install -m 644 http.conf "$config"
fi
nginx -t
systemctl reload nginx
if ! grep -q 'listen 443' "$config"; then
    chmod 755 enable-https
    install -m 644 simulacion-transporte-https.{service,timer} /etc/systemd/system/
    systemctl daemon-reload
    systemctl enable --now simulacion-transporte-https.timer
fi
