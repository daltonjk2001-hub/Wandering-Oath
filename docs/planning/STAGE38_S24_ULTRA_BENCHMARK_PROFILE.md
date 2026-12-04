# Stage 38 — Samsung Galaxy S24 Ultra Mobile AI Benchmark Profile

**Profile ID:** `android-s24-ultra-sd8g3g-12gb-v1`  
**Status:** PLANNED REFERENCE DEVICE — NOT YET BENCHMARKED  
**Recorded:** 2026-12-04  
**Stage:** 38 — Owned Local Language Model and Narrative Engine  
**Working PR:** #18 (draft, unmerged)

## 1. Purpose and evidence boundary

This profile makes one user-confirmed physical device the first repeatable Android inference target for Stage 38. It is a benchmark specification, not evidence that a model already runs on the device and not a published minimum-hardware promise.

Device details below are user-reported. They must be rechecked from the device and captured with benchmark artifacts before a result is considered reproducible.

## 2. Reference device

| Field | Current profile value | Evidence / qualification |
|---|---|---|
| Device | Samsung Galaxy S24 Ultra | User-reported; exact regional SKU not yet recorded |
| SoC | Qualcomm Snapdragon 8 Gen 3 for Galaxy | Device-family specification; capture exact build/device identifier |
| RAM | 12 GB total | User-reported |
| Available RAM at report time | Approximately 6.6 GB | User-reported snapshot; dynamic, not a guaranteed runtime budget |
| Software skin | One UI 9.0 | User-reported; verify exact installed version in device settings |
| Android version / API level | Android 17 (user-reported); API level not independently recorded | Confirm API level from device/software diagnostics when setting up the benchmark |
| Build number / security patch | Not requested yet | Optional for initial planning; record when running reproducible device benchmarks because firmware/driver revisions can affect results |
| Runtime / driver versions | Not yet selected | Record exact runtime, GPU driver and NPU/AI runtime versions for each test |

Android 17 and One UI 9.0 are recorded as user-reported software details. The Android API level, regional chipset SKU, available accelerator APIs, and vendor runtime support still need technical verification before selecting a runtime. The exact runtime path is an experiment: CPU is the baseline; Adreno GPU and Hexagon/NPU paths are tested only where a supported runtime, model format, driver and device API are verified.

## 3. Model candidate matrix

The first comparison uses the same task/evaluation set and comparable 4-bit quantization where the candidate architecture/runtime supports it.

| Candidate | Role in experiment | Decision rule |
|---|---|---|
| 1B, 4-bit | Lightweight baseline | Establish quality, speed and memory floor |
| 2B, 4-bit | Primary candidate | Compare against the project’s quality and latency requirements |
| 3B, 4-bit | Primary candidate | Preferred upper end of the initial mobile target if it meets all budgets |
| 4B, 4-bit | Stress / stretch candidate | Retain only if sustained memory, thermal, latency and quality results justify it |
| 7B–8B | Out of initial target | Do not use as a release target for this device until new evidence justifies a separate study |

These are parameter-count experiments, not selected model families or approved checkpoints. Model weights, tokenizer, license, runtime compatibility and redistribution rights remain separate gates. No model family, base checkpoint, tokenizer or inference SDK is selected by this profile.

## 4. Initial context and generation configurations

Run each candidate at both **2,048-token** and **4,096-token** context settings when supported. Record the actual configured context, prompt token count, generated token count, KV-cache settings, batch size, sampling parameters and maximum output length. Begin with single-request, batch-size-one inference because it matches the first mobile gameplay path.

Use identical prompts and deterministic evaluation settings where supported. Do not compare candidate quality using different prompt/context budgets without recording the difference. Test cold load and warm inference separately.

## 5. Resource and performance measurements

Every run must capture:

- Model package size, download size, on-disk installed size, tokenizer size and runtime version.
- Cold model load duration, warm-up duration and unload/reload behavior.
- Time to first token (TTFT), total response latency, prompt processing rate and generation tokens/second; report median and p95 over repeated trials.
- Peak process memory (prefer Android PSS and native heap where available), system available memory before/during/after, and memory after unload.
- CPU/GPU/NPU utilization and accelerator selection/fallback, where observable.
- Device temperature/thermal status and throughput degradation during a sustained 30-minute mixed workload.
- Battery level before/after and energy/battery drain over a fixed-duration workload; state screen brightness, network state and power mode.
- Crash, out-of-memory, Android process-kill, timeout, cancellation and invalid-output counts.
- Output quality, grounding, schema validity, safety and prompt-injection evaluation results using the same frozen test corpus.

Report raw samples, summary statistics, device/build metadata, exact package hashes, scripts, commands and logs. A single successful response is not a benchmark.

## 6. Provisional experiment budgets (not release guarantees)

These are initial engineering guardrails to keep experiments conservative on a 12 GB phone with a reported 6.6 GB free snapshot. They are not a claim that the operating system reserves or guarantees a fixed amount of memory.

- Prefer a measured peak inference-process PSS at or below **3.5 GB** for the first Recommended-profile candidate.
- Treat **4.5 GB peak inference-process PSS** as a provisional stop-and-investigate threshold; stop the run if Android reports severe memory pressure, kills the process, or the device becomes unstable, regardless of the numeric reading.
- Keep at least **2 GB system-available memory** during the normal test path where the platform exposes a meaningful reading; record low-memory events rather than hiding them.
- Do not make a candidate eligible solely by fitting in RAM. It must also pass sustained thermal, battery, latency, quality, safety and fallback tests.
- Do not advertise a response-speed threshold or battery-life promise until the workload, measurement method and repeatability are defined from actual device results.

Memory counters are not interchangeable: process PSS, native heap, graphics allocations, shared accelerator memory and Android “available RAM” must be reported separately where possible. If a counter is unavailable, mark it unavailable rather than estimating it.

## 7. Test protocol

1. Record device model, Android version/API level, One UI version, storage free space, battery health/status, power mode, and runtime/driver versions. Record build number and security patch as reproducibility metadata when collecting formal benchmark results; they are not prerequisites for planning.
2. Reboot or document uptime; allow the device to settle. Record background apps and available memory immediately before the run.
3. Verify package and tokenizer hashes before loading; disable network access during inference after package installation to prove no hosted fallback.
4. Run at least 5 cold-load trials and 20 warm single-turn trials per candidate/context configuration.
5. Run a 30-minute sustained mixed workload with representative dialogue, intent interpretation and grounded narrative tasks. Record thermal state and performance at regular intervals.
6. Exercise cancellation, timeout, low-memory, corrupt-package, unsupported-runtime and malformed-output paths. Verify that each path returns safely to the native Director without losing player input or changing campaign state.
7. Repeat the benchmark on battery and while charging as separate conditions; do not combine the measurements.
8. Export raw results and a signed/hashed report bundle; rerun any result with missing metadata or inconsistent measurements.

## 8. Director integration and authority checks

The model remains a language/proposal component only. It receives the approved `model-visible-director.v1` context projection and returns a bounded response validated by the existing Stage 34 Director contract. It receives no campaign reducer, command service, storage, RNG, filesystem, network or privileged tool surface.

The benchmark must verify:
- no model call is required for core solo play;
- model output cannot mutate canonical campaign state or roll dice;
- fabricated entity/trait IDs, hidden facts, unknown fields and stale responses are rejected;
- cancellation, timeout, memory failure, unsupported runtime and invalid output preserve state and trigger deterministic fallback;
- network is not used for inference and no hosted provider fallback occurs.

## 9. Acceptance and reporting

The S24 Ultra becomes a measured **Recommended-tier reference candidate** only after repeatable evidence demonstrates acceptable quality, safety, latency, memory, thermal behavior, battery use and fallback reliability. Until then, it is a planned benchmark device, not a certified profile.

The report must include:
- profile ID and test date;
- exact hardware/software/runtime inventory;
- model/tokenizer/quantization/package hashes and rights status;
- complete configuration and raw measurements;
- median/p95 results and trial counts;
- thermal/battery conditions;
- quality/safety/fallback outcomes;
- limitations, failures and reproducibility instructions.

A pass on this one handset does not establish support for all Snapdragon 8 Gen 3 phones or all Android devices. Basic / Recommended / High profile definitions still require representative physical-device coverage.

## 10. Current status and next evidence

**Not yet performed:** no candidate model has been selected or installed; no inference runtime/accelerator path has been verified; no S24 Ultra benchmark, thermal run, battery test, model quality test or fallback end-to-end test has been run. The reported 6.6 GB free-memory value is a point-in-time user observation, not benchmark evidence.

**Immediate next evidence:** verify the Android API level and current free-memory baseline when preparing the test run; then select rights-compatible candidate artifacts and a verified local runtime for controlled comparison. Capture build number/security patch in the benchmark report for reproducibility, not to re-identify the handset.


## 11. External runtime/model feasibility research (2026-12-04)

The separate [Stage 38 Runtime and Model Candidate Feasibility Review](STAGE38_RUNTIME_MODEL_FEASIBILITY_REVIEW.md) now records the research shortlist:

- LiteRT-LM Kotlin is the first Android POC because Google publishes S24 Ultra results for Gemma 3n E2B/E4B, Gemma3-1B and Phi-4-mini.
- llama.cpp with OpenCL/Adreno is the co-primary POC because upstream documents Android support on Snapdragon 8 Gen 3 / Adreno 750 and supports GGUF.
- ExecuTorch/QNN remains exploratory; its SM8650 target example is not the same as verified physical-device execution on this handset.
- Qwen3 1.7B (Apache-2.0) is the first rights-friendly fine-tuning candidate to test through a controlled GGUF conversion; Gemma 3n E2B and Gemma3-1B are useful S24-specific comparators but carry Gemma terms that require separate review.

These rankings only define experiment order. No model/runtime has been selected, installed or benchmarked on this device. Published vendor benchmarks do not replace the repeatable test protocol in this profile.


## 12. Android harness implementation

The two throwaway Android apps and their shared RPG prompt suite are now under `poc/android/`. The LiteRT-LM app tests Gemma 3 1B IT and Gemma 3n E2B IT; the llama.cpp app tests Qwen3 1.7B Q4_0 GGUF with CPU and explicit Adreno OpenCL selection. Both record model hashes, load times, inference timings, process PSS snapshots, battery and thermal status. llama.cpp also records exact prompt/generated token counts and tokens/second.

This adds test instrumentation and reproducible app source, not benchmark results. Neither app has been built or run on this handset yet. The Android build workflow must pass before installing APKs; physical-device evidence is still required for any compatibility or performance claim.
