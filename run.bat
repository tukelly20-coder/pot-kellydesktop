@echo off
REM Pot-Desktop Development Runner
REM Sets up MSVC environment and runs Tauri dev

call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x64

set PATH=C:\Users\Kelly\.cargo\bin;C:\Users\Kelly\AppData\Roaming\npm;%PATH%

cd /d "C:\Users\Kelly\Desktop\pot-kellydesktop"

REM Kill old Pot process if running
taskkill /F /IM pot.exe >nul 2>&1

pnpm tauri dev