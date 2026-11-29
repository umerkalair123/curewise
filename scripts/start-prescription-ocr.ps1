$ErrorActionPreference = "Stop"
$projectRoot = Split-Path $PSScriptRoot -Parent
$pythonExe = Join-Path $projectRoot "server/.venv/Scripts/python.exe"
if (!(Test-Path $pythonExe)) { throw "Run python -m venv server/.venv and install server/requirements.txt first. See docs/PRESCRIPTION_OCR.md." }
Set-Location $projectRoot
if (!(Test-Path "server/models/TROCR-MED-07/best/model.safetensors")) { throw "Model weights are missing. See docs/PRESCRIPTION_OCR.md." }
& $pythonExe -m uvicorn server.app:app --host 127.0.0.1 --port 8000
