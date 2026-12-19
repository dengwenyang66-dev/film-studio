$studioRoot = $PSScriptRoot
$nodeCommand = Get-Command node -ErrorAction Stop
$studioListening = Get-NetTCPConnection -LocalPort 4187 -State Listen -ErrorAction SilentlyContinue
if (-not $studioListening) {
    Start-Process -FilePath $nodeCommand.Source -ArgumentList ('"' + (Join-Path $studioRoot 'server.mjs') + '"') -WorkingDirectory $studioRoot -WindowStyle Hidden
} else {
    $studioStatus = Invoke-RestMethod 'http://127.0.0.1:4187/api/status' -TimeoutSec 5 -ErrorAction Stop
    if ($studioStatus.build -ne 'codex-cli-images-20261130-2') {
        Write-Host ('4187 仍运行旧版后台，PID：' + $studioListening.OwningProcess) -ForegroundColor Yellow
        Write-Host '请关闭该工作台后台进程，再重新运行本启动脚本。刷新网页不会更新后台。' -ForegroundColor Yellow
        exit 1
    }
}
Write-Host '映画制作台：http://127.0.0.1:4187'
