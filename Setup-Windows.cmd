@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if %ERRORLEVEL% equ 0 (
  py -3 scripts\connect.py
) else (
  python scripts\connect.py
)
pause
