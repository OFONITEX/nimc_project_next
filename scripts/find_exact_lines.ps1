Add-Type -AssemblyName System.Drawing
$imgPath = 'C:\Users\REG\.gemini\antigravity\brain\d867fc05-5b97-4ce7-8701-bbbb2c350245\extracted_ageverify_sam.jpg'
$bmp = New-Object System.Drawing.Bitmap($imgPath)

Write-Host "Analyzing exact text line rows in extracted_ageverify_sam.jpg (3x)..."

# Look at X = 1010 (where the first letter of SAM, EKAETTE, 28-07-1975 is)
# Scan Y from 500 to 1300
$darkY = @()
for ($y = 500; $y -lt 1300; $y++) {
    $isDark = $false
    for ($x = 990; $x -lt 1150; $x++) {
        $c = $bmp.GetPixel($x, $y)
        # Check for dark text pixels (R,G,B all < 50)
        if ($c.R -lt 50 -and $c.G -lt 50 -and $c.B -lt 50) {
            $isDark = $true
            break
        }
    }
    if ($isDark) {
        $darkY += $y
    }
}

# Group contiguous Y rows into lines
$lines = @()
$currentStart = -1
$currentEnd = -1

foreach ($y in $darkY) {
    if ($currentStart -eq -1) {
        $currentStart = $y
        $currentEnd = $y
    } elseif ($y -eq $currentEnd + 1 -or $y -eq $currentEnd + 2) {
        $currentEnd = $y
    } else {
        $lines += [PSCustomObject]@{ Start = $currentStart; End = $currentEnd; Center = [int](($currentStart + $currentEnd)/2) }
        $currentStart = $y
        $currentEnd = $y
    }
}
if ($currentStart -ne -1) {
    $lines += [PSCustomObject]@{ Start = $currentStart; End = $currentEnd; Center = [int](($currentStart + $currentEnd)/2) }
}

Write-Host "Found $($lines.Count) dark text lines at X: 990-1150:"
foreach ($l in $lines) {
    $y3x = $l.Start
    $y1x = [math]::Round($y3x / 3.0, 1)
    Write-Host "Line: 3x Y=$($l.Start) to $($l.End) (h=$($l.End - $l.Start)) -> 1x top=$y1x"
}

$bmp.Dispose()

