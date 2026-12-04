package com.wanderingoath.llamapoc

import androidx.activity.ComponentActivity
import android.content.Intent
import android.database.Cursor
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Debug
import android.os.PowerManager
import android.os.StatFs
import android.provider.OpenableColumns
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.concurrent.Executors

class MainActivity : ComponentActivity() {
    private val worker = Executors.newSingleThreadExecutor()
    private var loaded = false
    @Volatile private var cancelRequested = false

    private lateinit var backendSpinner: Spinner
    private lateinit var contextSpinner: Spinner
    private lateinit var threadsSpinner: Spinner
    private lateinit var promptInput: EditText
    private lateinit var statusText: TextView
    private lateinit var outputText: TextView

    private val modelPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) importModel(uri)
    }

    private external fun nativeLoadModel(path: String, backend: String, contextSize: Int, threads: Int): String
    private external fun nativeRun(prompt: String, maxTokens: Int): String
    private external fun nativeCancel()
    private external fun nativeUnload()

    companion object {
        init { System.loadLibrary("llama_poc") }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildUi()
    }

    private fun buildUi() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(20, 18, 20, 18)
        }
        root.addView(TextView(this).apply { text = "llama.cpp Android POC"; textSize = 22f })
        root.addView(TextView(this).apply {
            text = "Qwen3 1.7B GGUF. CPU is the baseline; OpenCL is explicit. No silent GPU-to-CPU fallback."
            textSize = 13f
        })
        backendSpinner = spinner(listOf("CPU baseline", "Adreno OpenCL"))
        contextSpinner = spinner(listOf("2048 tokens", "4096 tokens"))
        threadsSpinner = spinner(listOf("2 threads", "4 threads", "6 threads"))
        root.addView(backendSpinner)
        root.addView(contextSpinner)
        root.addView(threadsSpinner)
        promptInput = EditText(this).apply {
            hint = "Enter a benchmark prompt or a short test prompt"
            minLines = 3
            gravity = android.view.Gravity.TOP
        }
        root.addView(promptInput)
        root.addView(actionButton("Import Qwen3 GGUF model") { modelPicker.launch(arrayOf("*/*")) })
        root.addView(actionButton("Build / load selected backend") { loadModel() })
        root.addView(actionButton("Unload model") { unloadModel() })
        root.addView(actionButton("Run prompt") { runPrompt() })
        root.addView(actionButton("Run 5 cold-load trials") { runColdLoads() })
        root.addView(actionButton("Run 20 warm benchmark trials") { runWarmSuite() })
        root.addView(actionButton("Run 30-minute soak") { runSoak() })
        root.addView(actionButton("Cancel current run") { cancelRun() })
        statusText = TextView(this).apply {
            text = "Import a Q4_0 GGUF produced from the official Qwen3-1.7B checkpoint."
        }
        outputText = TextView(this).apply { setTextIsSelectable(true); textSize = 14f }
        root.addView(statusText)
        root.addView(outputText)
        setContentView(ScrollView(this).apply { addView(root) })
    }

    private fun spinner(values: List<String>) = Spinner(this).apply {
        adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, values)
    }

    private fun actionButton(label: String, action: () -> Unit) =
        Button(this).apply { text = label; setOnClickListener { action() } }

    private fun modelFile(): File {
        val dir = getExternalFilesDir("models") ?: File(filesDir, "models")
        if (!dir.exists()) dir.mkdirs()
        return File(dir, "qwen3-1.7b-q4_0.gguf")
    }

    private fun importModel(uri: Uri) {
        val destination = modelFile()
        status("Copying GGUF into app-specific storage. This may take several minutes.")
        worker.execute {
            try {
                val sourceSize = querySize(uri)
                val available = StatFs(destination.parentFile!!.absolutePath).availableBytes
                if (sourceSize > 0 && available < sourceSize + 256L * 1024L * 1024L) {
                    throw IllegalStateException("Not enough free storage. Need model size plus 256 MB working room.")
                }
                contentResolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(destination).use { output -> input.copyTo(output) }
                } ?: throw IllegalStateException("Could not open selected file.")
                val magic = destination.inputStream().use { input -> ByteArray(4).also { input.read(it) } }
                if (!magic.contentEquals("GGUF".toByteArray())) {
                    destination.delete()
                    throw IllegalStateException("Selected file is not a GGUF model.")
                }
                val digest = sha256(destination)
                appendResult(JSONObject().put("event", "model_import").put("bytes", destination.length())
                    .put("sha256", digest).put("timeUtc", System.currentTimeMillis()))
                status("Imported " + destination.length() / (1024 * 1024) + " MiB. SHA-256: " + digest)
            } catch (error: Exception) {
                status("Import failed: " + error.message)
            }
        }
    }

    private fun querySize(uri: Uri): Long {
        var size = -1L
        val cursor: Cursor? = contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)
        cursor?.use { if (it.moveToFirst()) size = it.getLong(0) }
        return size
    }

    private fun selectedBackend() = if (backendSpinner.selectedItemPosition == 1) "OPENCL" else "CPU"
    private fun selectedContext() = if (contextSpinner.selectedItemPosition == 1) 4096 else 2048
    private fun selectedThreads() = listOf(2, 4, 6)[threadsSpinner.selectedItemPosition.coerceIn(0, 2)]

    private fun loadModel() {
        cancelRequested = false
        worker.execute {
            if (loaded) nativeUnload()
            loaded = false
            val file = modelFile()
            if (!file.exists()) {
                status("Import the Q4_0 GGUF model first.")
                return@execute
            }
            val pssBefore = Debug.getPss()
            status("Loading " + selectedBackend() + " backend. Keep the app in the foreground.")
            try {
                val result = JSONObject(nativeLoadModel(
                    file.absolutePath, selectedBackend(), selectedContext(), selectedThreads()
                ))
                if (!result.optBoolean("ok", false)) {
                    status("Load failed: " + result.optString("error"))
                    return@execute
                }
                loaded = true
                val pssAfter = Debug.getPss()
                result.put("event", "model_load").put("pssBeforeKb", pssBefore)
                    .put("pssAfterKb", pssAfter).put("modelSha256", sha256(file))
                    .put("batteryPct", batteryPercent()).put("thermalStatus", thermalStatus())
                    .put("timeUtc", System.currentTimeMillis())
                appendResult(result)
                status("Loaded " + result.optString("backend") + " in " + result.optDouble("loadMs").toLong() +
                    " ms. Model " + result.optDouble("modelMiB").toLong() + " MiB. PSS " + pssAfter + " KB.")
            } catch (error: Exception) {
                status("Native load error: " + error.message)
            }
        }
    }

    private fun unloadModel() {
        cancelRun()
        worker.execute {
            if (loaded) nativeUnload()
            loaded = false
            status("Model unloaded.")
        }
    }

    private fun runPrompt() {
        val prompt = promptInput.text.toString().trim()
        if (prompt.isEmpty()) return
        cancelRequested = false
        worker.execute { runOne(prompt, "manual") }
    }

    private fun runOne(prompt: String, trialId: String): Boolean {
        if (!loaded || cancelRequested) return cancelRequested
        try {
            val pssBefore = Debug.getPss()
            val result = JSONObject(nativeRun(prompt, 128))
            if (!result.optBoolean("ok", false)) {
                status("Inference failed: " + result.optString("error"))
                return false
            }
            result.put("event", "inference").put("trialId", trialId).put("prompt", prompt)
                .put("pssBeforeKb", pssBefore).put("pssAfterKb", Debug.getPss())
                .put("batteryPct", batteryPercent()).put("thermalStatus", thermalStatus())
                .put("timeUtc", System.currentTimeMillis())
            appendResult(result)
            outputText.post { outputText.text = result.optString("output") }
            status("Completed " + trialId + ": " + result.optInt("generatedTokens") +
                " tokens, " + String.format("%.2f", result.optDouble("tokensPerSecond")) + " tok/s, " +
                result.optDouble("elapsedMs").toLong() + " ms.")
            return result.optBoolean("cancelled", false)
        } catch (error: Exception) {
            status("Inference error: " + error.message)
            return false
        }
    }

    private fun runColdLoads() {
        cancelRequested = false
        worker.execute {
            val file = modelFile()
            if (!file.exists()) {
                status("Import the Q4_0 GGUF model first.")
                return@execute
            }
            repeat(5) { index ->
                if (loaded) nativeUnload()
                loaded = false
                val result = JSONObject(nativeLoadModel(
                    file.absolutePath, selectedBackend(), selectedContext(), selectedThreads()
                ))
                if (!result.optBoolean("ok", false)) {
                    status("Cold load failed: " + result.optString("error"))
                    return@execute
                }
                loaded = true
                result.put("event", "cold_load").put("trial", index + 1)
                    .put("modelSha256", sha256(file)).put("pssKb", Debug.getPss())
                    .put("timeUtc", System.currentTimeMillis())
                appendResult(result)
                status("Cold load " + (index + 1) + "/5: " + result.optDouble("loadMs").toLong() + " ms.")
            }
            status("Five cold-load trials complete.")
        }
    }

    private fun runWarmSuite() {
        cancelRequested = false
        worker.execute {
            if (!loaded) {
                status("Load the model first.")
                return@execute
            }
            val prompts = readBenchmarkPrompts()
            repeat(20) { index ->
                if (cancelRequested) return@execute
                val item = prompts.getJSONObject(index % prompts.length())
                if (runOne(item.getString("prompt"), "warm-" + (index + 1) + "-" + item.getString("id"))) {
                    return@execute
                }
            }
            status(if (cancelRequested) "Warm suite cancelled." else "Twenty warm trials complete.")
        }
    }

    private fun runSoak() {
        cancelRequested = false
        worker.execute {
            if (!loaded) {
                status("Load the model first.")
                return@execute
            }
            val prompts = readBenchmarkPrompts()
            val stopAt = System.currentTimeMillis() + 30L * 60L * 1000L
            var index = 0
            while (System.currentTimeMillis() < stopAt && !cancelRequested) {
                val item = prompts.getJSONObject(index % prompts.length())
                if (runOne(item.getString("prompt"), "soak-" + (index + 1))) break
                index++
                Thread.sleep(3000)
            }
            status(if (cancelRequested) "Soak cancelled." else "30-minute soak loop ended.")
        }
    }

    private fun cancelRun() {
        cancelRequested = true
        nativeCancel()
        status("Cancellation requested.")
    }

    private fun readBenchmarkPrompts() =
        JSONArray(assets.open("benchmark-prompts.json").bufferedReader().use { it.readText() })

    private fun appendResult(value: JSONObject) {
        val dir = File(filesDir, "results")
        if (!dir.exists()) dir.mkdirs()
        File(dir, "llama-benchmark.jsonl").appendText(value.toString() + "\n")
    }

    private fun sha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(1024 * 1024)
            while (true) {
                val count = input.read(buffer)
                if (count <= 0) break
                digest.update(buffer, 0, count)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private fun batteryPercent(): Int {
        val intent = registerReceiver(null, android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
        return if (level >= 0 && scale > 0) 100 * level / scale else -1
    }

    private fun thermalStatus(): Int {
        if (Build.VERSION.SDK_INT < 29) return -1
        return getSystemService(PowerManager::class.java).currentThermalStatus
    }

    private fun status(message: String) {
        runOnUiThread { statusText.text = message }
    }

    override fun onDestroy() {
        cancelRequested = true
        nativeCancel()
        worker.execute {
            if (loaded) nativeUnload()
            loaded = false
        }
        worker.shutdown()
        super.onDestroy()
    }
}
