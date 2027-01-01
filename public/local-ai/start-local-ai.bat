@echo off
rem 카드뉴스 생성기 - 로컬 AI 켜기
rem 하는 일: 이 PC의 ComfyUI를 찾아서, 아래 사이트 하나만 접속할 수 있게 켭니다.
rem 이 PC 안에서만(127.0.0.1) 열리고, 창을 닫으면 꺼집니다. 설치된 ComfyUI 설정은 바꾸지 않습니다.
rem 사이트에서 "폰에서도 쓰기"를 켜면, 그때부터 이 창이 폰의 주문을 받아 옵니다. 사이트 창은 닫아도 됩니다.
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
$phone = @'
# 폰과 이 PC의 로컬 AI를 잇는다. 사이트 창을 닫아도 이 검은 창만 켜져 있으면 폰에서 만들 수 있다.
# 사이트에서 "폰에서도 쓰기"를 누르면 연결 정보가 ComfyUI의 사용자 파일로 들어온다. 그전에는 아무 데도 연결하지 않는다.
# 연결하는 곳은 위에 적힌 사이트 하나뿐이고, 폰이 시킬 수 있는 것은 문구와 그림 만들기뿐이다.
import asyncio, base64, ctypes, io, json, random, re, sys, time
import aiohttp
from PIL import Image

COMFY, SITE = sys.argv[1], sys.argv[2]
ROOM, NOW = '/api/userdata/cardnews-phone.json', '/api/userdata/cardnews-phone-now.json'
OVER = (4000, 4403, 4404)  # 다시 걸어도 소용없는 끊김
now = {'on': False, 'phones': 0, 'work': '', 'why': '', 'made': 0, 'over': ''}
http = ws = None
jobs, tasks = {}, set()


def say(text): print(time.strftime('[%H:%M] ') + text, flush=True)
def awake(on): ctypes.windll.kernel32.SetThreadExecutionState(0x80000000 | (1 if on else 0))  # 폰을 이어 둔 동안 PC가 절전으로 들어가지 않게 한다
def later(job): t = asyncio.ensure_future(job); tasks.add(t); t.add_done_callback(tasks.discard)


async def call(path, body=None, method=None):
    async with http.request(method or ('GET' if body is None else 'POST'), COMFY + path, json=body, timeout=aiohttp.ClientTimeout(total=60)) as r:
        return r.status, await r.read()

async def get(path):
    code, raw = await call(path)
    if code != 200: raise RuntimeError(f'로컬 AI 응답 오류 {code}')
    return json.loads(raw)

async def room():
    code, raw = await call(ROOM)
    try: r = json.loads(raw) if code == 200 else None
    except ValueError: r = None
    ok = isinstance(r, dict) and all(re.fullmatch('[0-9a-f]{32}', str(r.get(k))) for k in ('token', 'key')) and isinstance(r.get('graphs'), dict)
    return r if ok else None

async def note(**change):
    now.update(change)
    try: await call(NOW, {**now, 'at': int(time.time() * 1000)})
    except (aiohttp.ClientError, asyncio.TimeoutError): pass  # 로컬 AI가 바쁘면 다음에 다시 적는다

async def send(m):
    if ws and not ws.closed:
        try: await ws.send_str(json.dumps(m, ensure_ascii=False))
        except (aiohttp.ClientError, ConnectionError): pass


# 사이트가 준 작업표의 빈칸에 폰이 보낸 글을 넣는다
def fill(x, words):
    if isinstance(x, dict): return {k: fill(v, words) for k, v in x.items()}
    if isinstance(x, list): return [fill(v, words) for v in x]
    return words.get(x, x) if isinstance(x, str) else x

async def make(graph, words, tick):
    code, raw = await call('/api/prompt', {'prompt': fill(graph['nodes'], words)})
    if code != 200: raise RuntimeError('로컬 AI가 주문을 거절했습니다: ' + raw.decode('utf-8', 'replace')[:200])
    job, start, gone, n = json.loads(raw)['prompt_id'], time.time(), 0, 0
    while True:
        await asyncio.sleep(.5); n += 1; sec = round(time.time() - start); await tick(sec)
        h = (await get('/api/history/' + job)).get(job)
        if h and h['status'].get('status_str') == 'error':
            raise RuntimeError(next((m[1].get('exception_message') for m in h['status'].get('messages', []) if m[0] == 'execution_error'), '') or '로컬 AI 실행 오류')
        if h: break
        if n % 4 == 0:  # 결과도 없고 대기열에도 없으면 도중에 다시 켜져서 사라진 작업이다
            q = await get('/api/queue'); gone = 0 if any(x[1] == job for x in q['queue_running'] + q['queue_pending']) else gone + 1
            if gone > 1: raise RuntimeError('로컬 AI가 도중에 다시 켜져 하던 작업이 사라졌습니다. 다시 눌러 주세요.')
        if sec > 600: raise RuntimeError('10분이 지나도 끝나지 않았습니다')
    got = h['outputs'][graph['out'][0]][graph['out'][1]][0]
    if isinstance(got, str): return got
    async with http.get(COMFY + '/api/view', params={k: got[k] for k in ('filename', 'subfolder', 'type')}) as r: png = await r.read()
    out = io.BytesIO(); Image.open(io.BytesIO(png)).convert('RGB').save(out, 'JPEG', quality=92)
    return 'data:image/jpeg;base64,' + base64.b64encode(out.getvalue()).decode()

# 같은 주문이 다시 오면(폰 화면이 꺼졌다 켜진 경우) 새로 만들지 않고 이어서 알려 주거나 만든 것을 다시 보낸다
async def work(m, graphs):
    me = jobs.get(m['id'])
    if me:
        me['to'] = m['from']
        if me['end']: await send({**me['end'], 'to': m['from']})
        return
    if sum(not j['end'] for j in jobs.values()) >= 3: return await send({'t': 'fail', 'to': m['from'], 'id': m['id'], 'why': 'PC가 다른 폰의 그림을 만들고 있습니다. 잠시 뒤 다시 눌러 주세요.'})
    me = jobs[m['id']] = {'to': m['from'], 'end': None, 'at': 0}; why = ''
    for k in [k for k, j in jobs.items() if j['end']][:max(0, len(jobs) - 6)]: del jobs[k]
    async def tick(sec):
        if time.time() - me['at'] > 1.9: me['at'] = time.time(); await send({'t': 'tick', 'to': me['to'], 'id': m['id'], 's': sec})
    say('폰에서 시킨 문구를 쓰는 중' if m['kind'] == 'text' else '폰에서 시킨 그림을 그리는 중'); await note(work=m['kind'], why='')
    try: me['end'] = {'t': 'done', 'id': m['id'], 'v': await make(graphs[m['kind']], {'%PROMPT%': m['prompt'], '%SYSTEM%': m.get('system', ''), '%SEED%': random.randrange(10 ** 12)}, tick)}
    except asyncio.TimeoutError: why = 'PC의 로컬 AI가 1분 동안 응답하지 않습니다.'
    except aiohttp.ClientError: why = 'PC의 로컬 AI가 꺼졌습니다. PC에서 "로컬 AI 켜기" 파일을 다시 실행해 주세요.'
    except Exception as e: why = str(e) or '로컬 AI 실행 오류'
    if why: me['end'] = {'t': 'fail', 'id': m['id'], 'why': why}
    await send({**me['end'], 'to': me['to']}); say('안 됨: ' + why if why else '만들어서 폰으로 보냈습니다')
    await note(work=next((m['kind'] for j in jobs.values() if not j['end']), ''), why=why, made=now['made'] + (not why))


# 사이트에서 연결을 끊었거나 QR이 바뀌었는지 본다
async def watch(mine):
    n = 0
    while True:
        await asyncio.sleep(2); n += 1
        if n % 20 == 0: await send_ping()
        if n % 4 == 0: await note()
        try: r = await room()
        except (aiohttp.ClientError, asyncio.TimeoutError): continue
        if not r or r.get('off') or r['token'] != mine['token']:
            await send({'t': 'bye'}); await ws.close(); return
        mine['graphs'] = r['graphs']

async def send_ping():
    if ws and not ws.closed: await ws.send_str('ping')

# 끊긴 까닭(번호)을 돌려준다
async def join(r):
    global ws
    ws = await http.ws_connect(SITE.replace('http', 'ws', 1) + '/relay', protocols=('cards', 'pc', r['token'], r['key']), origin=SITE, timeout=aiohttp.ClientWSTimeout(ws_close=5))
    eye = asyncio.ensure_future(watch(r)); awake(True)
    if not now['on']: say('폰 연결을 켰습니다. 사이트 창은 닫아도 됩니다.')
    await note(on=True, over=''); heard = time.time()
    try:
        while True:
            try: m = await ws.receive(timeout=30)
            except asyncio.TimeoutError:
                if time.time() - heard > 100: await ws.close(); return 1006  # 말이 끊긴 연결은 새로 잇는다
                continue
            heard = time.time()
            if m.type != aiohttp.WSMsgType.TEXT: return ws.close_code or 1006
            if m.data == 'pong': continue
            j = json.loads(m.data)
            if j.get('t') == 'phones' and j['n'] != now['phones']: say(f"연결된 폰 {j['n']}대"); await note(phones=j['n'])
            if j.get('t') == 'job' and j.get('kind') in r['graphs']: later(work(j, r['graphs']))
    finally: eye.cancel()

async def main():
    global http
    async with aiohttp.ClientSession() as http:
        tries = idle = 0
        while True:
            try: r = await room()
            except (aiohttp.ClientError, asyncio.TimeoutError): await asyncio.sleep(3); continue
            if not r or r.get('off'):
                if now['on'] or r: say('폰 연결을 껐습니다.'); awake(False); idle = 0
                if r: await call(ROOM, method='DELETE')
                if idle % 4 == 0: await note(on=False, phones=0)  # 사이트는 이 기록으로 검은 창이 켜져 있는지 안다
                idle += 1; await asyncio.sleep(2); continue
            idle = 0
            try: code = await join(r); tries = 0
            except (aiohttp.ClientError, asyncio.TimeoutError, OSError): code = 0
            if code in OVER:
                old = await room()
                if old and old.get('off'): continue
                if old and old['token'] == r['token']: await call(ROOM, method='DELETE')
                say('폰 연결이 끊겼습니다. 다시 쓰려면 사이트에서 "폰에서도 쓰기"를 눌러 주세요.'); awake(False); await note(on=False, phones=0, over=r['token']); continue
            if now['on'] and code != 1000: say('사이트와 이어지지 않아 다시 연결하는 중입니다.')
            await note(on=False, phones=0); await asyncio.sleep(30 if code == 4001 else min(30, 2 ** tries)); tries += 1

try: asyncio.run(main())
except KeyboardInterrupt: pass
'@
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
  Write-Host "허용한 사이트: $site`n폰을 이어 두었으면 사이트 창은 닫아도 됩니다. 이 창을 닫으면 로컬 AI와 폰 연결이 함께 꺼집니다.`n"
  # 4. 폰과 잇기: 사이트에서 "폰에서도 쓰기"를 누르기 전에는 기다리기만 한다
  [IO.File]::WriteAllText("$work\phone.py", $phone, (New-Object Text.UTF8Encoding $false))
  while (-not $p.HasExited) {
    if (-not $bridge -or $bridge.HasExited) { $bridge = Start-Process -FilePath $c.py -ArgumentList '-I', '-X', 'utf8', "`"$work\phone.py`"", "http://127.0.0.1:$port", $site -NoNewWindow -PassThru; $null = $bridge.Handle }
    $null = $p.WaitForExit(5000)
  }
  Write-Host '로컬 AI가 꺼졌습니다.'
} finally { foreach ($x in $bridge, $p) { if ($x -and -not $x.HasExited) { Stop-Process -Id $x.Id -Force } } }
