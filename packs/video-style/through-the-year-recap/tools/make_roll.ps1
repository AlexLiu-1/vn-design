# Renders the rolling-year matte as a PNG frame sequence f000.png ... (30 fps, 0.1-2.5 s -> 72 frames, 1920x1080, white digits on black).
# Encode it afterwards, e.g.:  ffmpeg -framerate 30 -i f%03d.png -c:v libx264 -pix_fmt yuv420p -b:v 16M roll.mp4   (or -c:v h264_mf)
# powershell -File make_roll.ps1 -OutDir <frames folder> -FontFile <path to a bold geometric .ttf/.otf, e.g. Poppins ExtraBold>
param([string]$OutDir, [string]$FontFile)
if (-not $OutDir) { throw "pass -OutDir <folder for the frames>" }
if (-not $FontFile -or -not (Test-Path -LiteralPath $FontFile)) { throw "pass -FontFile <path to a .ttf/.otf font file>" }
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $OutDir | Out-Null
$W = 1920; $H = 1080; $fps = 30
$pc = New-Object System.Drawing.Text.PrivateFontCollection
$pc.AddFontFile($FontFile)
$fam = $pc.Families[0]
$sf = New-Object System.Drawing.StringFormat

function New-TextPath([string]$t) {
  $gp = New-Object System.Drawing.Drawing2D.GraphicsPath ([System.Drawing.Drawing2D.FillMode]::Winding)
  $gp.AddString($t, $fam, 0, 400, (New-Object System.Drawing.PointF 0, 0), $sf)
  return $gp
}
# transform derived from the final "2026" so every string shares one coordinate system
$ref = New-TextPath "2026"
$rb = $ref.GetBounds()
$s = (0.83 * $W) / $rb.Width
$tx = 0.5 * $W - ($rb.Width * $s) / 2
$ty = 0.52 * $H - ($rb.Height * $s) / 2
function Apply-T($gp, [double]$dy) {
  $m = New-Object System.Drawing.Drawing2D.Matrix
  $m.Translate(-$rb.X, -$rb.Y)
  $m.Scale($s, $s, 'Append')
  $m.Translate($tx, ($ty + $dy), 'Append')
  $gp.Transform($m)
  return $gp
}
$top = $ty; $digitH = $rb.Height * $s; $gap = 0.09 * $H; $step = $digitH + $gap
# split x between "20" and the rolling pair
$left = New-TextPath "20"; $lb = $left.GetBounds()
$splitX = ($lb.X + $lb.Width - $rb.X) * $s + $tx + 0.5 * ((($rb.Width * $s) / 4) * 0.15)
$vals = @("2021","2022","2023","2024","2025","2026")
$starts = @(0.3, 0.55, 0.85, 1.15, 1.65)
$durs = @(0.25, 0.25, 0.28, 0.40, 0.60)
$t0 = 0.1; $t1 = 2.5
$n = [int](($t1 - $t0) * $fps)
for ($i = 0; $i -lt $n; $i++) {
  $t = $t0 + $i / $fps
  # progress in "year steps" 0..5
  $p = 0.0
  for ($k = 0; $k -lt 5; $k++) {
    if ($t -ge $starts[$k] + $durs[$k]) { $p = $k + 1 }
    elseif ($t -gt $starts[$k]) { $u = ($t - $starts[$k]) / $durs[$k]; $e = 1 - [math]::Pow(1 - $u, 3); $p = $k + $e }
  }
  $a = [int][math]::Floor($p + 1e-9); $f = $p - $a
  $bmp = New-Object System.Drawing.Bitmap $W, $H
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.Clear([System.Drawing.Color]::Black)
  # static "20" (left of split)
  $g.SetClip((New-Object System.Drawing.RectangleF 0, 0, $splitX, $H))
  $g.FillPath([System.Drawing.Brushes]::White, (Apply-T (New-TextPath $vals[$a]) 0))
  # rolling pair (right of split, vertical band)
  $g.SetClip((New-Object System.Drawing.RectangleF $splitX, ($top - $gap), ($W - $splitX), ($digitH + 2 * $gap)))
  $g.FillPath([System.Drawing.Brushes]::White, (Apply-T (New-TextPath $vals[$a]) (-$f * $step)))
  if ($a -lt 5 -and $f -gt 0) {
    $g.FillPath([System.Drawing.Brushes]::White, (Apply-T (New-TextPath $vals[$a + 1]) ((1 - $f) * $step)))
  }
  $bmp.Save((Join-Path $OutDir ("f{0:D3}.png" -f $i)), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}
"frames=$n splitX=$([math]::Round($splitX)) step=$([math]::Round($step))"
