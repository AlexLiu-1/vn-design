# Step 5 of the photo workflow: 1920x1080 composites (sharp photo fitted to the frame over a darkened blurred copy of itself; EXIF rotation applied)
# picks.json = {"rows":[{"order":0,"name":"IMG_x.jpg","orient":1}, ...]} in the final timeline order; writes p00.jpg, p01.jpg ...
# powershell -File make_photo_composites.ps1 -Dir <photo folder> -Picks picks.json -OutDir <output folder>
param([string]$Dir, [string]$Picks, [string]$OutDir)
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $OutDir | Out-Null
$p = Get-Content -LiteralPath $Picks -Raw -Encoding UTF8 | ConvertFrom-Json
$jpg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$ep = New-Object System.Drawing.Imaging.EncoderParameters 1
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 92L
$W = 1920; $H = 1080
$n = 0
foreach ($r in $p.rows) {
  $im = [System.Drawing.Image]::FromFile((Join-Path $Dir $r.name))
  switch ([int]$r.orient) {
    3 { $im.RotateFlip([System.Drawing.RotateFlipType]::Rotate180FlipNone) }
    6 { $im.RotateFlip([System.Drawing.RotateFlipType]::Rotate90FlipNone) }
    8 { $im.RotateFlip([System.Drawing.RotateFlipType]::Rotate270FlipNone) }
  }
  # blurred background: shrink to 96x54 (cover) then stretch back up
  $small = New-Object System.Drawing.Bitmap 96, 54
  $gs = [System.Drawing.Graphics]::FromImage($small)
  $gs.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $cs = [Math]::Max(96 / $im.Width, 54 / $im.Height)
  $cw = $im.Width * $cs; $ch = $im.Height * $cs
  $gs.DrawImage($im, (96 - $cw) / 2, (54 - $ch) / 2, $cw, $ch)
  $gs.Dispose()
  $bmp = New-Object System.Drawing.Bitmap $W, $H
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($small, 0, 0, $W, $H)
  # darken the blurred background a little so the sharp photo stands out
  $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(70, 0, 0, 0))), 0, 0, $W, $H)
  $fs = [Math]::Min($W / $im.Width, $H / $im.Height)
  $fw = [int]($im.Width * $fs); $fh = [int]($im.Height * $fs)
  $g.DrawImage($im, [int](($W - $fw) / 2), [int](($H - $fh) / 2), $fw, $fh)
  $g.Dispose()
  $out = Join-Path $OutDir ("p{0:00}.jpg" -f [int]$r.order)
  $bmp.Save($out, $jpg, $ep)
  $bmp.Dispose(); $small.Dispose(); $im.Dispose()
  $n++
}
"{0} composites" -f $n
