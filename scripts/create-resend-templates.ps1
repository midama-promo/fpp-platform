$ErrorActionPreference = 'Stop'

Write-Host ""
Write-Host "FPP Resend template setup" -ForegroundColor Cyan
Write-Host "This creates or updates and publishes the 9 FPP templates in your Resend account."
Write-Host "Your API key is entered securely and is not saved in the project."
Write-Host ""

$secureKey = Read-Host "Paste your Resend API key" -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
    $env:RESEND_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
}

$env:EMAIL_FROM = Read-Host "Enter your verified sender exactly as configured in Resend (example: FPP <mail@yourdomain.com>)"
if ([string]::IsNullOrWhiteSpace($env:RESEND_API_KEY) -or [string]::IsNullOrWhiteSpace($env:EMAIL_FROM)) {
    Remove-Item Env:RESEND_API_KEY -ErrorAction SilentlyContinue
    Remove-Item Env:EMAIL_FROM -ErrorAction SilentlyContinue
    throw "Both the Resend API key and verified sender are required."
}

try {
    Push-Location (Join-Path $PSScriptRoot '..')
    node (Join-Path $PSScriptRoot 'create-resend-templates.mjs')
    if ($LASTEXITCODE -ne 0) {
        throw "Resend template setup failed. Review the error above; no application deployment was performed."
    }
}
finally {
    Pop-Location
    Remove-Item Env:RESEND_API_KEY -ErrorAction SilentlyContinue
    Remove-Item Env:EMAIL_FROM -ErrorAction SilentlyContinue
}
