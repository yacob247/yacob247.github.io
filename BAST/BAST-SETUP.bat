@echo off
setlocal
cd /d "%~dp0"
title BAST Setup
echo ==========================================
echo       BAST - Install and Setup
echo ==========================================
where py >nul 2>nul
if errorlevel 1 (
  echo Python launcher "py" was not found. Install Python 3.11 or newer first.
  pause
  exit /b 1
)
if not exist ".venv\Scripts\python.exe" (
  echo Creating virtual environment...
  py -3 -m venv .venv
  if errorlevel 1 goto failed
)
call ".venv\Scripts\activate.bat"
echo Installing Python requirements...
python -m pip install --upgrade pip
if errorlevel 1 goto failed
pip install -r requirements.txt
if errorlevel 1 goto failed
echo Installing Playwright Chromium...
python -m playwright install chromium
if errorlevel 1 goto failed
echo.
echo BAST setup completed.
echo Run BAST-MENU.bat to open the launcher.
pause
exit /b 0
:failed
echo.
echo Setup failed. Read the error above and check your Python installation and internet connection.
pause
exit /b 1
