# Step 3 of the photo workflow: contact sheets (30 per sheet, numbered with idx + date) from sorted.json
# powershell -File photo_sheets.ps1 -Dir <photo folder> -Json sorted.json -OutDir <sheets folder>   (pass paths as parameters, not inside the script)
param([string]$Dir, [string]$Json, [string]$OutDir)
Add-Type -AssemblyName System.Drawing
$rows = Get-Content -LiteralPath $Json -Raw -Encoding UTF8 | ConvertFrom-Json
New-Item -ItemType Directory -Force $OutDir | Out-Null
$cols = 6; $per = 30; $cell = 280; $lab = 26
$font = New-Object System.Drawing.Font('Arial', 13, [System.Drawing.FontStyle]::Bold)
function Load-Oriented($path, $orient) {
  $im = [System.Drawing.Image]::FromFile($path)
  switch ([int]$orient) {
    3 { $im.RotateFlip([System.Drawing.RotateFlipType]::Rotate180FlipNone) }
    6 { $im.RotateFlip([System.Drawing.RotateFlipType]::Rotate90FlipNone) }
    8 { $im.RotateFlip([System.Drawing.RotateFlipType]::Rotate270FlipNone) }
  }
  return $im
}
$sheetNo = 0
for ($start = 0; $start -lt $rows.Count; $start += $per) {
  $sheetNo++
  $n = [Math]::Min($per, $rows.Count - $start)
  $rcount = [Math]::Ceiling($n / $cols)
  $bmp = New-Object System.Drawing.Bitmap ($cols * $cell), ($rcount * ($cell + $lab))
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::FromArgb(24, 24, 24))
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  for ($i = 0; $i -lt $n; $i++) {
    $r = $rows[$start + $i]
    $x = ($i % $cols) * $cell; $y = [Math]::Floor($i / $cols) * ($cell + $lab)
    try {
      $im = Load-Oriented (Join-Path $Dir $r.name) $r.orient
      $s = [Math]::Min(($cell - 6) / $im.Width, ($cell - 6) / $im.Height)
      $w = [int]($im.Width * $s); $h = [int]($im.Height * $s)
      $g.DrawImage($im, $x + [int](($cell - $w) / 2), $y + [int](($cell - $h) / 2), $w, $h)
      $im.Dispose()
    } catch { }
    $g.DrawString(("{0}  {1}" -f $r.idx, $r.date.Substring(0, 10)), $font, [System.Drawing.Brushes]::Yellow, $x + 4, $y + $cell + 2)
  }
  $g.Dispose()
  $bmp.Save((Join-Path $OutDir ("sheet_{0:00}.jpg" -f $sheetNo)), [System.Drawing.Imaging.ImageFormat]::Jpeg)
  $bmp.Dispose()
}
"{0} sheets" -f $sheetNo
