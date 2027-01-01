$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Join-Path $PSScriptRoot '..'
$res = Join-Path $root 'android/app/src/main/res'
$logo = [System.Drawing.Image]::FromFile((Resolve-Path (Join-Path $root 'public/pwa-512x512.png')).Path)
$front = [System.Drawing.Image]::FromFile((Resolve-Path (Join-Path $root 'public/pwa-maskable-512x512.png')).Path)
function Save-AcademicIcon($source,$file,[int]$w,[int]$h,[int]$size) {
    $bitmap = [System.Drawing.Bitmap]::new($w,$h)
    $draw = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
        $draw.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $draw.Clear([System.Drawing.ColorTranslator]::FromHtml('#060029'))
        $draw.DrawImage($source,[int](($w-$size)/2),[int](($h-$size)/2),$size,$size)
        $bitmap.Save($file,[System.Drawing.Imaging.ImageFormat]::Png)
    } finally { $draw.Dispose(); $bitmap.Dispose() }
}
try {
    foreach ($row in @(@('mdpi',48,108),@('hdpi',72,162),@('xhdpi',96,216),@('xxhdpi',144,324),@('xxxhdpi',192,432))) {
        $dir = Join-Path $res ('mipmap-'+$row[0])
        Save-AcademicIcon $logo (Join-Path $dir 'ic_launcher.png') $row[1] $row[1] $row[1]
        Save-AcademicIcon $logo (Join-Path $dir 'ic_launcher_round.png') $row[1] $row[1] $row[1]
        Save-AcademicIcon $front (Join-Path $dir 'ic_launcher_foreground.png') $row[2] $row[2] ([int]($row[2]*0.82))
    }
    Get-ChildItem -Path $res -Filter 'splash.png' -File -Recurse | ForEach-Object {
        $old = [System.Drawing.Image]::FromFile($_.FullName)
        $w = $old.Width
        $h = $old.Height
        $old.Dispose()
        Save-AcademicIcon $front $_.FullName $w $h ([int]([Math]::Min($w,$h)*0.42))
    }
} finally { $logo.Dispose(); $front.Dispose() }
