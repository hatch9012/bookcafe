param([switch]$ApprovedManual)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$ts=Join-Path $env:ProgramFiles 'Tailscale/tailscale.exe'
if (!(Test-Path $ts)) {throw 'Windows Tailscale 설치를 완료해 주세요.'}
$status=& $ts status --json | ConvertFrom-Json
if ($status.BackendState -ne 'Running') {
    Write-Host '집 PC에서 검수자 본인 계정으로 Tailscale에 로그인해 주세요.'
    & $ts up
    if($LASTEXITCODE){throw 'Tailscale 연결이 필요합니다.'}
    $status=& $ts status --json | ConvertFrom-Json
}
$id=[string]$status.Self.UserID
$env:BOOKCAFE_OWNER_LOGIN=$status.User.PSObject.Properties[$id].Value.LoginName
$dns=([string]$status.Self.DNSName).TrimEnd('.')
if (!$env:BOOKCAFE_OWNER_LOGIN -or $status.Self.Tags -or $dns -notmatch '^[a-z0-9.-]+\.ts\.net$'){throw '개인 계정 및 MagicDNS 이름을 확인해 주세요.'}
$config=& $ts serve status --json
if($LASTEXITCODE -or ($config -join '' -match '(:8443|"8443"|true\s*[,}])')){throw '기존 Serve 설정을 점검해 주세요. 기존 경로를 덮어쓸 수 없습니다.'}
$env:BOOKCAFE_OWNER_ORIGIN="https://${dns}:8443"
$env:BOOKCAFE_TAILSCALE=$ts
$env:BOOKCAFE_PAID_APPROVED='no'
$env:BOOKCAFE_OWNER_STAGE=''
if($ApprovedManual){
    $env:BOOKCAFE_PAID_APPROVED='yes'
    $env:BOOKCAFE_OWNER_STAGE='owner-luna-first'
}
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/bookcafe-key.ps1 -Mode Owner
exit $LASTEXITCODE
