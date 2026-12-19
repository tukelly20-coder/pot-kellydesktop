@echo off
REM Pot-Desktop Development Runner
REM Sets up MSVC environment and runs Tauri dev (hidden window)

if /i "%~1" neq "--hidden" (
    powershell -NoProfile -WindowStyle Hidden -Command "Start-Process -FilePath '%~f0' -ArgumentList '--hidden' -WindowStyle Hidden"
    exit /b
)

set "LOG_FILE=%~dp0run.log"
echo [%date% %time%] Starting Pot-Desktop... > "%LOG_FILE%"

call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x64 >> "%LOG_FILE%" 2>&1

set PATH=C:\Users\Kelly\AppData\Local\Programs\Python\Python312;C:\Users\Kelly\AppData\Local\Programs\Python\Python312\Scripts;C:\Users\Kelly\.cargo\bin;C:\Users\Kelly\AppData\Roaming\npm;%PATH%

cd /d "C:\Users\Kelly\Desktop\pot-kellydesktop"

REM Kill old Pot process if running
taskkill /F /IM pot.exe >nul 2>&1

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