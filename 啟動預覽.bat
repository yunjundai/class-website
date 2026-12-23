@echo off
chcp 65001 >nul
echo ============================================
echo   班級網頁本機預覽伺服器啟動中...
echo   網址：http://localhost:8080
echo   關閉此視窗即可停止伺服器
echo ============================================
start "" "http://localhost:8080/index.html"
python -m http.server 8080
pause
