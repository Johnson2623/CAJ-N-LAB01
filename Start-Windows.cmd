@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
title Cajon Lab - Gemini
if not exist "%~dp0start.mjs" goto missing
if not exist "%~dp0worker.mjs" goto missing
if not exist "%~dp0index.html" goto missing
where node.exe >nul 2>nul
if errorlevel 1 goto neednode
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if errorlevel 1 goto neednode
node.exe "%~dp0start.mjs"
if errorlevel 1 goto failed
exit /b 0

:missing
echo [Cajon Lab] Please extract ALL files from the ZIP first.
echo 找不到完整的程式檔案。請先關閉此視窗，再照以下步驟操作。
echo 1. 回到下載資料夾，在原本的 ZIP 壓縮檔上按右鍵，選「全部解壓縮」。
echo 2. 開啟解壓後的資料夾，確認以下四個檔案都在一起。
echo    Start-Windows.cmd   start.mjs   worker.mjs   index.html
echo 3. 在解壓後的資料夾雙擊 Start-Windows.cmd，請勿直接在 ZIP 內執行。
echo.
echo 目前的啟動檔位置 "%~dp0"
if not exist "%~dp0start.mjs" echo 缺少 start.mjs
if not exist "%~dp0worker.mjs" echo 缺少 worker.mjs
if not exist "%~dp0index.html" echo 缺少 index.html
goto failed

:neednode
echo 請從 https://nodejs.org/ 安裝 Node.js 22 或更新的 LTS 版本，完成後重新開啟啟動檔。
:failed
pause
exit /b 1
