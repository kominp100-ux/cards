@echo off
rem 카드뉴스 실험실 - 로컬 AI 켜기
rem 하는 일: 이 PC의 ComfyUI를 찾아서, 아래 사이트 하나만 접속할 수 있게 켭니다.
rem 이 PC 안에서만(127.0.0.1) 열리고, 창을 닫으면 꺼집니다. 설치된 ComfyUI 설정은 바꾸지 않습니다.
set "SITE=http://localhost:8787"
chcp 65001 >nul
title 카드뉴스 로컬 AI
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=Get-Content -Raw -Encoding UTF8 -LiteralPath '%~f0'; $m=[char]35+'START'; & ([scriptblock]::Create($s.Substring($s.IndexOf($m))))"
echo.
pause
exit /b
#START
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$port = 8189; $site = $env:SITE
$work = Join-Path $env:LOCALAPPDATA 'cardnews-local-ai'
foreach ($d in 'user','output') { New-Item -ItemType Directory -Force (Join-Path $work $d) | Out-Null }

if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
  Write-Host '이미 켜져 있습니다. 사이트에서 [연결하기]를 눌러 주세요.' -ForegroundColor Green; return
}

# 1. ComfyUI 찾기: Comfy Desktop 설치 기록 -> 지난번에 고른 폴더 -> 직접 입력
function Find-Comfy($root) {
  foreach ($main in "$root\main.py", "$root\ComfyUI\main.py") {
    if (-not (Test-Path -LiteralPath $main)) { continue }
    $dir = Split-Path $main; $up = Split-Path $dir
    foreach ($py in "$dir\.venv\Scripts\python.exe", "$dir\venv\Scripts\python.exe", "$up\python_embeded\python.exe", "$up\standalone-env\python.exe") {
      if (Test-Path -LiteralPath $py) { return @{ dir = $dir; py = $py } }
    }
  }
}
$roots = @(); $memo = Join-Path $work 'comfyui-path.txt'
if (Test-Path $memo) { $roots += (Get-Content -Encoding UTF8 $memo) }
$rec = Join-Path $env:APPDATA 'Comfy Desktop\installations.json'
if (Test-Path $rec) { try { (Get-Content -Raw -Encoding UTF8 $rec | ConvertFrom-Json) | ForEach-Object { if ($_.installPath) { $roots += $_.installPath } } } catch {} }
$c = $null; foreach ($r in $roots) { $c = Find-Comfy $r; if ($c) { break } }
while (-not $c) {
  Write-Host 'ComfyUI를 찾지 못했습니다. 설치하지 않았다면 https://www.comfy.org/download 에서 먼저 설치해 주세요.' -ForegroundColor Yellow
  $r = (Read-Host 'ComfyUI 폴더를 이 창에 끌어다 놓고 Enter (그만두려면 그냥 Enter)').Trim().Trim('"')
  if (-not $r) { return }
  $c = Find-Comfy $r; if ($c) { Set-Content -Encoding UTF8 $memo $r }
}
Write-Host "ComfyUI: $($c.dir)"

# 2. 모델 폴더와 필요한 모델 확인
$models = @("$($c.dir)\models"); $yaml = @()
$extra = Join-Path $env:APPDATA 'Comfy Desktop\instance-model-paths'
if (Test-Path $extra) { Get-ChildItem $extra -Filter *.yaml | ForEach-Object { $yaml += $_.FullName; Select-String -LiteralPath $_.FullName -Encoding UTF8 -Pattern "^\s*base_path:\s*'?([^']+)'?\s*$" | ForEach-Object { $models = @($_.Matches[0].Groups[1].Value.Trim()) + $models } } }
if (Test-Path "$($c.dir)\extra_model_paths.yaml") { Select-String -LiteralPath "$($c.dir)\extra_model_paths.yaml" -Encoding UTF8 -Pattern "^\s*base_path:\s*'?([^'#]+)'?\s*$" | ForEach-Object { $models += $_.Matches[0].Groups[1].Value.Trim() } }
$hf = 'https://huggingface.co/Comfy-Org/z_image_turbo/resolve/main/split_files'
$need = @(
  @{ sub = 'text_encoders'; get = 'qwen_3_4b.safetensors'; any = 'qwen_3_4b.safetensors', 'qwen_3_4b_fp8_mixed.safetensors'; gb = 8.0 },
  @{ sub = 'diffusion_models'; get = 'z_image_turbo_bf16.safetensors'; any = 'z_image_turbo_bf16.safetensors', 'z_image_turbo_int8_convrot.safetensors'; gb = 12.3 },
  @{ sub = 'vae'; get = 'ae.safetensors'; any = , 'ae.safetensors'; gb = 0.3 })
$miss = @($need | Where-Object { $n = $_; -not ($models | Where-Object { $b = $_; $n.any | Where-Object { Test-Path -LiteralPath "$b\$($n.sub)\$_" } }) })
if ($miss.Count) {
  $gb = ($miss | ForEach-Object { $_.gb } | Measure-Object -Sum).Sum
  Write-Host "`n필요한 모델이 없습니다:" -ForegroundColor Yellow
  $miss | ForEach-Object { Write-Host "  $($_.get) ($($_.gb)GB)" }
  Write-Host "받을 곳: $($models[0])"
  if ((Read-Host "모두 $($gb)GB를 받을까요? (y/n)") -ne 'y') { return }
  foreach ($m in $miss) {
    $to = "$($models[0])\$($m.sub)"; New-Item -ItemType Directory -Force $to | Out-Null
    & curl.exe -L --fail --retry 5 -C - -o "$to\$($m.get).part" "$hf/$($m.sub)/$($m.get)"
    if ($LASTEXITCODE -ne 0) { Write-Host '다운로드가 끊겼습니다. 다시 실행하면 이어서 받습니다.' -ForegroundColor Red; return }
    Move-Item -LiteralPath "$to\$($m.get).part" "$to\$($m.get)"
  }
}

# 3. 켜기: 우리 사이트만 허용, 이 PC 안에서만 접속 가능
$a = @('-s', 'main.py', '--listen', '127.0.0.1', '--port', $port, '--enable-cors-header', $site, '--user-directory', "$work\user", '--output-directory', "$work\output", '--temp-directory', $work, '--disable-all-custom-nodes', '--offline')
if ($yaml.Count) { $a += '--extra-model-paths-config'; $a += $yaml }
$a = $a | ForEach-Object { if ("$_" -match '\s') { '"' + $_ + '"' } else { "$_" } }
Write-Host "`n로컬 AI를 켜는 중입니다. 1분쯤 걸릴 수 있습니다..."
$p = Start-Process -FilePath $c.py -ArgumentList $a -WorkingDirectory $c.dir -NoNewWindow -PassThru -RedirectStandardOutput "$work\log.txt" -RedirectStandardError "$work\log-error.txt"
$null = $p.Handle
try {
  $ok = $false
  for ($i = 0; $i -lt 180 -and -not $p.HasExited; $i++) {
    try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 "http://127.0.0.1:$port/system_stats" | Out-Null; $ok = $true; break } catch { Start-Sleep 1 }
  }
  if (-not $ok) { Write-Host "켜지 못했습니다. 자세한 내용: $work\log-error.txt" -ForegroundColor Red; Get-Content "$work\log-error.txt" -Tail 5 -ErrorAction SilentlyContinue; return }
  Write-Host "`n준비됐습니다. 사이트에서 [연결하기]를 눌러 주세요." -ForegroundColor Green
  Write-Host "허용한 사이트: $site`n이 창을 닫으면 로컬 AI가 꺼집니다."
  $p.WaitForExit(); Write-Host '로컬 AI가 꺼졌습니다.'
} finally { if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force } }
