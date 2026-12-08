[CmdletBinding()]
param(
    [ValidateRange(1024, 65535)]
    [int]$Port = 4317,
    [switch]$Browser,
    [switch]$NoBrowser,
    [switch]$SkipBuild,
    [switch]$NativeProbe
)

$ErrorActionPreference = 'Stop'
$previousPort = $env:JARVIS_PORT
$previousTelemetry = $env:NEXT_TELEMETRY_DISABLED
$browserJob = $null
$nativeServer = $null
Push-Location -LiteralPath $PSScriptRoot
try {
    $nodeVersion = & node -p 'process.versions.node'
    if ($LASTEXITCODE -ne 0 -or ([version]$nodeVersion) -lt [version]'26.13.0' -or ([version]$nodeVersion).Major -ne 26) {
        throw 'Jarvis requires Node.js 26.13 or later on the 26 LTS line.'
    }
    $env:JARVIS_PORT = "$Port"
    $env:NEXT_TELEMETRY_DISABLED = '1'
    $url = "http://127.0.0.1:$Port/"
    $probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
    try { $probe.Start() }
    catch { throw "Port $Port is already in use. Launch with a different -Port." }
    finally { $probe.Stop() }

    if (-not $SkipBuild) {
        New-Item -ItemType Directory -Force -Path '.runtime' | Out-Null
        $stamp = '.runtime/dependency-lock.sha256'
        $lockHash = (Get-FileHash -LiteralPath 'package-lock.json' -Algorithm SHA256).Hash
        $installedHash = if (Test-Path -LiteralPath $stamp) { (Get-Content -LiteralPath $stamp -Raw).Trim() } else { '' }
        if ($installedHash -ne $lockHash -or -not (Test-Path -LiteralPath 'node_modules/next/package.json')) {
            & npm.cmd ci --no-audit --no-fund
            if ($LASTEXITCODE -ne 0) { throw "Dependency install failed with exit $LASTEXITCODE." }
            Set-Content -LiteralPath $stamp -Value $lockHash -Encoding Ascii
        }
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw "The Jarvis build failed with exit $LASTEXITCODE." }
    }
    if (-not (Test-Path -LiteralPath '.next/BUILD_ID')) { throw 'A production build is required.' }

    if ($NoBrowser -and ($Browser -or $NativeProbe)) { throw '-NoBrowser cannot be combined with -Browser or -NativeProbe.' }
    if ($Browser -and $NativeProbe) { throw '-NativeProbe requires the desktop window.' }
    if (-not $NoBrowser -and -not $Browser) {
        $desktop = Join-Path $PSScriptRoot '.runtime/native/bin/Release/net11.0-windows/JarvisLauncher.exe'
        if (-not $SkipBuild -or -not (Test-Path -LiteralPath $desktop)) {
            & dotnet build launcher/JarvisLauncher.csproj -c Release --nologo -p:RestoreLockedMode=true
            if ($LASTEXITCODE -ne 0) { throw 'The desktop build requires the .NET 11 SDK. Use -Browser for the browser preview.' }
        }
        $runtime = Join-Path $PSScriptRoot '.runtime'
        $stdout = Join-Path $runtime "server-$Port.log"
        $stderr = Join-Path $runtime "server-$Port.err.log"
        $node = (Get-Command node -CommandType Application).Source
        $nativeServer = Start-Process -FilePath $node -ArgumentList 'scripts/serve.mjs' -WorkingDirectory $PSScriptRoot `
            -RedirectStandardOutput $stdout -RedirectStandardError $stderr -WindowStyle Hidden -PassThru
        $ready = $false
        for ($attempt = 0; $attempt -lt 80; $attempt++) {
            if ($nativeServer.HasExited) { throw "The local server stopped. See $stderr." }
            try {
                if ((Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200) { $ready = $true; break }
            } catch { Start-Sleep -Milliseconds 250 }
        }
        if (-not $ready) { throw 'The workstation did not become ready.' }
        $jarvisWebViewProfile = Join-Path $runtime $(if ($NativeProbe) { 'webview-probe' } else { 'webview' })
        $desktopArgs = @($url, ('"' + $jarvisWebViewProfile + '"'))
        if ($NativeProbe) { $desktopArgs += '--probe' }
        $window = Start-Process -FilePath $desktop -ArgumentList $desktopArgs -Wait -PassThru
        if ($window.ExitCode -ne 0) { throw "The desktop window exited with code $($window.ExitCode)." }
        if ($NativeProbe) { Write-Output 'WebView2 origin lock PASS: Home, Chat and HUD rendered; localhost alias blocked; exit 0.' }
        return
    }

    if ($Browser) {
        $browserJob = Start-Job -ArgumentList $url -ScriptBlock {
            param($localUrl)
            for ($attempt = 0; $attempt -lt 80; $attempt++) {
                try {
                    $result = Invoke-WebRequest -Uri $localUrl -UseBasicParsing -TimeoutSec 2
                    if ($result.StatusCode -eq 200) { Start-Process $localUrl; return }
                } catch {
                    Start-Sleep -Milliseconds 250
                }
            }
        }
    }
    & node scripts/serve.mjs
    if ($LASTEXITCODE -ne 0) { throw "The Jarvis server exited with code $LASTEXITCODE." }
} finally {
    if ($nativeServer -and -not $nativeServer.HasExited) {
        Stop-Process -Id $nativeServer.Id -ErrorAction SilentlyContinue
    }
    if ($browserJob) {
        Stop-Job -Job $browserJob -ErrorAction SilentlyContinue
        Remove-Job -Job $browserJob -Force -ErrorAction SilentlyContinue
    }
    $env:JARVIS_PORT = $previousPort
    $env:NEXT_TELEMETRY_DISABLED = $previousTelemetry
    Pop-Location
}
