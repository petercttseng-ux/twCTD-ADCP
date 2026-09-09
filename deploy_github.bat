@echo off
chcp 65001 >nul
REM ============================================================
REM  臺灣周邊海域 CTD 及 ADCP 展示平台 — 一鍵部署至 GitHub Pages
REM  使用前請先在 GitHub 建立空的 petercttseng-ux/twCTD-ADCP
REM ============================================================
setlocal
set REPO=https://github.com/petercttseng-ux/twCTD-ADCP.git
cd /d "%~dp0"

git rev-parse --git-dir >nul 2>&1 || git init -b main
git remote get-url origin >nul 2>&1 || git remote add origin %REPO%
git remote set-url origin %REPO%

git add -A
git diff --cached --quiet && echo 沒有變更需要提交。 || git commit -m "更新展示平台與分析成果"

echo.
echo 推送至 %REPO% ...
git branch -M main
git push -u origin main || goto :fail

echo.
echo === 推送完成 ===
echo 請到 GitHub → Settings → Pages，將 Source 設為 Branch: main / 資料夾: /docs
echo 網址： https://petercttseng-ux.github.io/twCTD-ADCP/
goto :eof

:fail
echo.
echo 推送失敗。請確認：
echo   1. GitHub 上已建立 petercttseng-ux/twCTD-ADCP（建立時不要勾選 README／.gitignore）
echo   2. 本機已設定 GitHub 認證（git credential manager 或 Personal Access Token）
pause
