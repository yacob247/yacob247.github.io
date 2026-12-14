@echo off
setlocal
cd /d "%~dp0"
title BAST Tests
if not exist ".venv\Scripts\python.exe" (
  echo Run BAST-SETUP.bat first.
  pause
  exit /b 1
)
call ".venv\Scripts\activate.bat"
echo ==========================================
echo       BAST - Automated Tests
echo ==========================================
python -m compileall -q .
if errorlevel 1 goto failed
python -m unittest discover -s tests -v
if errorlevel 1 goto failed
python bast.py --help
if errorlevel 1 goto failed
echo.
echo All local automated test steps passed.
pause
exit /b 0
:failed
echo.
echo One or more tests failed. Copy the error output to review it.
pause
exit /b 1
