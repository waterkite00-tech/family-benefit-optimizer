# Docker 없이 로컬 실행(SQLite). 같은 Wi-Fi 의 휴대폰에서 http://<PC IP>:3000 으로 접속 가능.
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location "$root\backend"
if (-not (Test-Path .venv)) { python -m venv .venv; .\.venv\Scripts\python -m pip install -r requirements.txt }
Start-Process -NoNewWindow .\.venv\Scripts\python -ArgumentList "-m","uvicorn","app.main:app","--host","0.0.0.0","--port","8000"
Set-Location "$root\frontend"
if (-not (Test-Path node_modules)) { npm install }
if (-not (Test-Path .next\BUILD_ID)) { npm run build }
npm run start
