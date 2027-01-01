@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
  python scripts\connect.py --render
) else (
  py -3 scripts\connect.py --render
)
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
