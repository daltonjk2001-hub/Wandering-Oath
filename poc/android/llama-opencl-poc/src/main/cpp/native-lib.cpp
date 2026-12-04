#include <jni.h>
#include <android/log.h>
#include <llama.h>
#include <ggml-backend.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cctype>
#include <cstdint>
#include <sstream>
#include <string>
#include <vector>

#define LOG_TAG "WanderingOathLlamaPOC"
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

namespace {
llama_model * g_model = nullptr;
llama_context * g_context = nullptr;
llama_sampler * g_sampler = nullptr;
bool g_backend_initialized = false;
std::atomic<bool> g_cancelled{false};
ggml_backend_dev_t g_selected_devices[2] = {nullptr, nullptr};
std::string g_backend_name = "CPU";

std::string json_escape(const std::string & value) {
    std::ostringstream out;
    for (unsigned char c : value) {
        switch (c) {
            case '"': out << "\\\""; break;
            case '\\': out << "\\\\"; break;
            case '\b': out << "\\b"; break;
            case '\f': out << "\\f"; break;
            case '\n': out << "\\n"; break;
            case '\r': out << "\\r"; break;
            case '\t': out << "\\t"; break;
            default:
                if (c < 0x20) {
                    const char * hex = "0123456789abcdef";
                    out << "\\u00" << hex[(c >> 4) & 0x0f] << hex[c & 0x0f];
                } else {
                    out << static_cast<char>(c);
                }
        }
    }
    return out.str();
}

jstring json_result(JNIEnv * env, const std::string & json) {
    return env->NewStringUTF(json.c_str());
}

std::string jstring_to_string(JNIEnv * env, jstring value) {
    if (value == nullptr) return {};
    const char * chars = env->GetStringUTFChars(value, nullptr);
    if (chars == nullptr) return {};
    std::string result(chars);
    env->ReleaseStringUTFChars(value, chars);
    return result;
}

void unload_model() {
    if (g_sampler != nullptr) {
        llama_sampler_free(g_sampler);
        g_sampler = nullptr;
    }
    if (g_context != nullptr) {
        llama_free(g_context);
        g_context = nullptr;
    }
    if (g_model != nullptr) {
        llama_model_free(g_model);
        g_model = nullptr;
    }
    if (g_backend_initialized) {
        llama_backend_free();
        g_backend_initialized = false;
    }
    g_selected_devices[0] = nullptr;
    g_selected_devices[1] = nullptr;
    g_backend_name = "CPU";
}

ggml_backend_dev_t find_opencl_device() {
    for (size_t i = 0; i < ggml_backend_dev_count(); ++i) {
        ggml_backend_dev_t device = ggml_backend_dev_get(i);
        const auto type = ggml_backend_dev_type(device);
        if (type != GGML_BACKEND_DEVICE_TYPE_GPU && type != GGML_BACKEND_DEVICE_TYPE_IGPU) {
            continue;
        }
        ggml_backend_reg_t reg = ggml_backend_dev_backend_reg(device);
        const char * reg_name = reg ? ggml_backend_reg_name(reg) : nullptr;
        std::string name = reg_name ? reg_name : "";
        std::transform(name.begin(), name.end(), name.begin(),
                       [](unsigned char c) { return static_cast<char>(std::toupper(c)); });
        if (name.find("OPENCL") != std::string::npos) return device;
    }
    return nullptr;
}

std::string piece_for_token(const llama_vocab * vocab, llama_token token) {
    std::vector<char> buffer(256);
    int32_t count = llama_token_to_piece(vocab, token, buffer.data(),
                                         static_cast<int32_t>(buffer.size()), 0, false);
    if (count < 0) {
        buffer.resize(static_cast<size_t>(-count) + 1);
        count = llama_token_to_piece(vocab, token, buffer.data(),
                                     static_cast<int32_t>(buffer.size()), 0, false);
    }
    if (count <= 0) return {};
    return std::string(buffer.data(), static_cast<size_t>(count));
}
} // namespace

extern "C"
JNIEXPORT jstring JNICALL
Java_com_wanderingoath_llamapoc_MainActivity_nativeLoadModel(
        JNIEnv * env, jobject, jstring model_path, jstring backend_name,
        jint context_size, jint thread_count) {
    unload_model();
    g_cancelled.store(false);
    const std::string path = jstring_to_string(env, model_path);
    const std::string backend = jstring_to_string(env, backend_name);
    if (path.empty()) return json_result(env, "{\"ok\":false,\"error\":\"MODEL_PATH_EMPTY\"}");

    const auto load_start = std::chrono::steady_clock::now();
    llama_backend_init();
    g_backend_initialized = true;

    llama_model_params model_params = llama_model_default_params();
    if (backend == "OPENCL") {
        ggml_backend_dev_t device = find_opencl_device();
        if (device == nullptr) {
            unload_model();
            return json_result(env, "{\"ok\":false,\"error\":\"OPENCL_DEVICE_NOT_FOUND\"}");
        }
        g_selected_devices[0] = device;
        g_selected_devices[1] = nullptr;
        model_params.devices = g_selected_devices;
        model_params.n_gpu_layers = -1;
        const char * device_name = ggml_backend_dev_name(device);
        ggml_backend_reg_t reg = ggml_backend_dev_backend_reg(device);
        const char * reg_name = reg ? ggml_backend_reg_name(reg) : "OPENCL";
        g_backend_name = std::string(reg_name) + ": " + (device_name ? device_name : "Adreno");
    } else {
        model_params.devices = nullptr;
        model_params.n_gpu_layers = 0;
        g_backend_name = "CPU";
    }

    g_model = llama_model_load_from_file(path.c_str(), model_params);
    if (g_model == nullptr) {
        unload_model();
        return json_result(env, "{\"ok\":false,\"error\":\"MODEL_LOAD_FAILED\"}");
    }

    llama_context_params context_params = llama_context_default_params();
    context_params.n_ctx = static_cast<uint32_t>(std::max(512, static_cast<int>(context_size)));
    context_params.n_batch = 256;
    context_params.n_ubatch = 128;
    context_params.n_threads = std::max(2, static_cast<int>(thread_count));
    context_params.n_threads_batch = std::max(2, static_cast<int>(thread_count));
    g_context = llama_init_from_model(g_model, context_params);
    if (g_context == nullptr) {
        unload_model();
        return json_result(env, "{\"ok\":false,\"error\":\"CONTEXT_INIT_FAILED\"}");
    }

    g_sampler = llama_sampler_chain_init(llama_sampler_chain_default_params());
    llama_sampler_chain_add(g_sampler, llama_sampler_init_top_k(20));
    llama_sampler_chain_add(g_sampler, llama_sampler_init_top_p(0.8f, 1));
    llama_sampler_chain_add(g_sampler, llama_sampler_init_temp(0.7f));
    llama_sampler_chain_add(g_sampler, llama_sampler_init_dist(1234));

    const auto load_end = std::chrono::steady_clock::now();
    const double load_ms = std::chrono::duration<double, std::milli>(load_end - load_start).count();
    const double model_mb = static_cast<double>(llama_model_size(g_model)) / (1024.0 * 1024.0);
    std::ostringstream out;
    out << "{\"ok\":true,\"backend\":\"" << json_escape(g_backend_name)
        << "\",\"loadMs\":" << load_ms
        << ",\"modelBytes\":" << llama_model_size(g_model)
        << ",\"modelParams\":" << llama_model_n_params(g_model)
        << ",\"modelMiB\":" << model_mb
        << ",\"contextTokens\":" << llama_n_ctx(g_context)
        << ",\"llamaVersion\":\"" << json_escape(llama_version())
        << "\",\"systemInfo\":\"" << json_escape(llama_print_system_info()) << "\"}";
    return json_result(env, out.str());
}

extern "C"
JNIEXPORT jstring JNICALL
Java_com_wanderingoath_llamapoc_MainActivity_nativeRun(
        JNIEnv * env, jobject, jstring user_prompt, jint max_tokens) {
    if (g_model == nullptr || g_context == nullptr || g_sampler == nullptr) {
        return json_result(env, "{\"ok\":false,\"error\":\"MODEL_NOT_LOADED\"}");
    }
    g_cancelled.store(false);
    const std::string prompt = jstring_to_string(env, user_prompt);
    const std::string formatted =
        "<|im_start|>system\nYou are a concise narrative assistant. Use only supplied facts. "
        "Do not claim that game actions, rolls, rewards, or state changes have occurred. "
        "Do not reveal hidden information. /no_think<|im_end|>\n"
        "<|im_start|>user\n" + prompt + " /no_think<|im_end|>\n"
        "<|im_start|>assistant\n";

    const auto total_start = std::chrono::steady_clock::now();
    llama_memory_clear(llama_get_memory(g_context), true);
    llama_sampler_reset(g_sampler);
    const llama_vocab * vocab = llama_model_get_vocab(g_model);

    int32_t token_count = llama_tokenize(vocab, formatted.c_str(),
        static_cast<int32_t>(formatted.size()), nullptr, 0, true, true);
    if (token_count < 0) token_count = -token_count;
    if (token_count <= 0 || token_count >= static_cast<int32_t>(llama_n_ctx(g_context))) {
        return json_result(env, "{\"ok\":false,\"error\":\"PROMPT_TOKEN_LIMIT\"}");
    }

    std::vector<llama_token> tokens(static_cast<size_t>(token_count));
    token_count = llama_tokenize(vocab, formatted.c_str(),
        static_cast<int32_t>(formatted.size()), tokens.data(),
        static_cast<int32_t>(tokens.size()), true, true);
    if (token_count <= 0) return json_result(env, "{\"ok\":false,\"error\":\"TOKENIZE_FAILED\"}");

    const auto prefill_start = std::chrono::steady_clock::now();
    llama_batch prompt_batch = llama_batch_get_one(tokens.data(), token_count);
    const int decode_status = llama_decode(g_context, prompt_batch);
    const auto prefill_end = std::chrono::steady_clock::now();
    if (decode_status < 0) return json_result(env, "{\"ok\":false,\"error\":\"PROMPT_DECODE_FAILED\"}");

    const double prefill_ms = std::chrono::duration<double, std::milli>(prefill_end - prefill_start).count();
    std::string output;
    int generated_tokens = 0;
    double ttft_ms = -1.0;
    const int bounded_max = std::max(1, std::min(256, static_cast<int>(max_tokens)));
    const auto generation_start = std::chrono::steady_clock::now();

    for (int i = 0; i < bounded_max; ++i) {
        if (g_cancelled.load()) break;
        const llama_token token = llama_sampler_sample(g_sampler, g_context, -1);
        if (ttft_ms < 0.0) {
            const auto first_token_at = std::chrono::steady_clock::now();
            ttft_ms = std::chrono::duration<double, std::milli>(first_token_at - total_start).count();
        }
        if (llama_vocab_is_eog(vocab, token)) break;
        output += piece_for_token(vocab, token);
        generated_tokens++;
        llama_token mutable_token = token;
        llama_batch next_batch = llama_batch_get_one(&mutable_token, 1);
        const int next_status = llama_decode(g_context, next_batch);
        if (next_status < 0) break;
    }

    const auto generation_end = std::chrono::steady_clock::now();
    const double generation_ms = std::chrono::duration<double, std::milli>(generation_end - generation_start).count();
    const double total_ms = std::chrono::duration<double, std::milli>(generation_end - total_start).count();
    const double tokens_per_second = generation_ms > 0.0
        ? static_cast<double>(generated_tokens) * 1000.0 / generation_ms : 0.0;

    std::ostringstream out;
    out << "{\"ok\":true,\"output\":\"" << json_escape(output)
        << "\",\"backend\":\"" << json_escape(g_backend_name)
        << "\",\"promptTokens\":" << token_count
        << ",\"generatedTokens\":" << generated_tokens
        << ",\"prefillMs\":" << prefill_ms
        << ",\"ttftMs\":" << ttft_ms
        << ",\"generationMs\":" << generation_ms
        << ",\"elapsedMs\":" << total_ms
        << ",\"tokensPerSecond\":" << tokens_per_second
        << ",\"cancelled\":" << (g_cancelled.load() ? "true" : "false") << "}";
    return json_result(env, out.str());
}

extern "C"
JNIEXPORT void JNICALL
Java_com_wanderingoath_llamapoc_MainActivity_nativeCancel(JNIEnv *, jobject) {
    g_cancelled.store(true);
}

extern "C"
JNIEXPORT void JNICALL
Java_com_wanderingoath_llamapoc_MainActivity_nativeUnload(JNIEnv *, jobject) {
    unload_model();
}
