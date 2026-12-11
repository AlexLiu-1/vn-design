param([string]$ThDir, [string]$OutDir, [int]$Cols = 12, [int]$PerSheet = 96)
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $OutDir | Out-Null
$files = Get-ChildItem $ThDir -Filter *.jpg | Sort-Object Name
$tw = 120; $th = 200
$sheet = 0
for ($start = 0; $start -lt $files.Count; $start += $PerSheet) {
  $n = [math]::Min($PerSheet, $files.Count - $start)
  $rows = [math]::Ceiling($n / $Cols)
  $bmp = New-Object System.Drawing.Bitmap ($Cols * $tw), ($rows * $th)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::Black)
  $g.InterpolationMode = 'HighQualityBicubic'
  $font = New-Object System.Drawing.Font("Arial", 13, [System.Drawing.FontStyle]::Bold)
  for ($i = 0; $i -lt $n; $i++) {
    $img = [System.Drawing.Image]::FromFile($files[$start + $i].FullName)
    $r = [math]::Min($tw / $img.Width, $th / $img.Height)
    $w = [int]($img.Width * $r); $h = [int]($img.Height * $r)
    $x = ($i % $Cols) * $tw + [int](($tw - $w) / 2); $y = [math]::Floor($i / $Cols) * $th + [int](($th - $h) / 2)
    $g.DrawImage($img, $x, $y, $w, $h)
    $img.Dispose()
    $label = [string]([int]$files[$start + $i].BaseName)
    $lx = ($i % $Cols) * $tw + 2; $ly = [math]::Floor($i / $Cols) * $th + 1
    $g.DrawString($label, $font, [System.Drawing.Brushes]::Black, ($lx + 1), ($ly + 1))
    $g.DrawString($label, $font, [System.Drawing.Brushes]::Yellow, $lx, $ly)
  }
  $bmp.Save((Join-Path $OutDir ("sheet{0}.png" -f $sheet)), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  $sheet++
}
"sheets: $sheet for $($files.Count) thumbnails"
