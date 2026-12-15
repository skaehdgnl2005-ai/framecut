@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist "node_modules" (
  echo [FrameCut] Installing dependencies...
  call npm install
)

if not exist "dist\index.html" (
  echo [FrameCut] Building application...
  call npm run build
)

if not exist "dist-electron\main.cjs" (
  echo [FrameCut] Building Electron main process...
  call npm run build:electron
)

echo [FrameCut] Launching FrameCut...
start "" cmd /c "npm run start"
