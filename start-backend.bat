@echo off
title Foodie Lovers Restaurant - Backend Server
echo ============================================
echo   Foodie Lovers Restaurant - Backend Server
echo ============================================
echo.

cd /d "%~dp0backend"

if not exist ".env" (
  echo Creating .env from .env.example...
  copy ".env.example" ".env" >nul
)

if not exist "node_modules" (
  echo Installing backend dependencies...
  call npm.cmd install
  if errorlevel 1 (
    echo.
    echo ERROR: npm install failed. Make sure Node.js is installed.
    pause
    exit /b 1
  )
)

echo Starting server on http://localhost:3000 ...
echo Press Ctrl+C to stop the server.
echo.
node server.js
pause
