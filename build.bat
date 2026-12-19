@echo off
chcp 65001 >nul
setlocal
title Pot-Desktop Release Builder

echo ==================================================
echo   Pot-Desktop - Build ban Release (.exe nhe RAM)
echo ==================================================
echo.

set "PROJECT_DIR=%~dp0"
set "LOG_FILE=%PROJECT_DIR%build.log"
set "RELEASE_EXE=%PROJECT_DIR%src-tauri\target\release\pot.exe"

echo [%date% %time%] Starting Pot-Desktop release build... > "%LOG_FILE%"

if exist "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" (
    call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x64 >> "%LOG_FILE%" 2>&1
)

set PATH=C:\Users\Kelly\AppData\Local\Programs\Python\Python312;C:\Users\Kelly\AppData\Local\Programs\Python\Python312\Scripts;C:\Users\Kelly\.cargo\bin;C:\Users\Kelly\AppData\Roaming\npm;%PATH%

cd /d "%PROJECT_DIR%"

echo [1/4] Dang tat pot.exe va tien trinh dev cu (neu co)...
taskkill /F /T /IM pot.exe >nul 2>&1
powershell -NoProfile -Command "Get-WmiObject Win32_Process | Where-Object { ($_.Name -eq 'powershell.exe' -and $_.CommandLine -like '*startup_splash.ps1*') -or ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*pot-kellydesktop*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 1420 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1
timeout /t 1 /nobreak >nul

echo [2/4] Kiem tra Python va pypinyin...
python --version >nul 2>&1
if errorlevel 1 (
    echo [CANH BAO] Khong tim thay Python. Tinh nang pinyin se bi tat.
    echo [WARN] Python not found. >> "%LOG_FILE%"
) else (
    python -c "import pypinyin" >nul 2>&1
    if errorlevel 1 (
        echo        Dang cai dat pypinyin...
        python -m pip install pypinyin >> "%LOG_FILE%" 2>&1
    ) else (
        echo        pypinyin OK.
    )
)

echo [3/4] Dang build Tauri release (--bundles none)...
echo        Lan dau co the mat vai phut de bien dich Rust. Vui long cho...
echo.
call pnpm tauri build --bundles none
if errorlevel 1 (
    echo.
    echo [LOI] Build that bai! Kiem tra chi tiet tai: %LOG_FILE%
    echo [%date% %time%] Build FAILED. >> "%LOG_FILE%"
    pause
    exit /b 1
)

echo.
echo [4/4] Build thanh cong!
echo [%date% %time%] Build SUCCEEDED: %RELEASE_EXE% >> "%LOG_FILE%"
if exist "%RELEASE_EXE%" (
    echo        File .exe: %RELEASE_EXE%
    echo.
    choice /C YN /N /M "Chay Pot-Desktop ban Release ngay bay gio? [Y/N]: "
    if errorlevel 2 (
        echo Ban co the mo truc tiep file pot.exe o duong dan tren.
        explorer /select,"%RELEASE_EXE%"
    ) else (
        start "" "%RELEASE_EXE%"
    )
) else (
    echo [CANH BAO] Khong tim thay file pot.exe tai: %RELEASE_EXE%
    pause
)

endlocal
