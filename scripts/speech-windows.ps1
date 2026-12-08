$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
[Console]::InputEncoding = New-Object Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Speech
$inputData = [Console]::In.ReadToEnd() | ConvertFrom-Json
if ($inputData.kind -eq 'speak') {
    $synth = [System.Speech.Synthesis.SpeechSynthesizer]::new()
    $stream = [IO.MemoryStream]::new()
    try {
        $format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000,
            [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
            [System.Speech.AudioFormat.AudioChannel]::Mono)
        $synth.SetOutputToAudioStream($stream, $format)
        $synth.Speak([string]$inputData.text)
        $samples = $stream.ToArray()
        $wave = [IO.MemoryStream]::new()
        $writer = [IO.BinaryWriter]::new($wave)
        try {
            $writer.Write([Text.Encoding]::ASCII.GetBytes('RIFF'))
            $writer.Write([int]($samples.Length + 36))
            $writer.Write([Text.Encoding]::ASCII.GetBytes('WAVEfmt '))
            $writer.Write([int]16)
            $writer.Write([int16]1)
            $writer.Write([int16]1)
            $writer.Write([int]16000)
            $writer.Write([int]32000)
            $writer.Write([int16]2)
            $writer.Write([int16]16)
            $writer.Write([Text.Encoding]::ASCII.GetBytes('data'))
            $writer.Write([int]$samples.Length)
            $writer.Write([byte[]]$samples)
            [Convert]::ToBase64String($wave.ToArray())
        } finally {
            $writer.Dispose()
            $wave.Dispose()
        }
    } finally {
        $synth.Dispose()
        $stream.Dispose()
    }
} elseif ($inputData.kind -eq 'recognize') {
    $audio = [IO.MemoryStream]::new([Convert]::FromBase64String([string]$inputData.audio))
    $culture = [Globalization.CultureInfo]::GetCultureInfo('en-US')
    $speechEngine = [System.Speech.Recognition.SpeechRecognitionEngine]::new($culture)
    try {
        $speechEngine.LoadGrammar([System.Speech.Recognition.DictationGrammar]::new())
        $speechEngine.SetInputToWaveStream($audio)
        $speechEngine.InitialSilenceTimeout = [TimeSpan]::FromSeconds(4)
        $speechEngine.EndSilenceTimeout = [TimeSpan]::FromMilliseconds(500)
        $result = $speechEngine.Recognize([TimeSpan]::FromSeconds(5))
        if ($result) { @{text=$result.Text;confidence=$result.Confidence} | ConvertTo-Json -Compress }
        else { '{"text":"","confidence":0}' }
    } finally {
        $speechEngine.Dispose()
        $audio.Dispose()
    }
} else {
    throw 'Unsupported speech request.'
}
