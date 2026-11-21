Add-Type -AssemblyName System.Drawing
$imgPath = 'C:\Users\REG\.gemini\antigravity\brain\d867fc05-5b97-4ce7-8701-bbbb2c350245\extracted_ageverify_sam.jpg'
$bmp = New-Object System.Drawing.Bitmap($imgPath)

function ScanExactBox($xStart, $xEnd, $yStart, $yEnd, $label) {
    $minX = 9999; $maxX = 0; $minY = 9999; $maxY = 0
    for ($y = $yStart; $y -le $yEnd; $y++) {
        for ($x = $xStart; $x -le $xEnd; $x++) {
            $c = $bmp.GetPixel($x, $y)
            if ($c.R -lt 50 -and $c.G -lt 50 -and $c.B -lt 50) {
                if ($x -lt $minX) { $minX = $x }
                if ($x -gt $maxX) { $maxX = $x }
                if ($y -lt $minY) { $minY = $y }
                if ($y -gt $maxY) { $maxY = $y }
            }
        }
    }
    $scale = 1.0 / 3.0
    Write-Host "$label`: 3x(Y=$minY to $maxY, X=$minX to $maxX) -> 1x(top=$([math]::Round($minY*$scale, 1)) left=$([math]::Round($minX*$scale, 1)) bottom=$([math]::Round($maxY*$scale, 1)))"
}

ScanExactBox 990 1200 680 780 "SAM"
ScanExactBox 990 1450 780 850 "EKAETTE, ALEX"
ScanExactBox 990 1250 880 950 "28-07-1975"
ScanExactBox 1250 1450 880 950 "Sex / Gender"
ScanExactBox 1600 1950 960 1060 "16 NOV 2026"
ScanExactBox 800 1900 1200 1300 "7694 729 2973"

$bmp.Dispose()

