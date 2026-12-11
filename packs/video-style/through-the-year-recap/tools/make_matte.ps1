# Renders the static year matte (white digits on black, 1920x1080 PNG) used for the 2.5-4.7 s stage of the intro.
# powershell -File make_matte.ps1 -Out <matte.png> -FontFile <path to a bold geometric .ttf/.otf, e.g. Poppins ExtraBold> [-Text 2026]
param([string]$Out, [string]$Text = "2026", [string]$FontFile)
if (-not $Out) { throw "pass -Out <png path>" }
if (-not $FontFile -or -not (Test-Path -LiteralPath $FontFile)) { throw "pass -FontFile <path to a .ttf/.otf font file>" }
Add-Type -AssemblyName System.Drawing
$W = 1920; $H = 1080
$bmp = New-Object System.Drawing.Bitmap $W, $H
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'
$g.Clear([System.Drawing.Color]::Black)
$pc = New-Object System.Drawing.Text.PrivateFontCollection
$pc.AddFontFile($FontFile)
$fam = $pc.Families[0]
$gp = New-Object System.Drawing.Drawing2D.GraphicsPath ([System.Drawing.Drawing2D.FillMode]::Winding)
$sf = New-Object System.Drawing.StringFormat
$gp.AddString($Text, $fam, [int][System.Drawing.FontStyle]::Regular, 400, (New-Object System.Drawing.PointF 0, 0), $sf)
$b = $gp.GetBounds()
# target box: x 8%-91% of width, centre y 52%
$targetW = 0.83 * $W
$s = $targetW / $b.Width
$m = New-Object System.Drawing.Drawing2D.Matrix
$m.Translate(-$b.X, -$b.Y)
$m.Scale($s, $s, 'Append')
$gp.Transform($m)
$b2 = $gp.GetBounds()
$m2 = New-Object System.Drawing.Drawing2D.Matrix
$m2.Translate((0.5 * $W - $b2.Width / 2), (0.52 * $H - $b2.Height / 2), 'Append')
$gp.Transform($m2)
$b3 = $gp.GetBounds()
$g.FillPath([System.Drawing.Brushes]::White, $gp)
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
"font=$($fam.Name) bounds x=$([math]::Round($b3.X)) y=$([math]::Round($b3.Y)) w=$([math]::Round($b3.Width)) h=$([math]::Round($b3.Height)) => w%=$([math]::Round($b3.Width/$W*100,1)) h%=$([math]::Round($b3.Height/$H*100,1)) cy%=$([math]::Round(($b3.Y+$b3.Height/2)/$H*100,1))"
