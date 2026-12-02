$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = '1.0.4370.26'
$sdk = Join-Path ([IO.Path]::GetTempPath()) "ashen-webview2-$version"
$native = Join-Path $sdk 'runtimes/win-x64/native/WebView2Loader.dll'
$assemblies = Join-Path $sdk 'lib/net462'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$release = Join-Path $root 'release'
$game = Join-Path $release 'AshenFront'
$archive = Join-Path $release 'AshenFront-Windows-x64.zip'

if (-not (Test-Path -LiteralPath $native)) {
    New-Item -ItemType Directory -Path $sdk -Force | Out-Null
    $package = Join-Path $sdk 'sdk.zip'
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $package
    Expand-Archive -LiteralPath $package -DestinationPath $sdk -Force
}

Push-Location $root
try {
    node node_modules/vite/bin/vite.js build
    if ($LASTEXITCODE) { throw "Vite build failed ($LASTEXITCODE)." }
} finally {
    Pop-Location
}

New-Item -ItemType Directory -Path "$game/game" -Force | Out-Null
Get-ChildItem -LiteralPath "$root/dist" | Copy-Item -Destination "$game/game" -Recurse -Force
Copy-Item -LiteralPath $native -Destination $game -Force
foreach ($name in 'Core', 'WinForms') {
    Copy-Item -LiteralPath "$assemblies/Microsoft.Web.WebView2.$name.dll" -Destination $game -Force
}
$sdkLicense = Join-Path $sdk 'LICENSE.txt'
if (Test-Path -LiteralPath $sdkLicense) { Copy-Item -LiteralPath $sdkLicense -Destination "$game/WebView2-LICENSE.txt" -Force }
Push-Location $PSScriptRoot
try {
    $output = '..\release\AshenFront'
    & $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32icon:icon.ico "/out:$output\AshenFront.exe" "/reference:$output\Microsoft.Web.WebView2.Core.dll" "/reference:$output\Microsoft.Web.WebView2.WinForms.dll" GameWindow.cs
    if ($LASTEXITCODE) { throw "Windows build failed ($LASTEXITCODE)." }
} finally {
    Pop-Location
}
Compress-Archive -LiteralPath $game -DestinationPath $archive -Force
Write-Output $archive
