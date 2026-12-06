@echo off
setlocal
set "LARP_ROOT=%~dp0"
if "%LARP_ROOT:~-1%"=="\" set "LARP_ROOT=%LARP_ROOT:~0,-1%"

powershell -NoProfile -ExecutionPolicy Bypass -File "%LARP_ROOT%\bin\launch-nvidia.ps1" -Console series-x
endlocal
