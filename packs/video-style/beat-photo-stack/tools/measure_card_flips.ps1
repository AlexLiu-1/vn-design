<#
  measure_card_flips.ps1 - Beat Photo Stack style pack

  Finds the moments where a new photo card lands, by comparing the CENTER region of
  consecutive frames. Used on the sample to get the ~0.2 s card interval (evidence PP-C5).

  Step 1: save frames with VN extract_frame, 100 frames at timesSec = i/30 + 0.002 (i = 0..99), format png.
          IMPORTANT: request i/30 + 0.002, NOT a rounded i/30. A request a hair after a frame start is
          served by the NEXT frame, which skips frames and looks like a lower frame rate (this fooled v1.0 of the pack).
  Step 2: powershell -NoProfile -File measure_card_flips.ps1 -FramesDir <folder with frame_001.png ...>

  Notes
  - Default -Step 1 = every frame. Label of each line is the earlier frame; the picture changes at label + 1/30.
  - A big "diff" (about 2x the neighbours) = a new card landed. The first 0.5 s is noisy because the
    background moves fast, so read the peaks, not absolute values.
  - Output is text: "<seconds>s diff=<mean abs brightness difference 0-255>".
#>
param(
  [Parameter(Mandatory = $true)][string]$FramesDir,
  [int]$Step = 1,
  [double]$Fps = 30
)
Add-Type -AssemblyName System.Drawing
$files = Get-ChildItem $FramesDir -Filter *.png | Sort-Object Name
$prev = $null
$out = @()
for ($i = 0; $i -lt $files.Count; $i += $Step) {
  $bmp = New-Object System.Drawing.Bitmap $files[$i].FullName
  $w = $bmp.Width; $h = $bmp.Height
  # center region: x 30-70 %, y 20-80 % (where the card pile sits); text corners are excluded
  $x0 = [int]($w * 0.30); $x1 = [int]($w * 0.70); $y0 = [int]($h * 0.20); $y1 = [int]($h * 0.80)
  $vals = New-Object 'System.Collections.Generic.List[double]'
  for ($y = $y0; $y -lt $y1; $y += 4) {
    for ($x = $x0; $x -lt $x1; $x += 4) {
      $c = $bmp.GetPixel($x, $y)
      $vals.Add(($c.R + $c.G + $c.B) / 3.0)
    }
  }
  if ($null -ne $prev) {
    $s = 0.0
    for ($k = 0; $k -lt $vals.Count; $k++) { $s += [math]::Abs($vals[$k] - $prev[$k]) }
    $out += ("{0:N1}s diff={1:N1}" -f ($i / $Fps), ($s / $vals.Count))
  }
  $prev = $vals
  $bmp.Dispose()
}
$out -join "`n"
