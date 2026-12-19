param(
    [string]$LogFile = "$PSScriptRoot\run.log",
    [string]$SessionId = "",
    [int]$TimeoutSeconds = 180
)

Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

function U([string]$s) {
    return [regex]::Unescape($s)
}

$TextTitle       = "Pot-Desktop"
$TextStarting    = U "\u0110ang kh\u1edfi \u0111\u1ed9ng..."
$TextStepEnv     = U "\u0110ang chu\u1ea9n b\u1ecb m\u00f4i tr\u01b0\u1eddng..."
$TextStepPinyin  = U "\u0110ang ki\u1ec3m tra Python & pypinyin..."
$TextStepPinyinI = U "\u0110ang c\u00e0i \u0111\u1eb7t pypinyin..."
$TextStepVite    = U "\u0110ang kh\u1edfi \u0111\u1ed9ng Vite dev server..."
$TextStepBuild   = U "\u0110ang bi\u00ean d\u1ecbch \u1ee9ng d\u1ee5ng (Tauri)..."
$TextStepLaunch  = U "\u0110ang m\u1edf Pot-Desktop..."
$TextStepHotkey  = U "\u0110ang \u0111\u0103ng k\u00fd ph\u00edm t\u1eaft (Alt+D / Alt+S)..."
$TextSuccess     = U "Kh\u1edfi \u0111\u1ed9ng th\u00e0nh c\u00f4ng!"
$TextReadySub    = U "S\u1eb5n s\u00e0ng s\u1eed d\u1ee5ng (Alt+D: D\u1ecbch | Alt+S: OCR)"
$TextError       = U "Kh\u1edfi \u0111\u1ed9ng th\u1ea5t b\u1ea1i. Xem run.log \u0111\u1ec3 bi\u1ebft chi ti\u1ebft."
$TextTimeout     = U "Qu\u00e1 th\u1eddi gian ch\u1edd. Ki\u1ec3m tra run.log \u0111\u1ec3 xem chi ti\u1ebft."
$TextClose       = U "\u0110\u00f3ng"

[xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Pot-Desktop Startup"
        Width="380" Height="156"
        WindowStyle="None"
        AllowsTransparency="True"
        Background="Transparent"
        Topmost="True"
        WindowStartupLocation="CenterScreen"
        ShowInTaskbar="False"
        ResizeMode="NoResize">
    <Border CornerRadius="14"
            Background="#1E1E2E"
            BorderBrush="#313244"
            BorderThickness="1"
            Margin="10">
        <Border.Effect>
            <DropShadowEffect Color="#000000" BlurRadius="16" ShadowDepth="4" Opacity="0.45"/>
        </Border.Effect>
        <Grid Margin="20,16,20,16">
            <Grid.RowDefinitions>
                <RowDefinition Height="Auto"/>
                <RowDefinition Height="Auto"/>
                <RowDefinition Height="Auto"/>
                <RowDefinition Height="Auto"/>
            </Grid.RowDefinitions>

            <!-- Header -->
            <Grid Grid.Row="0" Margin="0,0,0,10">
                <StackPanel Orientation="Horizontal" VerticalAlignment="Center">
                    <Border x:Name="BadgeDot" Width="10" Height="10" CornerRadius="5" Background="#89B4FA" Margin="0,0,8,0"/>
                    <TextBlock x:Name="TitleText"
                               Text="Pot-Desktop"
                               Foreground="#CDD6F4"
                               FontFamily="Segoe UI"
                               FontSize="15"
                               FontWeight="SemiBold"/>
                </StackPanel>
                <TextBlock x:Name="TimerText"
                           Text="0s"
                           Foreground="#6C7086"
                           FontFamily="Segoe UI"
                           FontSize="12"
                           HorizontalAlignment="Right"
                           VerticalAlignment="Center"/>
            </Grid>

            <!-- Status Text -->
            <TextBlock x:Name="StatusText"
                       Grid.Row="1"
                       Text=""
                       Foreground="#BAC2DE"
                       FontFamily="Segoe UI"
                       FontSize="12.5"
                       TextTrimming="CharacterEllipsis"
                       Margin="0,0,0,10"/>

            <!-- Progress Bar -->
            <Grid Grid.Row="2" Height="10">
                <Border Background="#313244" CornerRadius="5"/>
                <Border x:Name="ProgressFill"
                        Background="#89B4FA"
                        CornerRadius="5"
                        HorizontalAlignment="Left"
                        Width="20"/>
            </Grid>

            <!-- Footer -->
            <Grid Grid.Row="3" Margin="0,8,0,0">
                <TextBlock x:Name="SubText"
                           Text="run.log"
                           Foreground="#6C7086"
                           FontFamily="Segoe UI"
                           FontSize="11"
                           VerticalAlignment="Center"
                           TextTrimming="CharacterEllipsis"/>
                <StackPanel Orientation="Horizontal" HorizontalAlignment="Right" VerticalAlignment="Center">
                    <TextBlock x:Name="PercentText"
                               Text="0%"
                               Foreground="#A6ADC8"
                               FontFamily="Segoe UI"
                               FontSize="11.5"
                               FontWeight="SemiBold"
                               VerticalAlignment="Center"/>
                    <Button x:Name="CloseBtn"
                            Content="Close"
                            Visibility="Collapsed"
                            Margin="8,0,0,0"
                            Padding="10,2"
                            FontSize="11"
                            Foreground="#CDD6F4"
                            Background="#45475A"
                            BorderThickness="0"
                            Cursor="Hand"/>
                </StackPanel>
            </Grid>
        </Grid>
    </Border>
</Window>
"@

$reader = New-Object System.Xml.XmlNodeReader $xaml
$window = [Windows.Markup.XamlReader]::Load($reader)

$titleText    = $window.FindName("TitleText")
$timerText    = $window.FindName("TimerText")
$statusText   = $window.FindName("StatusText")
$subText      = $window.FindName("SubText")
$percentText  = $window.FindName("PercentText")
$progressFill = $window.FindName("ProgressFill")
$badgeDot     = $window.FindName("BadgeDot")
$closeBtn     = $window.FindName("CloseBtn")

$titleText.Text   = $TextTitle
$statusText.Text  = $TextStarting
$subText.Text     = U "Vui l\u00f2ng ch\u1edd trong gi\u00e2y l\u00e1t..."
$closeBtn.Content = $TextClose

$maxBarWidth = 320.0
$state = @{
    currentPct = 5.0
    targetPct  = 10.0
    done       = $false
    doneAt     = $null
    failed     = $false
}
$startTime = Get-Date

$brushBlue  = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.ColorConverter]::ConvertFromString("#89B4FA"))
$brushGreen = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.ColorConverter]::ConvertFromString("#A6E3A1"))
$brushAmber = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.ColorConverter]::ConvertFromString("#F9E2AF"))
$brushRed   = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.ColorConverter]::ConvertFromString("#F38BA8"))

$timer = New-Object System.Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(150)

$closeTimer = New-Object System.Windows.Threading.DispatcherTimer
$closeTimer.Interval = [TimeSpan]::FromMilliseconds(1500)

$doClose = {
    $timer.Stop()
    $closeTimer.Stop()
    $window.Hide()
    $window.Close()
}

$closeBtn.Add_Click({ & $doClose })
$closeTimer.Add_Tick({ & $doClose })

$timer.Add_Tick({
    $elapsed = [int]((Get-Date) - $startTime).TotalSeconds
    $timerText.Text = "${elapsed}s"

    if ($state.done) {
        if ($null -ne $state.doneAt -and ((Get-Date) - $state.doneAt).TotalSeconds -ge 1.5) {
            & $doClose
        }
        return
    }

    if ($state.failed) {
        $timer.Stop()
        return
    }

    $content = ""
    if (Test-Path $LogFile) {
        try {
            $fs = [System.IO.File]::Open($LogFile, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
            $sr = New-Object System.IO.StreamReader($fs)
            $content = $sr.ReadToEnd()
            $sr.Close()
            $fs.Close()
            $content = $content -replace "\x1B\[[0-9;]*[A-Za-z]", ""
        } catch {
            $content = ""
        }
    }

    # If a SessionId was provided, ignore everything before that session marker
    if ($SessionId -ne "") {
        $markerIdx = $content.IndexOf($SessionId)
        if ($markerIdx -lt 0) {
            $content = ""
        } else {
            $content = $content.Substring($markerIdx)
        }
    }

    # Detect fatal failure in the current session
    if ($content -match "\[ELIFECYCLE\] Command failed" -or $content -match "error: could not compile") {
        $state.failed = $true
        $statusText.Text = $TextError
        $subText.Text = $LogFile
        $progressFill.Background = $brushRed
        $badgeDot.Background = $brushRed
        $closeBtn.Visibility = [System.Windows.Visibility]::Visible
        return
    }

    $potRunning = $null -ne (Get-Process -Name pot -ErrorAction SilentlyContinue)

    if (($content -match "Server listening on" -or $content -match "Running accept thread") -and $potRunning) {
        $state.done = $true
        $state.doneAt = Get-Date
        $state.targetPct = 100.0
        $state.currentPct = 100.0
        $statusText.Text = $TextSuccess
        $subText.Text = $TextReadySub
        $progressFill.Background = $brushGreen
        $badgeDot.Background = $brushGreen
        $progressFill.Width = $maxBarWidth
        $percentText.Text = "100%"
        $closeTimer.Start()
        return
    }
    elseif ($content -match "Registered global shortcut") {
        $state.targetPct = 90.0
        $statusText.Text = $TextStepHotkey
    }
    elseif ($content -match "Start App" -or $content -match "Init Config Store" -or $content -match "Config loaded") {
        $state.targetPct = 80.0
        $statusText.Text = $TextStepLaunch
    }
    elseif ($content -match "Finished\s+.*profile" -or $content -match "Watching .*src-tauri") {
        $state.targetPct = 70.0
        $statusText.Text = $TextStepBuild
    }
    elseif ($content -match "VITE .*ready in") {
        $state.targetPct = 58.0
        $statusText.Text = $TextStepBuild
    }
    elseif ($content -match "Running BeforeDevCommand" -or $content -match "\$ vite") {
        $state.targetPct = 42.0
        $statusText.Text = $TextStepVite
    }
    elseif ($content -match "pypinyin missing, installing") {
        $state.targetPct = 30.0
        $statusText.Text = $TextStepPinyinI
    }
    elseif ($content -match "pypinyin OK" -or $content -match "Python not found") {
        $state.targetPct = 25.0
        $statusText.Text = $TextStepVite
    }
    elseif ($content -match "Starting Pot-Desktop") {
        $state.targetPct = 14.0
        $statusText.Text = $TextStepEnv
    }

    if ($state.currentPct -lt $state.targetPct) {
        $state.currentPct = [Math]::Min($state.targetPct, $state.currentPct + 2.5)
    } elseif ($state.currentPct -lt ($state.targetPct + 7.0) -and $state.currentPct -lt 95.0) {
        $state.currentPct += 0.12
    }

    $pctInt = [int][Math]::Round($state.currentPct)
    $progressFill.Width = [Math]::Max(12.0, ($maxBarWidth * $state.currentPct / 100.0))
    $percentText.Text = "${pctInt}%"

    if ($elapsed -ge $TimeoutSeconds) {
        $state.failed = $true
        $statusText.Text = $TextTimeout
        $subText.Text = $LogFile
        $progressFill.Background = $brushAmber
        $badgeDot.Background = $brushAmber
        $closeBtn.Visibility = [System.Windows.Visibility]::Visible
    }
})

$window.Add_MouseLeftButtonDown({
    if ($state.done) {
        & $doClose
    } else {
        $window.DragMove()
    }
})

$window.Add_Loaded({
    $timer.Start()
})

$window.ShowDialog() | Out-Null
