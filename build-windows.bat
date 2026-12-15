@echo off
setlocal
cd /d "%~dp0"
echo === APEX Track Day : creation de l'installateur Windows ===
where node >nul 2>nul || (echo Node.js 20 ou plus est requis : https://nodejs.org & pause & exit /b 1)
call npm install || goto :err
call npm run build || goto :err
call npm --prefix desktop install || goto :err
call npm --prefix desktop run dist || goto :err
echo.
echo Termine. Installateur et version portable dans : desktop\release
start "" "desktop\release"
exit /b 0
:err
echo.
echo Une etape a echoue (voir le message ci-dessus).
pause
exit /b 1
