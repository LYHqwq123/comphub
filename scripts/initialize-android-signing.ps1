[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$KeyStorePath = (Join-Path $env:USERPROFILE '.comphub-signing\release.keystore'),
    [ValidatePattern('^[A-Za-z0-9_.-]+$')]
    [string]$KeyAlias = 'comphub',
    [ValidatePattern('^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$')]
    [string]$Repository = 'LYHqwq123/comphub'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$resolvedKeyStore = [System.IO.Path]::GetFullPath($KeyStorePath)
if (Test-Path -LiteralPath $resolvedKeyStore) {
    if (-not (Test-Path -LiteralPath $resolvedKeyStore -PathType Leaf)) {
        throw "Keystore path is not a file: $resolvedKeyStore"
    }
    Write-Host "Reusing the existing keystore without replacing it: $resolvedKeyStore"
} else {
    $keytool = (Get-Command keytool -ErrorAction Stop).Source
    if (-not $PSCmdlet.ShouldProcess($resolvedKeyStore, 'Create a permanent Android release signing key')) {
        return
    }
    $keyStoreDirectory = Split-Path -Parent $resolvedKeyStore
    if (-not (Test-Path -LiteralPath $keyStoreDirectory)) {
        New-Item -ItemType Directory -Path $keyStoreDirectory -Force | Out-Null
    }
    # Keytool prompts for the password itself; no password is placed in argv, logs, or files.
    & $keytool -genkeypair -v -storetype PKCS12 -keystore $resolvedKeyStore `
        -alias $KeyAlias -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=CompHub'
    if ($LASTEXITCODE -ne 0) {
        throw 'Keytool could not create the signing key. Preserve any existing keystore and check the error above.'
    }
}

$quotedKeyStore = $resolvedKeyStore.Replace("'", "''")
Write-Host ''
Write-Host 'Back up this file and its password. Use the same signing key for every release.'
Write-Host 'Run these commands to configure GitHub repository secrets (requires gh auth login):'
Write-Host ("[Convert]::ToBase64String([IO.File]::ReadAllBytes('{0}')) | gh secret set ANDROID_KEYSTORE_BASE64 --repo '{1}'" -f $quotedKeyStore, $Repository)
Write-Host ("gh secret set ANDROID_KEYSTORE_PASSWORD --repo '{0}'" -f $Repository)
Write-Host ("gh secret set ANDROID_KEY_ALIAS --repo '{0}' --body '{1}'" -f $Repository, $KeyAlias)
Write-Host ("gh secret set ANDROID_KEY_PASSWORD --repo '{0}'" -f $Repository)
Write-Host 'For a PKCS12 keystore, enter the same password for ANDROID_KEYSTORE_PASSWORD and ANDROID_KEY_PASSWORD.'
