# Pot-Desktop Development Runner (PowerShell)
# Sets up MSVC environment and runs Tauri dev

& "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x64

$env:PATH = "C:\Users\Kelly\.cargo\bin;C:\Users\Kelly\AppData\Roaming\npm;" + $env:PATH

Set-Location "C:\Users\Kelly\Desktop\pot-desktop"

# Kill old Pot process if running
Stop-Process -Name pot -Force -ErrorAction SilentlyContinue

pnpm tauri dev