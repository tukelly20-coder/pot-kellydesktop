@echo off
REM Pot-Desktop Development Runner
REM Sets up MSVC environment and runs Tauri dev (hidden window)

if /i "%~1" neq "--hidden" (
    powershell -NoProfile -WindowStyle Hidden -Command "Start-Process -FilePath '%~f0' -ArgumentList '--hidden' -WindowStyle Hidden"
    exit /b
)

set "LOG_FILE=%~dp0run.log"
set "SESSION_ID=SESSION_%RANDOM%_%RANDOM%"

REM Kill existing Pot-Desktop app, its splash screen, and its Vite/Tauri dev processes first
taskkill /F /T /IM pot.exe >nul 2>&1
powershell -NoProfile -Command "Get-WmiObject Win32_Process | Where-Object { ($_.Name -eq 'powershell.exe' -and $_.CommandLine -like '*startup_splash.ps1*') -or ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*pot-kellydesktop*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 1420 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1
timeout /t 1 /nobreak >nul

echo [%date% %time%] Starting Pot-Desktop... [%SESSION_ID%] > "%LOG_FILE%"

REM Show startup progress splash screen until app finishes loading
start "" powershell -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File "%~dp0startup_splash.ps1" -LogFile "%LOG_FILE%" -SessionId "%SESSION_ID%"

if exist "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" (
    call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x64 >> "%LOG_FILE%" 2>&1
)

set PATH=C:\Users\Kelly\AppData\Local\Programs\Python\Python312;C:\Users\Kelly\AppData\Local\Programs\Python\Python312\Scripts;C:\Users\Kelly\.cargo\bin;C:\Users\Kelly\AppData\Roaming\npm;%PATH%

cd /d "C:\Users\Kelly\Desktop\pot-kellydesktop"

REM --- Check Python + pypinyin (needed for the Chinese pinyin feature) ---
python --version >nul 2>&1
if errorlevel 1 (
    echo [WARN] Python not found. Pinyin feature disabled. >> "%LOG_FILE%"
    echo        Install Python 3, add it to PATH, then run: pip install pypinyin >> "%LOG_FILE%"
) else (
    python -c "import pypinyin" >nul 2>&1
    if errorlevel 1 (
        echo [INFO] pypinyin missing, installing... >> "%LOG_FILE%"
        python -m pip install pypinyin >> "%LOG_FILE%" 2>&1
    ) else (
        echo [INFO] pypinyin OK >> "%LOG_FILE%"
    )
)

pnpm tauri dev >> "%LOG_FILE%" 2>&1
