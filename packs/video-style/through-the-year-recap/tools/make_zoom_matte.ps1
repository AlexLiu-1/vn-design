param([string]$Out, [string]$FontFile, [double]$PX = 0.58, [double]$PY = 0.70, [double]$S = 4.66, [string]$Text = "2026")
# powershell -File make_zoom_matte.ps1 -Out <png> -FontFile <the same font file as make_matte.ps1> -PX 0.58 -PY 0.70 -S 4.66203
if (-not $Out) { throw "pass -Out <png path>" }
if (-not $FontFile -or -not (Test-Path -LiteralPath $FontFile)) { throw "pass -FontFile <path to a .ttf/.otf font file>" }
# Renders the 2026 matte as seen after zooming S times about the fixed screen point (PX, PY), at full 1920x1080 resolution.
# Used as the second stage of the zoom so the total zoom can exceed what a single 1920px matte allows in export.
Add-Type -AssemblyName System.Drawing
$W = 1920; $H = 1080
$bmp = New-Object System.Drawing.Bitmap $W, $H, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'
$g.Clear([System.Drawing.Color]::Black)
$pc = New-Object System.Drawing.Text.PrivateFontCollection
$pc.AddFontFile($FontFile)
$gp = New-Object System.Drawing.Drawing2D.GraphicsPath ([System.Drawing.Drawing2D.FillMode]::Winding)
$gp.AddString($Text, $pc.Families[0], 0, 400, (New-Object System.Drawing.PointF 0, 0), (New-Object System.Drawing.StringFormat))
$b = $gp.GetBounds()
# same layout as make_matte.ps1: width 83% of frame, centred horizontally, vertical centre at 52%
$sc = (0.83 * $W) / $b.Width
$m = New-Object System.Drawing.Drawing2D.Matrix
$m.Translate(-$b.X, -$b.Y)
$m.Scale($sc, $sc, 'Append')
$m.Translate((0.5 * $W - $b.Width * $sc / 2), (0.52 * $H - $b.Height * $sc / 2), 'Append')
# then zoom S times about the fixed point
$px = $PX * $W; $py = $PY * $H
$m.Translate(-$px, -$py, 'Append')
$m.Scale($S, $S, 'Append')
$m.Translate($px, $py, 'Append')
$gp.Transform($m)
$g.FillPath([System.Drawing.Brushes]::White, $gp)
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
"zoom matte rendered: S=$S about ($PX,$PY)"
