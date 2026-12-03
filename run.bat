@echo off
REM Pot-Desktop Development Runner
REM Sets up MSVC environment and runs Tauri dev

call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x64

set PATH=C:\Users\Kelly\AppData\Local\Programs\Python\Python312;C:\Users\Kelly\AppData\Local\Programs\Python\Python312\Scripts;C:\Users\Kelly\.cargo\bin;C:\Users\Kelly\AppData\Roaming\npm;%PATH%

cd /d "C:\Users\Kelly\Desktop\pot-kellydesktop"

REM Kill old Pot process if running
taskkill /F /IM pot.exe >nul 2>&1

REM --- Check Python + pypinyin (needed for the Chinese pinyin feature) ---
python --version >nul 2>&1
if errorlevel 1 (
    echo [WARN] Python not found. Pinyin feature disabled.
    echo        Install Python 3, add it to PATH, then run: pip install pypinyin
) else (
    python -c "import pypinyin" >nul 2>&1
    if errorlevel 1 (
        echo [INFO] pypinyin missing, installing...
        python -m pip install pypinyin
    ) else (
        echo [INFO] pypinyin OK
    )
)

pnpm tauri dev