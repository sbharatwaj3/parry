@echo off
rem Double-click on Windows.
title Parry
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Parry needs Node.js 20 or newer: https://nodejs.org
  pause
  exit /b 1
)
node bin\parry.mjs
if errorlevel 1 pause
