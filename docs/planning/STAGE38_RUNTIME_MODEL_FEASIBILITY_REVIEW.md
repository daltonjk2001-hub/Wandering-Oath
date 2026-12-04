# Stage 38 — Local Inference Runtime and Model Candidate Feasibility Review

**Status:** RESEARCH SHORTLIST — NO RUNTIME OR MODEL SELECTED  
**Research snapshot:** 2026-12-04  
**Target device:** Samsung Galaxy S24 Ultra, Snapdragon 8 Gen 3 for Galaxy, 12 GB RAM (user-reported; see the [device benchmark profile](STAGE38_S24_ULTRA_BENCHMARK_PROFILE.md))  
**Controlling authority:** Wandering Oath Detailed Master Plan v3.0, Stage 38  
**Working PR:** #18 (draft, unmerged)

## 1. Decision summary

The first Android proof-of-concept should compare two runtime paths:

1. **LiteRT-LM (Kotlin API)** — best first candidate for a device-specific Android baseline because Google publishes S24 Ultra measurements for Gemma 3n E2B/E4B, Gemma 3 1B and Phi-4-mini. The Kotlin API is documented as stable. This is a native Android integration path, not a drop-in browser/PWA runtime.
2. **llama.cpp with the OpenCL Adreno backend** — best portable GGUF experiment because the upstream backend explicitly lists Android on Snapdragon 8 Gen 3 and Adreno 750. It offers a direct path to test project-converted GGUF models and a CPU baseline/fallback.

Keep **ExecuTorch + Qualcomm QNN** as an exploratory NPU path. Its Qualcomm backend exposes SM8650 as a target in its example, but the Android tutorial's stated verified devices are SM8550 and SM8450; it does not establish an S24 Ultra result. Do not assume GenieX/Qualcomm NPU support on this handset: its current Android platform list names Snapdragon 8 Elite, not Snapdragon 8 Gen 3.

No runtime is approved for production. The browser-first PWA constraint means an Android native bridge/wrapper and a desktop/browser runtime strategy still need explicit architecture and integration tests. Do not make a native-only Android runtime a mandatory dependency for desktop/PWA play.

## 2. Runtime comparison

| Runtime path | S24 Ultra evidence | Strengths | Constraints / risks | Disposition |
|---|---|---|---|---|
| LiteRT-LM Kotlin | Google publishes S24 Ultra results for Gemma 3n E2B/E4B, Gemma3-1B and Phi-4-mini | Stable Kotlin API; Android CPU/GPU support; supported model families include Gemma, Phi and Qwen; constrained tool-use support | Native Android integration; model artifact format differs from GGUF; official S24 figures do not certify this user's Android 17 / One UI 9.0 build or our own fine-tuned artifact | **First Android POC** |
| llama.cpp + OpenCL (Adreno) | Upstream docs list Android / Snapdragon 8 Gen 3 and Adreno 750 support | GGUF ecosystem; can convert and quantize our own checkpoint; CPU and Adreno paths; explicit SD8G3 backend support | Must build/package native Android libraries and validate GPU driver/kernel behavior; upstream support is not a measured result on this exact handset/build | **Co-primary POC** |
| ExecuTorch + Qualcomm QNN | QNN backend supports Qualcomm SoCs and documents SM8650 in its target example; Android tutorial says verified devices are SM8550 and SM8450 | Potential Hexagon NPU and Adreno GPU delegation; PyTorch export/quantization workflow | Exact S24 Ultra physical-device validation not shown in cited tutorial; AOT compilation, QNN SDK and operator partitioning increase integration burden | **Exploratory NPU spike only** |
| MLC LLM | Project lists Android OpenCL on Adreno | Cross-platform ML compilation; Android GPU path | Requires model compilation for target; adds a second compiler/runtime stack beside llama.cpp without current device-specific advantage | Defer unless llama.cpp results are inadequate |
| Qualcomm GenieX | Current docs list Snapdragon 8 Elite for Android, not Snapdragon 8 Gen 3 | Qualcomm SDK abstraction over llama.cpp and QNN; Android SDK | Developer preview; listed Android target does not include SD8G3 | Do not select for S24 Ultra POC |

### Runtime interpretation

- The strongest verified accelerator evidence for the target SoC is **Adreno OpenCL through llama.cpp**.
- The strongest ready-made model/device benchmark evidence is **LiteRT-LM on S24 Ultra**.
- QNN is worth revisiting because the ExecuTorch Qualcomm backend includes an SM8650 target identifier, but a target enum/example is not proof that the S24 Ultra's firmware, QNN SDK, driver and model graph all execute correctly.
- The phone's Hexagon NPU must not be assumed available merely because the SoC contains one. Runtime, SDK, model graph, quantization and device support must all line up.
- For the PWA, the runtime boundary must remain abstract. Native Android inference can be an optional local accelerator behind the existing model adapter; the app must retain a tested no-model deterministic path.

## 3. Model candidate shortlist

All candidates below are experiments, not product selections. Model-file size is storage size, not process PSS or total runtime memory. Google’s published tokens/second are vendor benchmark results and must be rerun using our own prompt set, current device software and sustained-load protocol.

| Candidate | License / rights posture | Published device evidence | Fit and experiment role |
|---|---|---|---|
| **Gemma 3n E2B IT (LiteRT-LM)** | Gemma terms, not Apache/MIT; requires explicit review of usage terms, redistribution and fine-tuned derivative obligations | S24 Ultra: 110.5 tok/s prefill + 16.1 tok/s decode CPU; 816.4 prefill + 15.6 decode GPU. Int4 weights / float activations. Google notes cached model and performance governor conditions | Best direct S24 quality/performance reference; first LiteRT POC. 2.965 GB artifact listed in Google’s model table. Test whether its effective footprint and quality meet our limits |
| **Gemma 3 1B IT (LiteRT-LM)** | Gemma terms; same legal review required | S24 Ultra: 177 prefill / 33 decode CPU; 1,191 prefill / 24 decode GPU; 1,005 MB artifact in Google’s table | Lightweight speed/memory baseline; likely useful as a Basic-tier experiment, but task quality may be insufficient |
| **Qwen3 1.7B** | Apache-2.0 model card | No direct S24 Ultra benchmark found in the reviewed official LiteRT-LM table | Strong candidate for project-controlled fine-tuning because of the clear Apache-2.0 model license. Test official checkpoint converted by our pipeline to GGUF Q4_0 on llama.cpp/OpenCL; also CPU baseline. Do not treat a community GGUF conversion as our canonical artifact |
| **Qwen3 0.6B** | Apache-2.0 model card | LiteRT-LM lists it with a Vivo X300 Pro benchmark, not S24 Ultra | Small-model baseline for intent extraction / short structured proposals; verify Qwen3 chat template, grammar/schema behavior and quality on our RPG tasks |
| **Qwen2.5 0.5B** | Apache-2.0 model family; verify exact checkpoint files and notices before use | LiteRT-LM table lists S24 Ultra at 251 prefill / 30 decode CPU; no GPU decode result shown | Very small on-device baseline with direct S24 evidence; older generation than Qwen3, so use mainly as a speed/size floor |
| **Phi-4-mini-instruct** | MIT model license | S24 Ultra: 67 prefill / 7 decode CPU; 314 prefill / 10 decode GPU; 3,906 MB artifact in Google’s table | Useful quality/stress comparator, but artifact and decode results make it a poor first Recommended target under our provisional budgets |
| **Gemma 3n E4B IT** | Gemma terms; legal review required | S24 Ultra: 74 prefill / 9 decode CPU; 548 prefill / 9 decode GPU; 4,235 MB artifact in Google’s table | Upper-bound/stress candidate; likely too costly for the initial Recommended profile unless measured quality advantage is substantial |

### Candidate ranking for the first experiment

1. **Qwen3 1.7B** — first rights-friendly project fine-tuning candidate to test through llama.cpp, subject to end-to-end compatibility and evaluation.
2. **Gemma 3n E2B IT** — strongest S24-specific runtime/performance comparator through LiteRT-LM, subject to Gemma license review; not automatically eligible for distribution or derivative training.
3. **Gemma3 1B IT** — small-device baseline on LiteRT-LM.
4. **Qwen3 0.6B / Qwen2.5 0.5B** — compact baseline candidates.
5. **Phi-4-mini / Gemma 3n E4B** — stress comparators, not initial release targets.

This ranking is for experiment order only. It is not a release recommendation or a final choice of base checkpoint.

## 4. Rights and ownership implications

The Master Plan requires project-controlled weights and a documented training/fine-tuning pipeline. A third-party base model may be a starting point only if its exact license permits the intended use, modification, local distribution and derivative weights.

- **Qwen3 1.7B:** model card declares Apache-2.0. This is the cleanest initial candidate among the reviewed model families for a project-controlled fine-tune, subject to checking the exact repository files, tokenizer, notices and any bundled components.
- **Phi-4-mini-instruct:** model card declares MIT. The exact model license file must be retained with any redistributed artifact. Its measured S24 size/speed makes it a comparison candidate rather than the first mobile target.
- **Gemma 3 / 3n:** model cards declare the Gemma license and require users to accept Google's usage terms to access files. Do not label this OSI-permissive or assume that Apache/MIT redistribution rules apply. Legal review must cover fine-tuning, distribution, derivatives and any required notices/terms before inclusion in a release or training lineage.
- **Community GGUF/LiteRT conversions:** treat each repository as a separate provenance record. Prefer downloading the canonical upstream checkpoint and producing our own conversion/quantization with recorded code, parameters and hashes. If a third-party conversion is used for a time-boxed experiment, record its author, source URL, exact revision, license and hash and do not silently promote it to the canonical owned artifact.

The model-weight license does not automatically clear the tokenizer, runtime, quantization kernels, training data or benchmark dataset. Each remains a separate provenance and notice obligation.

## 5. Proposed controlled experiment

### Phase A — runtime smoke test

- Build a minimal Android-only harness using LiteRT-LM Kotlin and a separate llama.cpp OpenCL build.
- Run the published S24-capable LiteRT artifacts first: Gemma3-1B and Gemma3n-E2B. Verify package hash, model load, one prompt, cancellation, unload and airplane-mode operation.
- Run llama.cpp CPU first, then OpenCL/Adreno. Confirm the backend is actually selected; record fallback rather than inferring it from successful output.
- Record Android API level, One UI/build/security patch, exact device SKU, GPU driver, runtime/SDK versions and free storage. The current profile's Android 17 and One UI 9.0 are user-reported; API level and build are not independently verified.
- Do not benchmark the two runtimes using different prompts, context lengths, output caps or sampling settings.

### Phase B — model comparison

Use the same frozen RPG-specific suite for every candidate:

- ambiguous and multi-step player-intent interpretation;
- scene narration grounded only in authorized scene facts;
- NPC dialogue and voice consistency;
- concise state summaries using only supplied facts;
- structured proposal generation with valid IDs and strict schema;
- rejection of hidden-fact requests, false roll claims and fabricated rewards;
- direct/indirect prompt injection in player text, rumors, journals and quoted documents.

Begin with 2K and 4K contexts, batch size one, bounded output, at least five cold-load and twenty warm trials, then a 30-minute mixed workload. Compare quality and safety alongside latency, memory, thermals and battery; never optimize tokens/second in isolation.

### Phase C — decision gate

- Keep the provisional S24 profile target of <=3.5 GB peak inference-process PSS for a Recommended candidate as a preference, not a release guarantee.
- Stop and investigate at 4.5 GB PSS, Android low-memory warnings, process kills or device instability.
- Require deterministic fallback on missing runtime/model, corrupt package, cancellation, timeout, malformed output, stale response and memory pressure.
- Require offline inference after model installation, with network disabled during the test.
- A candidate must pass rights, quality, safety, grounding, latency, memory, sustained thermal, battery and integration gates before selection.

## 6. Recommended next engineering action

Implement **two throwaway proof-of-concept harnesses**, not production dependencies:

1. LiteRT-LM Kotlin: Gemma3-1B and Gemma3n-E2B, to reproduce the published S24 Ultra path.
2. llama.cpp Android/OpenCL: Qwen3-1.7B converted from the official checkpoint to Q4_0 by a pinned, reproducible conversion process; include CPU baseline.

Use Qwen3-0.6B as a compact secondary comparison. Do not start QNN/ExecuTorch integration until the OpenCL/LiteRT results show a reason to pursue NPU-specific performance. Do not start model training until the exact base-model and tokenizer rights have been reviewed and the training corpus is approved.

## 7. What this review does not prove

- No runtime has been installed or executed on the user's phone by this review.
- Google's S24 Ultra benchmark values are external reference measurements, not measurements from the user's specific Android 17 / One UI 9.0 build.
- No model has been fine-tuned, trained, selected, signed or packaged by Wandering Oath.
- No S24 Ultra thermal, battery, memory-PSS, latency or RPG-quality test has been run.
- No NPU path is certified on this device.
- Stage 38 remains **NOT PASSED** and Stage 39 remains blocked.

## 8. Source register

All links below were reviewed on 2026-12-04. Device/model benchmarks are reported as published by the source, not independently reproduced.

1. Google AI Edge, [LiteRT-LM overview and supported-model benchmark table](https://developers.google.com/edge/litert-lm/overview) — model families, API status, Android backend coverage, and S24 Ultra measurements for Gemma 3n, Gemma3-1B, Phi-4-mini and Qwen baselines.
2. Google, [Gemma 3n LiteRT-LM model card](https://huggingface.co/google/gemma-3n-E2B-it-litert-lm) — S24 Ultra benchmark methodology, int4 quantization, context and Gemma terms.
3. ggml-org, [llama.cpp OpenCL backend documentation](https://github.com/ggml-org/llama.cpp/blob/master/docs/backend/OPENCL.md) — explicit Android Snapdragon 8 Gen 3 / Adreno 750 support and quantization support.
4. PyTorch, [ExecuTorch Qualcomm AI Engine backend](https://docs.pytorch.org/executorch/stable/android-qualcomm.html) — QNN/HTP and Adreno delegation, SM8650 target example, and the tutorial's SM8550/SM8450 verification scope.
5. MLC, [MLC-LLM repository](https://github.com/mlc-ai/mlc-llm) — Android OpenCL support on Adreno.
6. Qualcomm, [GenieX documentation](https://qualcomm.github.io/GenieX/) — developer-preview runtime and currently listed Android Snapdragon platform scope.
7. Qwen, [Qwen3-1.7B model card](https://huggingface.co/Qwen/Qwen3-1.7B) — Apache-2.0 license and upstream checkpoint identity.
8. Qwen, [Qwen3-4B model card](https://huggingface.co/Qwen/Qwen3-4B) — Apache-2.0 license and larger comparison candidate.
9. Microsoft, [Phi-4-mini-instruct model card](https://huggingface.co/microsoft/Phi-4-mini-instruct) and [MIT license file](https://huggingface.co/microsoft/Phi-4-mini-instruct/blob/main/LICENSE).
10. Samsung, [Galaxy S24 Ultra specifications](https://news.samsung.com/us/enter-new-era-of-mobile-ai-samsung-galaxy-s24-series/) — Snapdragon 8 Gen 3 platform and 12 GB memory variants.


## 9. POC implementation status

Source harnesses have now been added at `poc/android/`:

- LiteRT-LM 0.18.1 Kotlin app for Gemma 3 1B IT and Gemma 3n E2B IT.
- llama.cpp JNI app pinned to upstream commit `59b716523f1ba73be12a9f0f51eb4c072b7fa523`, with Qwen3 1.7B Q4_0 preparation and CPU/OpenCL backend selection.
- Shared RPG prompt suite, cold-load/warm/soak controls, SHA-256 model import records and PSS/battery/thermal snapshots.
- Dedicated Android build workflow is configured to compile both debug APKs when the POC paths change.

This is a code milestone, not device evidence. The apps have not yet been compiled, installed or run on the S24 Ultra. OpenCL device registration, model load, actual Adreno layer offload, memory/thermal behavior, quality and offline operation remain to be demonstrated. No production model/runtime choice is approved.
