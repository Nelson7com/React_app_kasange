Set-Location $PSScriptRoot

$backendPython = Join-Path $PSScriptRoot "Fastapi\venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $backendPython)) {
    throw "FastAPI virtual environment not found at '$backendPython'. Create it and install Fastapi\requirements.txt first."
}

function Test-LocalPort {
    param([int]$Port)

    foreach ($addressFamily in @(
        [System.Net.Sockets.AddressFamily]::InterNetwork,
        [System.Net.Sockets.AddressFamily]::InterNetworkV6
    )) {
        $client = New-Object System.Net.Sockets.TcpClient($addressFamily)
        $address = if ($addressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork) {
            "127.0.0.1"
        }
        else {
            "::1"
        }

        try {
            $connect = $client.BeginConnect($address, $Port, $null, $null)
            if ($connect.AsyncWaitHandle.WaitOne(500)) {
                $client.EndConnect($connect)
                return $true
            }
        }
        catch {
        }
        finally {
            $client.Close()
        }
    }

    return $false
}

function Start-ProjectService {
    param(
        [string]$Name,
        [string]$Directory,
        [string]$Command,
        [int]$Port
    )

    if (Test-LocalPort -Port $Port) {
        Write-Host "$Name is already running on port $Port." -ForegroundColor Yellow
        return
    }

    $startupCommand = "Set-Location -LiteralPath '$Directory'; $Command"
    $encodedCommand = [Convert]::ToBase64String(
        [Text.Encoding]::Unicode.GetBytes($startupCommand)
    )
    $process = Start-Process -FilePath "powershell.exe" `
        -ArgumentList @("-NoExit", "-EncodedCommand", $encodedCommand) `
        -PassThru
    Write-Host "$Name starting on port $Port (PID $($process.Id))." -ForegroundColor Cyan
}

Start-ProjectService -Name "FastAPI" `
    -Directory (Join-Path $PSScriptRoot "Fastapi") `
    -Command "& '$backendPython' -m uvicorn main:app --reload" `
    -Port 8000
Start-ProjectService -Name "Public website" `
    -Directory (Join-Path $PSScriptRoot "React-javascript") `
    -Command "npm.cmd run dev" `
    -Port 5173
Start-ProjectService -Name "Results portal" `
    -Directory (Join-Path $PSScriptRoot "kasange-results") `
    -Command "npm.cmd run dev" `
    -Port 5174
