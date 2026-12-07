[CmdletBinding()]
param([ValidateSet('Register','Serve','Verify','Owner')][string]$Mode = 'Register', [string[]]$ViteArgs)
$ErrorActionPreference = 'Stop'
$vault = 'HKCU:\Software\BookCafe\bookcafe-dev'
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1') -ErrorAction Stop
Set-Location (Join-Path $PSScriptRoot '..')
if ($Mode -eq 'Register') {
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing
    [Windows.Forms.Application]::EnableVisualStyles()
    $window = New-Object Windows.Forms.Form
    $window.Text = '북카페 키 등록 · bookcafe-dev'
    $window.Font = New-Object Drawing.Font('Malgun Gothic',11)
    $window.AutoScaleMode = 'Font'
    $window.StartPosition = 'CenterScreen'
    $window.FormBorderStyle = 'FixedDialog'
    $window.MaximizeBox = $false
    $window.MinimizeBox = $false
    $window.TopMost = $true
    $window.ClientSize = New-Object Drawing.Size(420,204)
    $label = New-Object Windows.Forms.Label
    $label.Text = 'OpenAI 프로젝트 키를 아래 칸에 붙여넣으세요.'
    $label.SetBounds(16,16,388,32)
    $box = New-Object Windows.Forms.TextBox
    $box.AccessibleName = '프로젝트 API 키'
    $box.UseSystemPasswordChar = $true
    $box.MaxLength = 1024
    $box.SetBounds(16,54,388,34)
    $notice = New-Object Windows.Forms.Label
    $notice.SetBounds(16,96,388,45)
    $notice.Text = '이 PC의 Windows 계정에 암호화하여 저장합니다.'
    $save = New-Object Windows.Forms.Button
    $save.Text = '키 등록'
    $save.SetBounds(260,146,144,42)
    $window.Controls.AddRange(@($label,$box,$notice,$save))
    $window.AcceptButton = $save
    $window.ActiveControl = $box
    $save.Add_Click({
        if ($box.TextLength -lt 20) {$notice.Text='프로젝트 키 전체를 입력해 주세요.';return}
        $secure = New-Object Security.SecureString
        try {
            foreach ($c in $box.Text.ToCharArray()) {$secure.AppendChar($c)}
            $secure.MakeReadOnly()
            $encrypted = ConvertFrom-SecureString $secure
            New-Item -Path $vault -Force | Out-Null
            New-ItemProperty -Path $vault -Name EncryptedKey -Value $encrypted -PropertyType String -Force | Out-Null
            $box.Clear()
            $window.DialogResult = [Windows.Forms.DialogResult]::OK
        } catch {$notice.Text='Windows 암호화 저장에 실패했습니다.'}
        finally {$secure.Dispose()}
    })
    try {$accepted = $window.ShowDialog() -eq [Windows.Forms.DialogResult]::OK}
    finally {$box.Clear();$window.Dispose()}
    if (!$accepted) {exit 2}
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $PSCommandPath -Mode Verify
    if ($LASTEXITCODE -ne 0) {exit 1}
    exit 0
}
if ($env:CI -or $env:NODE_ENV -eq 'test' -or $env:NODE_TEST_CONTEXT) {
    Remove-Item Env:OPENAI_API_KEY -ErrorAction SilentlyContinue
    $env:BOOKCAFE_PAID_APPROVED='no'
} else {
    $entry = Get-ItemProperty -LiteralPath $vault -Name EncryptedKey -ErrorAction SilentlyContinue
    if (!$entry -and $Mode -eq 'Verify') {throw '현재 Windows 계정에 등록된 북카페 키가 없습니다.'}
    if ($entry) {
        $secure = ConvertTo-SecureString $entry.EncryptedKey
        $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
        try {$env:OPENAI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)}
        finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $secure.Dispose()}
    }
}
if ($Mode -eq 'Owner') {
    & node server/owner-main.mjs
    exit $LASTEXITCODE
}
if ($Mode -eq 'Verify') {
    $env:BOOKCAFE_PAID_APPROVED='no'
    $env:BOOKCAFE_REPLAY_ONLY='no'
    & node tools/verify-private-server.mjs
 } else {
    if ($env:BOOKCAFE_VITE_ARGS) {$ViteArgs = @(ConvertFrom-Json $env:BOOKCAFE_VITE_ARGS)}
    & node node_modules/vite/bin/vite.js @ViteArgs
}
exit $LASTEXITCODE
