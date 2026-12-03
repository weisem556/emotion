#!/bin/bash
set -e
echo "START $(date)"
cd /tmp
rm -rf u u.zip
echo "[1/5] downloading safe package..."
curl -fSL --retry 3 --max-time 180 https://cdn.jsdelivr.net/gh/weisem556/emotion@main/emotion-update-safe.zip -o u.zip
ls -l u.zip
echo "[2/5] extracting..."
python3 -m zipfile -e u.zip u
ls -l u/
echo "[3/5] backing up..."
cd /opt/tingyu/emotion
cp server.js server.js.bak2
cp knowledge-base.json knowledge-base.json.bak5
echo "[4/5] installing..."
cp /tmp/u/server.js /tmp/u/knowledge-base.json /tmp/u/knowledge-dynamic.js .
ls -l server.js knowledge-base.json knowledge-dynamic.js
echo "[5/5] restarting pm2..."
pm2 restart tingyu
sleep 2
echo "DEPLOY_DONE"
