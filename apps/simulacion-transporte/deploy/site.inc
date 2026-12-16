root /var/www/simulacion-transporte;
index index.html;
gzip on;
gzip_types text/css application/javascript text/javascript;
location /assets/ {
    try_files $uri =404;
    add_header Cache-Control "public, max-age=31536000, immutable";
}
location / {
    try_files $uri $uri/ =404;
    add_header Cache-Control "no-cache";
}
