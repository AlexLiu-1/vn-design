# Step 1 of the photo workflow: width/height/EXIF orientation/EXIF date of every jpg/png in a folder -> scan.json
# powershell -File scan_photos.ps1 -Dir <photo folder> -Out scan.json
param([string]$Dir, [string]$Out)
Add-Type -AssemblyName System.Drawing
$rows = @()
Get-ChildItem -LiteralPath $Dir -File | Where-Object { $_.Extension -match '^\.(jpg|jpeg|png)$' } | ForEach-Object {
  $f = $_
  $w = 0; $h = 0; $exif = ''; $orient = 1
  try {
    $img = [System.Drawing.Image]::FromFile($f.FullName)
    $w = $img.Width; $h = $img.Height
    foreach ($id in 36867, 306) {
      if ($exif -eq '' -and ($img.PropertyIdList -contains $id)) {
        $p = $img.GetPropertyItem($id)
        $exif = ([System.Text.Encoding]::ASCII.GetString($p.Value)).Trim([char]0).Trim()
      }
    }
    if ($img.PropertyIdList -contains 274) { $orient = [BitConverter]::ToUInt16($img.GetPropertyItem(274).Value, 0) }
    $img.Dispose()
  } catch { }
  $rows += [pscustomobject]@{ name = $f.Name; bytes = $f.Length; w = $w; h = $h; orient = $orient; exif = $exif; mtime = $f.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss'); ctime = $f.CreationTime.ToString('yyyy-MM-dd HH:mm:ss') }
}
$rows | ConvertTo-Json -Depth 3 | Out-File -Encoding utf8 $Out
"{0} images scanned" -f $rows.Count
