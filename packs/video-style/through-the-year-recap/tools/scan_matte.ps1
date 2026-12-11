param([string]$Png, [int]$RowOffset = 20)
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap $Png
$W = $bmp.Width; $H = $bmp.Height
function IsWhite($x, $y) { $c = $bmp.GetPixel($x, $y); return ($c.R -gt 128) }
# overall vertical extent
$top = -1; $bot = -1
for ($y = 0; $y -lt $H; $y++) { $any = $false; for ($x = 0; $x -lt $W; $x += 4) { if (IsWhite $x $y) { $any = $true; break } }; if ($any) { if ($top -lt 0) { $top = $y }; $bot = $y } }
"vertical extent: top=$top bottom=$bot  (top%=$([math]::Round($top/$H*100,1)) bottom%=$([math]::Round($bot/$H*100,1)))"
# white runs on a row near the bottom
$row = $bot - $RowOffset
$runs = @(); $in = $false
for ($x = 0; $x -lt $W; $x++) {
  $isw = IsWhite $x $row
  if ($isw -and -not $in) { $start = $x; $in = $true }
  if ((-not $isw) -and $in) { $runs += ,@($start, ($x - 1)); $in = $false }
}
"row y=$row runs: " + (($runs | ForEach-Object { "[$($_[0])-$($_[1])]" }) -join " ")
if ($runs.Count -ge 3) {
  $x0 = $runs[2][0]
  "third run (3rd digit base) x: $($runs[2][0])..$($runs[2][1])  => x% $([math]::Round($runs[2][0]/$W*100,1))..$([math]::Round($runs[2][1]/$W*100,1))"
  # base bar thickness: scan up the column at x0+25 until white ends
  $cx = $x0 + 25
  $y = $bot - 3; while ((IsWhite $cx $y) -and $y -gt 0) { $y-- }   # start 3 px up: the very last row is anti-aliased
  "base bar at column x=${cx}; y from $($y+1) to $bot  => y% $([math]::Round(($y+1)/$H*100,1))..$([math]::Round($bot/$H*100,1))  thickness%=$([math]::Round(($bot-$y)/$H*100,1))"
}
