#!/usr/bin/env bash
# 臺灣周邊海域 CTD 及 ADCP 展示平台 — 一鍵部署至 GitHub Pages
set -e
REPO="https://github.com/petercttseng-ux/twCTD-ADCP.git"
cd "$(dirname "$0")"

git rev-parse --git-dir >/dev/null 2>&1 || git init -b main
git remote get-url origin >/dev/null 2>&1 || git remote add origin "$REPO"
git remote set-url origin "$REPO"

git add -A
git diff --cached --quiet && echo "沒有變更需要提交。" || git commit -m "更新展示平台與分析成果"
git branch -M main
git push -u origin main

echo
echo "=== 推送完成 ==="
echo "請到 GitHub → Settings → Pages，Source 設為 Branch: main／資料夾: /docs"
echo "網址： https://petercttseng-ux.github.io/twCTD-ADCP/"
