# Puts "Văn phòng Claude" on the desktop. Run again after moving this folder.
$ErrorActionPreference = 'Stop'
$node = (Get-Command node).Source
$desktop = [Environment]::GetFolderPath('Desktop')
$final = Join-Path $desktop 'Văn phòng Claude.lnk'
$plain = Join-Path $desktop 'claude-office.lnk'   # the shortcut API only saves plain-letter names

$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($plain)
$shortcut.TargetPath = $node
$shortcut.Arguments = '"' + (Join-Path $PSScriptRoot 'open.mjs') + '"'
$shortcut.WorkingDirectory = $PSScriptRoot
$shortcut.IconLocation = (Join-Path $PSScriptRoot 'public\office.ico') + ',0'
$shortcut.Description = 'Claude sessions, one office each'
$shortcut.WindowStyle = 7
$shortcut.Save()
Move-Item -LiteralPath $plain -Destination $final -Force
Write-Output $final
