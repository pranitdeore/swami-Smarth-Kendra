# Start the backend and web app for local development (Windows PowerShell).
# Usage: powershell -ExecutionPolicy Bypass -File scripts/dev.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path "backend/.venv")) {
  Write-Host "Creating backend virtual environment..."
  python -m venv backend/.venv
  & backend/.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt
}

Write-Host "Applying database migrations..."
Push-Location backend
& ./.venv/Scripts/python.exe -m alembic upgrade head
Pop-Location

Start-Process powershell -ArgumentList @(
  "-NoExit",
  "-Command",
  "cd '$root/backend'; `$env:APP_ENV='development'; `$env:SEED_DEMO_DATA='true'; ./.venv/Scripts/python.exe -m uvicorn app.main:app --reload --port 8000"
)

if (-not (Test-Path "node_modules")) {
  Write-Host "Installing workspace dependencies..."
  npm install --workspace @swami/web --include-workspace-root
}

Start-Process powershell -ArgumentList @("-NoExit", "-Command", "cd '$root'; npm run dev --workspace @swami/web")
Write-Host "API: http://127.0.0.1:8000/api/docs   Web: http://127.0.0.1:5173"
