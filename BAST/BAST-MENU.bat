@echo off
setlocal
cd /d "%~dp0"
title BAST Tool Launcher
if not exist ".venv\Scripts\python.exe" (
  echo Run BAST-SETUP.bat first.
  pause
  exit /b 1
)
call ".venv\Scripts\activate.bat"
:menu
cls
echo ==========================================
echo       BAST - Browser Autonomy Tools
echo ==========================================
echo 1. Start local demo website
echo 2. Open demo in protected browser + governor
echo 3. Resource governor on a website
echo 4. Browser firewall on a website
echo 5. CDN / TLS diagnostics
echo 6. Capture a page into the local archive
echo 7. Browse and automatically archive pages
echo 8. Price capture from a website
echo 9. Watch a product price in a browser
echo 10. Audit a local folder for portability
echo 11. Run automated tests
echo 0. Exit
echo.
set /p choice="Select a tool: "
if "%choice%"=="1" goto demo
if "%choice%"=="2" goto protected
if "%choice%"=="3" goto resource
if "%choice%"=="4" goto firewall
if "%choice%"=="5" goto cdn
if "%choice%"=="6" goto archive
if "%choice%"=="7" goto archivebrowse
if "%choice%"=="8" goto price
if "%choice%"=="9" goto pricewatch
if "%choice%"=="10" goto portability
if "%choice%"=="11" goto tests
if "%choice%"=="0" exit /b 0
goto menu

:demo
python bast.py demo
pause
goto menu

:protected
set /p url="Website URL (or http://127.0.0.1:8765 for the demo): "
python bast.py browse "%url%" --firewall --governor
pause
goto menu

:resource
set /p url="Website URL: "
python bast.py resource watch "%url%"
pause
goto menu

:firewall
set /p url="Website URL: "
python bast.py firewall browse "%url%"
pause
goto menu

:cdn
set /p url="Website URL: "
python bast.py cdn check "%url%"
pause
goto menu

:archive
set /p url="Website URL: "
python bast.py archive capture "%url%" --rendered
pause
goto menu

:archivebrowse
set /p url="Starting website URL: "
python bast.py archive browse "%url%"
pause
goto menu

:price
set /p url="Product URL: "
python bast.py price capture "%url%" --rendered
pause
goto menu

:pricewatch
set /p url="Product URL: "
python bast.py price watch "%url%" --interval 10
pause
goto menu

:portability
set /p folder="Folder to audit: "
python bast.py portability scan "%folder%"
pause
goto menu

:tests
python -m compileall -q .
python -m unittest discover -s tests -v
pause
goto menu
