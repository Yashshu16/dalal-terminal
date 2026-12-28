# DalalTerminal one-command launcher for Windows PowerShell
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting DalalTerminal (₹0 zero-key local mode)..." -ForegroundColor Yellow

# Backend setup
$venvPy = Join-Path $root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $venvPy)) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Cyan
    python -m venv (Join-Path $root "backend\.venv")
    & $venvPy -m pip install -r (Join-Path $root "backend\requirements.txt")
}

# Frontend setup
if (-not (Test-Path (Join-Path $root "frontend\node_modules"))) {
    Write-Host "Installing frontend packages..." -ForegroundColor Cyan
    Push-Location (Join-Path $root "frontend")
    npm install
    Pop-Location
}

$backendJob = Start-Process -FilePath $venvPy `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory (Join-Path $root "backend") `
    -PassThru

Write-Host "Backend started (PID $($backendJob.Id)) -> http://127.0.0.1:8000/docs" -ForegroundColor Green
Write-Host "Starting frontend dev server -> http://localhost:5173" -ForegroundColor Green

try {
    Push-Location (Join-Path $root "frontend")
    npm run dev
} finally {
    Pop-Location
    if ($backendJob -and -not $backendJob.HasExited) {
        Stop-Process -Id $backendJob.Id -Force -ErrorAction SilentlyContinue
    }
}
