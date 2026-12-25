# AVENOR Backend Launcher (FastAPI + CatBoost/EBM + MongoDB Atlas)
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $repoRoot "backend"

# Prevent Matplotlib font cache permission/lock delays on Windows
$env:MPLCONFIGDIR = $env:TEMP

Write-Host "Starting AVENOR FastAPI backend at http://127.0.0.1:8000 ..." -ForegroundColor Green
Push-Location $backendDir
try {
    python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
} finally {
    Pop-Location
}
