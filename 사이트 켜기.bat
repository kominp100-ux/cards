@echo off
chcp 65001 >nul
title 카드뉴스 실험실 사이트
cd /d "%~dp0"
echo 사이트를 켰습니다. 이 창을 닫으면 사이트가 꺼집니다.
start "" http://localhost:8787
node scripts\serve.mjs
pause
