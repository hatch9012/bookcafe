@echo off
powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0bookcafe-key.ps1" -Mode Register
exit /b %ERRORLEVEL%
