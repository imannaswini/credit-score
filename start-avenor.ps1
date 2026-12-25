# AVENOR Full-Stack Local Dev Launcher (FastAPI :8000 + Vite :3000)
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $repoRoot "backend"
$frontendDir = Join-Path $repoRoot "frontend"

$env:MPLCONFIGDIR = $env:TEMP

Write-Host "Launching AVENOR Backend (http://127.0.0.1:8000)..." -ForegroundColor Green
$backendProc = Start-Process -FilePath "python" `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $backendDir `
    -PassThru

Write-Host "Launching AVENOR Frontend (http://localhost:3000)..." -ForegroundColor Green
try {
    Push-Location $frontendDir
    npm.cmd run dev -- --port 3000
} finally {
    Pop-Location
    if ($backendProc -and -not $backendProc.HasExited) {
        Write-Host "Stopping AVENOR Backend..." -ForegroundColor Yellow
        Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
