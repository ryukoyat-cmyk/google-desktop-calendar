@echo off
start "" /wait "%~dp0GoogleDesktopCalendar.exe" --calendar-check
set "result=%errorlevel%"
if "%result%"=="0" (echo PASS - Windows startup, SQLite, DPAPI, tray, calendar and display) else (echo FAILED - code %result%)
pause
exit /b %result%
