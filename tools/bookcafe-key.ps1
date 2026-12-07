[CmdletBinding()]
param([ValidateSet('Register','Serve','Verify')][string]$Mode = 'Register', [string[]]$ViteArgs)
$ErrorActionPreference = 'Stop'
$vault = 'HKCU:\Software\BookCafe\bookcafe-dev'
Set-Location (Join-Path $PSScriptRoot '..')
if ($Mode -eq 'Register') {
    Add-Type -AssemblyName PresentationFramework
    [xml]$markup = '<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" Title="북카페 · bookcafe-dev API 키 등록" Width="440" SizeToContent="Height" WindowStartupLocation="CenterScreen" Topmost="True" ResizeMode="NoResize"><StackPanel Margin="20"><TextBlock TextWrapping="Wrap" Text="bookcafe-dev 프로젝트의 OpenAI API 키를 입력하세요. 현재 Windows 계정의 암호화 저장소에 보관합니다. 등록 중 API 호출 비용은 0원입니다."/><PasswordBox Name="Secret" Margin="0,15" MaxLength="1024"/><TextBlock Name="Notice" Foreground="DarkRed"/><Button Name="Save" IsDefault="True" Content="키 등록" Padding="8"/></StackPanel></Window>'
    $window = [Windows.Markup.XamlReader]::Load([Xml.XmlNodeReader]::new($markup))
    $box = $window.FindName('Secret')
    $window.Add_ContentRendered({[void]$box.Focus()})
    $window.FindName('Save').Add_Click({
        $secure = $box.SecurePassword
        try {
            if ($secure.Length -lt 20) {$window.FindName('Notice').Text='프로젝트 키 전체를 입력해 주세요.';return}
            $encrypted = ConvertFrom-SecureString $secure
            New-Item -Path $vault -Force | Out-Null
            New-ItemProperty -Path $vault -Name EncryptedKey -Value $encrypted -PropertyType String -Force | Out-Null
            $box.Clear()
            $window.DialogResult = $true
        } catch {$window.FindName('Notice').Text='Windows 암호화 저장에 실패했습니다.'}
        finally {$secure.Dispose()}
    })
    if ($window.ShowDialog() -ne $true) {exit 2}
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
if ($Mode -eq 'Verify') {
    $env:BOOKCAFE_PAID_APPROVED='no'
    $env:BOOKCAFE_REPLAY_ONLY='no'
    & node tools/verify-private-server.mjs
 } else {
    if ($env:BOOKCAFE_VITE_ARGS) {$ViteArgs = @(ConvertFrom-Json $env:BOOKCAFE_VITE_ARGS)}
    & node node_modules/vite/bin/vite.js @ViteArgs
}
exit $LASTEXITCODE
