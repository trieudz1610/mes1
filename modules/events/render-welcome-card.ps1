param(
    [Parameter(Mandatory = $true)]
    [string]$PayloadPath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

function New-ColorFromHex {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Hex,
        [int]$Alpha = 255
    )

    $clean = $Hex.TrimStart('#')
    $r = [Convert]::ToInt32($clean.Substring(0, 2), 16)
    $g = [Convert]::ToInt32($clean.Substring(2, 2), 16)
    $b = [Convert]::ToInt32($clean.Substring(4, 2), 16)
    return [System.Drawing.Color]::FromArgb($Alpha, $r, $g, $b)
}

function Measure-TextWidth {
    param(
        [System.Drawing.Graphics]$Graphics,
        [System.Drawing.Font]$Font,
        [string]$Text,
        [System.Drawing.StringFormat]$Format
    )

    if ([string]::IsNullOrEmpty($Text)) { return 0 }
    return [math]::Ceiling($Graphics.MeasureString($Text, $Font, 4000, $Format).Width)
}

function Fit-Text {
    param(
        [System.Drawing.Graphics]$Graphics,
        [System.Drawing.Font]$Font,
        [string]$Text,
        [int]$MaxWidth,
        [System.Drawing.StringFormat]$Format
    )

    if ([string]::IsNullOrWhiteSpace($Text)) { return "" }
    if ((Measure-TextWidth -Graphics $Graphics -Font $Font -Text $Text -Format $Format) -le $MaxWidth) { return $Text }

    $current = $Text.Trim()
    while ($current.Length -gt 1 -and (Measure-TextWidth -Graphics $Graphics -Font $Font -Text ($current + "...") -Format $Format) -gt $MaxWidth) {
        $current = $current.Substring(0, $current.Length - 1).TrimEnd()
    }
    return ($current + "...")
}

function Build-NameSegments {
    param([string]$Text)

    $colors = @("86FFF6", "B7C3FF", "FFD0F1", "C6FFAF")
    $words = $Text -split '\s+' | Where-Object { $_ }

    if ($words.Count -gt 1) {
        $segments = @()
        for ($i = 0; $i -lt $words.Count; $i++) {
            $suffix = if ($i -lt ($words.Count - 1)) { " " } else { "" }
            $segments += [pscustomobject]@{
                text = $words[$i] + $suffix
                color = $colors[$i % $colors.Count]
            }
        }
        return $segments
    }

    $one = if ([string]::IsNullOrWhiteSpace($Text)) { "Member" } else { $Text }
    $first = [Math]::Max(1, [Math]::Ceiling($one.Length / 3))
    $second = [Math]::Max($first + 1, [Math]::Ceiling($one.Length * 2 / 3))

    return @(
        [pscustomobject]@{ text = $one.Substring(0, $first); color = $colors[0] },
        [pscustomobject]@{ text = $one.Substring($first, [Math]::Min($second, $one.Length) - $first); color = $colors[1] },
        [pscustomobject]@{ text = $one.Substring([Math]::Min($second, $one.Length)); color = $colors[2] }
    ) | Where-Object { $_.text }
}

function Draw-ShadowText {
    param(
        [System.Drawing.Graphics]$Graphics,
        [string]$Text,
        [System.Drawing.Font]$Font,
        [System.Drawing.Brush]$Brush,
        [float]$X,
        [float]$Y,
        [System.Drawing.StringFormat]$Format,
        [int]$ShadowAlpha = 118,
        [float]$ShadowOffset = 2
    )

    if ([string]::IsNullOrEmpty($Text)) { return }

    $shadowBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb($ShadowAlpha, 0, 0, 0))
    try {
        $Graphics.DrawString($Text, $Font, $shadowBrush, $X + $ShadowOffset, $Y + $ShadowOffset, $Format)
        $Graphics.DrawString($Text, $Font, $Brush, $X, $Y, $Format)
    } finally {
        $shadowBrush.Dispose()
    }
}

$payload = Get-Content -Path $PayloadPath -Raw -Encoding UTF8 | ConvertFrom-Json

$bitmap = [System.Drawing.Bitmap]::FromFile($payload.inputPath)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
$graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

$format = New-Object System.Drawing.StringFormat([System.Drawing.StringFormat]::GenericTypographic)
$format.FormatFlags = $format.FormatFlags -bor [System.Drawing.StringFormatFlags]::MeasureTrailingSpaces

$fontWelcome = New-Object System.Drawing.Font("Segoe UI Light", 68, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$fontName = New-Object System.Drawing.Font("Segoe UI Semibold", 68, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$fontLine = New-Object System.Drawing.Font("Segoe UI Semibold", 31, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$fontMeta = New-Object System.Drawing.Font("Segoe UI", 16, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$penLine = New-Object System.Drawing.Pen((New-ColorFromHex -Hex "86F3FF" -Alpha 205), 4)

$brushWhite = New-Object System.Drawing.SolidBrush((New-ColorFromHex -Hex "FFFFFF"))
$brushMember = New-Object System.Drawing.SolidBrush((New-ColorFromHex -Hex "ACEBFF"))
$brushThread = New-Object System.Drawing.SolidBrush((New-ColorFromHex -Hex "89EEFF"))
$brushWish = New-Object System.Drawing.SolidBrush((New-ColorFromHex -Hex "C7FF9F"))
$brushAuthor = New-Object System.Drawing.SolidBrush((New-ColorFromHex -Hex "A8EDFF"))
$brushMeta = New-Object System.Drawing.SolidBrush((New-ColorFromHex -Hex "E6F5FF" -Alpha 188))
$brushTag = New-Object System.Drawing.SolidBrush((New-ColorFromHex -Hex "DDEEFF" -Alpha 200))

$textX = 320
$textMaxWidth = 845
$titleY = 232
$memberY = 342
$wishY = 404
$authorY = 458
$metaY = 520

$prefixWidth = Measure-TextWidth -Graphics $graphics -Font $fontWelcome -Text $payload.welcomePrefix -Format $format
$safeName = Fit-Text -Graphics $graphics -Font $fontName -Text $payload.displayName -MaxWidth ($textMaxWidth - $prefixWidth) -Format $format
$safeThread = Fit-Text -Graphics $graphics -Font $fontLine -Text $payload.threadName -MaxWidth ([Math]::Max(150, $textMaxWidth - (Measure-TextWidth -Graphics $graphics -Font $fontLine -Text $payload.memberPrefix -Format $format))) -Format $format
$safeWish = Fit-Text -Graphics $graphics -Font $fontLine -Text $payload.wishLine -MaxWidth $textMaxWidth -Format $format
$safeAuthor = Fit-Text -Graphics $graphics -Font $fontLine -Text $payload.authorLine -MaxWidth $textMaxWidth -Format $format
$safeMeta = Fit-Text -Graphics $graphics -Font $fontMeta -Text $payload.metaLine -MaxWidth $textMaxWidth -Format $format

Draw-ShadowText -Graphics $graphics -Text $payload.welcomePrefix -Font $fontWelcome -Brush $brushWhite -X $textX -Y $titleY -Format $format

$segments = Build-NameSegments -Text $safeName
$currentX = $textX + $prefixWidth
foreach ($segment in $segments) {
    $segmentBrush = New-Object System.Drawing.SolidBrush((New-ColorFromHex -Hex $segment.color))
    try {
        Draw-ShadowText -Graphics $graphics -Text $segment.text -Font $fontName -Brush $segmentBrush -X $currentX -Y $titleY -Format $format
        $currentX += Measure-TextWidth -Graphics $graphics -Font $fontName -Text $segment.text -Format $format
    } finally {
        $segmentBrush.Dispose()
    }
}

$graphics.DrawLine($penLine, $textX + 2, 320, $textX + $textMaxWidth - 2, 320)

Draw-ShadowText -Graphics $graphics -Text $payload.memberPrefix -Font $fontLine -Brush $brushMember -X $textX -Y $memberY -Format $format
$memberPrefixWidth = Measure-TextWidth -Graphics $graphics -Font $fontLine -Text $payload.memberPrefix -Format $format
Draw-ShadowText -Graphics $graphics -Text $safeThread -Font $fontLine -Brush $brushThread -X ($textX + $memberPrefixWidth) -Y $memberY -Format $format

Draw-ShadowText -Graphics $graphics -Text $safeWish -Font $fontLine -Brush $brushWish -X $textX -Y $wishY -Format $format
Draw-ShadowText -Graphics $graphics -Text $safeAuthor -Font $fontLine -Brush $brushAuthor -X $textX -Y $authorY -Format $format
Draw-ShadowText -Graphics $graphics -Text $safeMeta -Font $fontMeta -Brush $brushMeta -X $textX -Y $metaY -Format $format
Draw-ShadowText -Graphics $graphics -Text "STAR WELCOME" -Font $fontMeta -Brush $brushTag -X 1054 -Y 214 -Format $format

$bitmap.Save($payload.outputPath, [System.Drawing.Imaging.ImageFormat]::Png)

$penLine.Dispose()
$brushWhite.Dispose()
$brushMember.Dispose()
$brushThread.Dispose()
$brushWish.Dispose()
$brushAuthor.Dispose()
$brushMeta.Dispose()
$brushTag.Dispose()
$fontWelcome.Dispose()
$fontName.Dispose()
$fontLine.Dispose()
$fontMeta.Dispose()
$graphics.Dispose()
$bitmap.Dispose()
