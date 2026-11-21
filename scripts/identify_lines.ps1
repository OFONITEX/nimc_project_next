Add-Type -AssemblyName System.Drawing
$imgPath = 'C:\Users\REG\.gemini\antigravity\brain\d867fc05-5b97-4ce7-8701-bbbb2c350245\extracted_ageverify_sam.jpg'
$bmp = New-Object System.Drawing.Bitmap($imgPath)

# Check around X: 1000-1400 for each Y
function CheckTextAtY($yStart, $yEnd, $label) {
    $minX = 9999; $maxX = 0; $minY = 9999; $maxY = 0
    for ($y = $yStart; $y -le $yEnd; $y++) {
        for ($x = 980; $x -le 1600; $x++) {
            $c = $bmp.GetPixel($x, $y)
            if ($c.R -lt 60 -and $c.G -lt 60 -and $c.B -lt 60) {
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

CheckTextAtY 700 780 "Surname SAM"
CheckTextAtY 780 860 "Given Names EKAETTE, ALEX"
CheckTextAtY 880 960 "DOB & Sex 28-07-1975"
CheckTextAtY 960 1080 "Issue Date 16 NOV 2026"
CheckTextAtY 1150 1200 "NIN Header National Identification Number"
CheckTextAtY 1200 1300 "NIN Digits 7694 729 2973"

$bmp.Dispose()

