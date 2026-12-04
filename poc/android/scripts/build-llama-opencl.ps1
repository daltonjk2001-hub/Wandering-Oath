param([string]$ToolchainImage = "ghcr.io/snapdragon-toolchain/arm64-android:v0.3")

$ErrorActionPreference = "Stop"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$CppRoot = Join-Path $ProjectRoot "llama-opencl-poc/src/main/cpp"
$ThirdParty = Join-Path $CppRoot "third_party"
$LlamaSource = Join-Path $ThirdParty "llama.cpp"
$PinnedCommit = "59b716523f1ba73be12a9f0f51eb4c072b7fa523"

if (-not (Test-Path $LlamaSource)) {
    New-Item -ItemType Directory -Force -Path $ThirdParty | Out-Null
    git clone https://github.com/ggml-org/llama.cpp.git $LlamaSource
}
git -C $LlamaSource fetch origin $PinnedCommit
git -C $LlamaSource checkout --detach $PinnedCommit

$ContainerCommand = @'
set -euo pipefail
test -n "$ANDROID_NDK_ROOT"
export OPENCL_SDK_ROOT="$ANDROID_NDK_ROOT/toolchains/llvm/prebuilt/linux-x86_64/sysroot/usr"
test -f "$OPENCL_SDK_ROOT/include/CL/cl.h"
test -f "$OPENCL_SDK_ROOT/lib/aarch64-linux-android/libOpenCL.so"
cmake -S /workspace/llama-opencl-poc/src/main/cpp -B /workspace/llama-opencl-poc/src/main/cpp/build-opencl -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_TOOLCHAIN_FILE="$ANDROID_NDK_ROOT/build/cmake/android.toolchain.cmake" -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-34 -DCMAKE_PREFIX_PATH="$OPENCL_SDK_ROOT" -DOpenCL_INCLUDE_DIR="$OPENCL_SDK_ROOT/include" -DOpenCL_LIBRARY="$OPENCL_SDK_ROOT/lib/aarch64-linux-android/libOpenCL.so" -DGGML_CPU_ARM_ARCH=armv8.5-a+fp16+i8mm -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DGGML_OPENCL=ON -DGGML_OPENCL_USE_ADRENO_KERNELS=ON -DGGML_OPENCL_USE_ADRENO_BIN_KERNELS=OFF -DGGML_CPU_KLEIDIAI=OFF -DGGML_OPENMP=OFF -DGGML_LLAMAFILE=OFF -DLLAMA_OPENSSL=OFF -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF -DLLAMA_BUILD_SERVER=OFF -DLLAMA_BUILD_COMMON=OFF
cmake --build /workspace/llama-opencl-poc/src/main/cpp/build-opencl --target llama_poc --parallel
mkdir -p /workspace/llama-opencl-poc/src/main/jniLibs/arm64-v8a
cp /workspace/llama-opencl-poc/src/main/cpp/build-opencl/libllama_poc.so /workspace/llama-opencl-poc/src/main/jniLibs/arm64-v8a/libllama_poc.so
'@

docker run --rm --platform linux/amd64 -v "${ProjectRoot}:/workspace" -w /workspace $ToolchainImage bash -lc $ContainerCommand

if (-not (Test-Path (Join-Path $ProjectRoot "llama-opencl-poc/src/main/jniLibs/arm64-v8a/libllama_poc.so"))) {
    throw "OpenCL JNI library was not produced. Inspect the Snapdragon toolchain/OpenCL SDK output."
}
Write-Host "OpenCL JNI library built. A physical-device run is still required to verify the Adreno driver."
