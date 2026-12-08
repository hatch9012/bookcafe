param([switch]$ApprovedManual)
$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1') -ErrorAction Stop
Set-Location (Split-Path $PSScriptRoot)
$privateFolder=Join-Path $env:LOCALAPPDATA 'BookcafeReview'
$env:BOOKCAFE_CLOUDFLARED=Join-Path $privateFolder 'cloudflared.exe'
if (!(Test-Path -LiteralPath $env:BOOKCAFE_CLOUDFLARED)){throw 'Cloudflare 공식 cloudflared.exe 설치가 필요합니다.'}
$bytes=New-Object byte[] 18
$rng=[Security.Cryptography.RandomNumberGenerator]::Create()
try{$rng.GetBytes($bytes)}finally{$rng.Dispose()}
$env:BOOKCAFE_REVIEW_PASSWORD=[Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_')
$secure=ConvertTo-SecureString $env:BOOKCAFE_REVIEW_PASSWORD -AsPlainText -Force
try{ConvertFrom-SecureString $secure | Set-Content -LiteralPath (Join-Path $privateFolder 'review.dpapi')}finally{$secure.Dispose()}
$env:BOOKCAFE_PAID_APPROVED='no'
$env:BOOKCAFE_OWNER_STAGE=''
if($ApprovedManual){
    $env:BOOKCAFE_PAID_APPROVED='yes'
    $env:BOOKCAFE_OWNER_STAGE='owner-luna-first'
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/bookcafe-key.ps1 -Mode Owner
}else{
    Remove-Item Env:OPENAI_API_KEY -ErrorAction SilentlyContinue
    & node server/owner-main.mjs
}
exit $LASTEXITCODE
