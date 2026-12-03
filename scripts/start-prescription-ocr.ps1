$ErrorActionPreference = "Stop"
$projectRoot = Split-Path $PSScriptRoot -Parent
$pythonExe = Join-Path $projectRoot "server/.venv/Scripts/python.exe"
if (!(Test-Path $pythonExe)) { throw "Run py -m venv server/.venv and install FastAPI/Uvicorn first." }
Set-Location $projectRoot
& $pythonExe -m uvicorn server.app:app --host 127.0.0.1 --port 8000
