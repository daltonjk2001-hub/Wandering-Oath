# Wandering Oath — disposable Android inference POCs

**Status:** source harnesses only; not production runtime integrations and not yet device-verified.  
**Target reference device:** Samsung Galaxy S24 Ultra, Snapdragon 8 Gen 3 for Galaxy, 12 GB RAM (user-reported).  
**Scope:** compare LiteRT-LM and llama.cpp/OpenCL without touching the live browser application or campaign state.

## Contents

- litertlm-poc: Kotlin LiteRT-LM app for Gemma 3 1B IT and Gemma 3n E2B IT, with CPU/GPU backend selection.
- llama-opencl-poc: JNI llama.cpp app for Qwen3 1.7B GGUF, with CPU baseline and explicit Adreno OpenCL selection.
- shared/benchmark-prompts.json: identical eight-prompt RPG evaluation set used by both apps.
- scripts/build-llama-opencl.ps1: fetches a pinned llama.cpp revision and builds the Android OpenCL JNI library in Qualcomm's Android toolchain container.
- scripts/prepare-qwen3.ps1: downloads the official Qwen3-1.7B checkpoint and converts/quantizes it to Q4_0 GGUF.
- .github/workflows/android-poc.yml: dedicated debug-APK build workflow.

Neither app connects to Wandering Oath's Director, command service, reducer, RNG, persistence, save files, or production browser code. There are no tools exposed to either model. No model or runtime is required by the game.

## Build prerequisites

- Android Studio with Android SDK Platform 36, Java 17, and Gradle 8.13.
- Kotlin 2.3+ (required by LiteRT-LM 0.18.1 metadata).
- Windows 11 PowerShell, Git and Docker Desktop with Linux containers for the OpenCL native build.
- Qualcomm Snapdragon Android toolchain image ghcr.io/snapdragon-toolchain/arm64-android:v0.3; it provides Android NDK, OpenCL SDK and CMake tooling.
- The llama.cpp APK targets Android API 34 or newer. At least 8 GB free working storage is recommended before downloading Gemma 3n E2B. Its model file is roughly 3.66 GB, and importing it creates an app-specific copy.

## Build the apps

From this directory:

~~~powershell
gradle :litertlm-poc:assembleDebug
.\scripts\build-llama-opencl.ps1
gradle :llama-opencl-poc:assembleDebug
~~~

The llama.cpp script pins upstream source to commit 59b716523f1ba73be12a9f0f51eb4c072b7fa523 (2026-12-03). It compiles the OpenCL backend into the JNI library, uses the container OpenCL SDK via OPENCL_SDK_ROOT, and targets Android API 34+. CPU inference is selected at runtime with zero GPU layers; OpenCL is selected explicitly and fails visibly if no OpenCL device is registered. The app does not silently fall back to CPU when OpenCL is selected.

If the Docker build cannot locate OpenCL headers or the OpenCL loader in the Snapdragon container, stop and inspect the container SDK environment rather than substituting an arbitrary host OpenCL library. The OpenCL build has not yet been executed in this repository session.

## Model files — user downloads only

The apps do not download models and do not include weights in their APKs. Download each model yourself after reviewing and accepting the relevant terms, then import it from the app's file picker.

### LiteRT-LM models

1. Gemma 3 1B IT
   - Repository: https://huggingface.co/litert-community/Gemma3-1B-IT
   - File: Gemma3-1B-IT_multi-prefill-seq_q4_ekv4096.litertlm (about 584 MB)
2. Gemma 3n E2B IT
   - Repository: https://huggingface.co/google/gemma-3n-E2B-it-litert-lm
   - File: gemma-3n-E2B-it-int4.litertlm (about 3.66 GB)
3. Both are gated by Google's Gemma terms. Accept those terms on Hugging Face before downloading. The app does not bypass gating or redistribute either model.

LiteRT-LM dependency is pinned to com.google.ai.edge.litertlm:litertlm-android:0.18.1. The engine is initialized off the UI thread and owned by one single-thread executor. The GPU manifest declares optional libvndksupport.so and libOpenCL.so. Models are imported into app-specific storage and are not bundled in the APK.

### llama.cpp model

- Official checkpoint: https://huggingface.co/Qwen/Qwen3-1.7B
- Model license: Apache-2.0; verify the exact repository license and notices at download time.
- The preparation script converts the official checkpoint to F16 GGUF and quantizes it to Q4_0 with the pinned llama.cpp toolchain.
- Output: models/qwen3-1.7b-q4_0.gguf.
- Import this GGUF into the llama.cpp POC. The app checks the GGUF magic and records SHA-256.

The Qwen3 prompt uses its message markers and appends /no_think for the non-thinking comparison path. Sampling is held constant at top-k 20, top-p 0.8 and temperature 0.7. This is a disposable benchmark configuration, not the final Director prompt or sampling policy.

## Running comparable tests

1. Install both debug APKs on the same S24 Ultra and keep power mode, battery range, ambient conditions and network state consistent.
2. Import the models. Record each model hash and available storage before/after import.
3. Run five cold-load trials for each model/backend.
4. Run twenty warm trials using the shared prompt file.
5. Run the optional 30-minute soak. Watch Android thermal status and stop if the phone becomes unstable or memory pressure appears.
6. For llama.cpp, repeat the same run with CPU and OpenCL selected. Verify the backend string says OpenCL/Adreno; a successful response alone does not prove GPU use.
7. Export app-private JSONL result files using Android Studio Device Explorer or adb run-as and compare quality, TTFT, elapsed time, token throughput where available, PSS, battery and thermal status.

LiteRT-LM's Kotlin streaming API exposes message chunks, not a stable token-count metric in this harness; it records time-to-first-chunk, elapsed time, output characters and stream-event count. Do not label those values tokens/second. llama.cpp records exact prompt/generated token counts and tokens/second. Use output quality and elapsed time as common measures; do not equate stream chunks or characters with tokens.

## Safety and limits

- The apps are local-only and declare no Internet permission. Model acquisition is a separate user action.
- The apps do not expose tools, campaign commands, RNG, save storage, reducer access or filesystem/network capabilities to the model.
- The llama.cpp POC uses a fixed 2K or 4K context and a 128-token output cap; it is not a long-context performance claim.
- Gemma 3n E2B may exceed the phone's comfortable memory budget. Load it only after closing other apps and stop if Android reports memory pressure, the app is killed, or the device becomes unstable.
- PSS is an app-process snapshot, not a full system memory profile.
- No automatic hosted fallback exists.
- These are research harnesses, not the final PWA/native integration architecture. No release runtime, model, tokenizer, hardware minimum or supported-device profile is selected by this code.

## Current verification status

The source has been committed to the Stage 38 working branch. It has not yet been compiled with Android Gradle, executed on an emulator, installed on the S24 Ultra, or run against either model. The native OpenCL build and model conversion still require the stated local toolchains and user-downloaded model artifacts. Stage 38 remains NOT PASSED.
