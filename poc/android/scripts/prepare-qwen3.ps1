param([string]$LlamaSource = "")

$ErrorActionPreference = "Stop"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
if ([string]::IsNullOrWhiteSpace($LlamaSource)) {
    $LlamaSource = Join-Path $ProjectRoot "llama-opencl-poc/src/main/cpp/third_party/llama.cpp"
}
if (-not (Test-Path (Join-Path $LlamaSource "convert_hf_to_gguf.py"))) {
    throw "Pinned llama.cpp source not found. Run build-llama-opencl.ps1 first."
}

$ModelDir = Join-Path $ProjectRoot "models/Qwen3-1.7B"
$F16File = Join-Path $ProjectRoot "models/Qwen3-1.7B-f16.gguf"
$Q4File = Join-Path $ProjectRoot "models/qwen3-1.7b-q4_0.gguf"
New-Item -ItemType Directory -Force -Path (Split-Path $ModelDir) | Out-Null

python -m pip install --upgrade huggingface_hub
hf download Qwen/Qwen3-1.7B --local-dir $ModelDir
python -m pip install -r (Join-Path $LlamaSource "requirements/requirements-convert_hf_to_gguf.txt")
python (Join-Path $LlamaSource "convert_hf_to_gguf.py") $ModelDir --outfile $F16File --outtype f16

$QuantizerCandidates = @(
    (Join-Path $LlamaSource "build/bin/Release/llama-quantize.exe"),
    (Join-Path $LlamaSource "build/bin/llama-quantize.exe"),
    (Join-Path $LlamaSource "build-host/bin/Release/llama-quantize.exe")
)
$Quantizer = $QuantizerCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $Quantizer) {
    $HostBuild = Join-Path $LlamaSource "build-host"
    cmake -S $LlamaSource -B $HostBuild -DCMAKE_BUILD_TYPE=Release -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF
    cmake --build $HostBuild --config Release --target llama-quantize --parallel
    $QuantizerCandidates = @(
        (Join-Path $HostBuild "bin/Release/llama-quantize.exe"),
        (Join-Path $HostBuild "bin/llama-quantize.exe")
    )
    $Quantizer = $QuantizerCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $Quantizer) { throw "llama-quantize executable not found after build." }

& $Quantizer $F16File $Q4File Q4_0
if ($LASTEXITCODE -ne 0) { throw "Q4_0 quantization failed." }
Get-FileHash -Algorithm SHA256 $Q4File | Format-List
Write-Host "Import $Q4File into the llama.cpp POC app."
