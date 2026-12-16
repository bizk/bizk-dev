#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
npm run build
host=root@147.93.147.231
key=$(mktemp)
trap 'rm -f "$key"' EXIT
install -m 600 "${VPS_KEY:-$HOME/.ssh/github_deploy}" "$key"
ssh_opts=(-o BatchMode=yes -o IdentitiesOnly=yes -i "$key")
ssh "${ssh_opts[@]}" "$host" 'mkdir -p /var/www/simulacion-transporte /etc/simulacion-transporte'
printf -v options '%q ' "${ssh_opts[@]}"
rsync -rz --chmod=D755,F644 -e "ssh $options" dist/assets/ "$host:/var/www/simulacion-transporte/assets/"
rsync -rz --chmod=F644 -e "ssh $options" dist/index.html "$host:/var/www/simulacion-transporte/"
rsync -rz --chmod=D755,F644 -e "ssh $options" deploy/ "$host:/etc/simulacion-transporte/"
ssh "${ssh_opts[@]}" "$host" 'bash /etc/simulacion-transporte/install.sh'
