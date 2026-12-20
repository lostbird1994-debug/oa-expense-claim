# ensure-ego-browser.ps1 —— Windows：检测 ego-browser 是否可用；不可用就装官方 ego lite。
# 用法（在普通 PowerShell / cmd / Git Bash 里）：
#   powershell -NoProfile -ExecutionPolicy Bypass -File "<技能目录>\scripts\ensure-ego-browser.ps1"
# 退出码 0 = 已可用，或安装包已启动引导（用户还需在 ego lite 窗口里完成首次引导）。
# 注意：只从官方地址下载，并校验签名组织为 CITRO LABS PTE. LIMITED。
$ErrorActionPreference = 'Stop'

function Info($m) { [Console]::Error.WriteLine($m) }

$cmd = Get-Command ego-browser.exe -ErrorAction SilentlyContinue
if (-not $cmd) { $cmd = Get-Command ego-browser -ErrorAction SilentlyContinue }
if ($cmd) {
  try { & $cmd.Source skill *> $null; Info "ego-browser 已就绪：$($cmd.Source)"; exit 0 } catch { Info "ego-browser 存在但可能版本过旧，请用户同意后运行 ego-browser upgrade" }
}

$url = 'https://cdn.ego.app/setup/windows/x64/egoliteSetup.exe'
$tmp = Join-Path $env:TEMP ("ego-lite-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
$exe = Join-Path $tmp 'egoliteSetup.exe'
Info "尚未安装 ego lite，正在从官方地址下载…"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
try {
  Invoke-WebRequest -Uri $url -OutFile $exe -UseBasicParsing -TimeoutSec 600
} catch {
  Info "error: 下载失败：$($_.Exception.Message)。请手动打开 https://lite.ego.app/ 安装。"
  exit 1
}

# 校验安装包签名组织
try {
  $sig = Get-AuthenticodeSignature -LiteralPath $exe
  if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'CITRO LABS') {
    Info "error: 安装包签名校验未通过（状态 $($sig.Status)），已中止。"
    exit 1
  }
} catch { Info "error: 无法校验安装包签名：$($_.Exception.Message)"; exit 1 }

Info "开始安装。若弹出用户账户控制（UAC）的「ego Installer」授权窗口（可能闪在任务栏或窗口后面），请点「是」。"
$proc = Start-Process -FilePath $exe -PassThru
$deadline = (Get-Date).AddMinutes(10)
while (-not $proc.HasExited -and (Get-Date) -lt $deadline) {
  Info "…等待安装（这是 UAC 授权也可能挂着，请点「是」）"
  Start-Sleep -Seconds 30
}
if (-not $proc.HasExited) { Info "error: 安装等待超时。请确认是否点了 UAC 的「是」，或手动打开 https://lite.ego.app/ 安装。"; exit 1 }
if ($proc.ExitCode -ne 0) { Info "error: 安装程序退出码 $($proc.ExitCode)（去 egoliteSetup 窗口看原因）。"; exit 1 }

Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
Info "安装完成。请在弹出的 ego lite 窗口里完成首次引导（Onboarding），它会注册 ego-browser 命令。"
Info "完成后重开终端，验证：ego-browser skill"
exit 0
