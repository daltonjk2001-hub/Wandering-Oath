package com.wanderingoath.litertpoc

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
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Content
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.SamplerConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.concurrent.Executors

class MainActivity : ComponentActivity() {
    private val executor = Executors.newSingleThreadExecutor()
    private val dispatcher = executor.asCoroutineDispatcher()
    private val scope = CoroutineScope(SupervisorJob() + dispatcher)
    private var engine: Engine? = null
    private var activeJob: Job? = null
    private var loadedModelKey: String? = null
    private var loadedBackend: String? = null

    private lateinit var modelSpinner: Spinner
    private lateinit var backendSpinner: Spinner
    private lateinit var contextSpinner: Spinner
    private lateinit var promptInput: EditText
    private lateinit var statusText: TextView
    private lateinit var outputText: TextView

    private val modelKeys = listOf("gemma3_1b", "gemma3n_e2b")
    private val modelLabels = listOf(
        "Gemma 3 1B IT — generic Q4",
        "Gemma 3n E2B IT — INT4"
    )
    private val modelPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) importModel(uri)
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
        root.addView(TextView(this).apply { text = "LiteRT-LM Android POC"; textSize = 22f })
        root.addView(TextView(this).apply {
            text = "Disposable harness only. No campaign, Director, reducer, save or tool integration."
            textSize = 13f
        })
        modelSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, modelLabels)
        }
        backendSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, listOf("CPU", "GPU / OpenCL"))
        }
        contextSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, listOf("2048 tokens", "4096 tokens"))
        }
        root.addView(modelSpinner)
        root.addView(backendSpinner)
        root.addView(contextSpinner)
        promptInput = EditText(this).apply {
            hint = "Enter a benchmark prompt or a short test prompt"
            minLines = 3
            gravity = android.view.Gravity.TOP
        }
        root.addView(promptInput, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        ))
        root.addView(actionButton("Import selected .litertlm model") { modelPicker.launch(arrayOf("*/*")) })
        root.addView(actionButton("Load / switch model") { loadSelectedModel() })
        root.addView(actionButton("Unload model") { unloadModel() })
        root.addView(actionButton("Send prompt") { sendPrompt() })
        root.addView(actionButton("Run 5 cold-load trials") { runColdLoads() })
        root.addView(actionButton("Run 20 warm benchmark trials") { runWarmSuite() })
        root.addView(actionButton("Run 30-minute soak") { runSoak() })
        root.addView(actionButton("Cancel current run") { activeJob?.cancel() })
        statusText = TextView(this).apply {
            text = "Import a model file downloaded after accepting its license."
            textSize = 13f
        }
        outputText = TextView(this).apply { textSize = 14f; setTextIsSelectable(true) }
        root.addView(statusText)
        root.addView(outputText)
        setContentView(ScrollView(this).apply { addView(root) })
    }

    private fun actionButton(label: String, action: () -> Unit) =
        Button(this).apply { text = label; setOnClickListener { action() } }

    private fun selectedKey(): String = modelKeys[modelSpinner.selectedItemPosition.coerceIn(0, 1)]

    private fun modelFile(key: String): File {
        val dir = getExternalFilesDir("models") ?: File(filesDir, "models")
        if (!dir.exists()) dir.mkdirs()
        val name = if (key == "gemma3_1b") "gemma3-1b.litertlm" else "gemma3n-e2b.litertlm"
        return File(dir, name)
    }

    private fun importModel(uri: Uri) {
        val key = selectedKey()
        val destination = modelFile(key)
        status("Importing model into app-specific storage. Large files can take several minutes.")
        scope.launch {
            try {
                val displayName = queryDisplayName(uri)
                if (displayName != null && !displayName.endsWith(".litertlm", ignoreCase = true)) {
                    throw IllegalStateException("Select a .litertlm file, not a .task or checkpoint file.")
                }
                val sourceSize = querySize(uri)
                val available = StatFs(destination.parentFile!!.absolutePath).availableBytes
                if (sourceSize > 0 && available < sourceSize + 256L * 1024L * 1024L) {
                    throw IllegalStateException("Not enough free storage. Need model size plus 256 MB working room.")
                }
                contentResolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(destination).use { output -> input.copyTo(output) }
                } ?: throw IllegalStateException("Could not open selected file.")
                val size = destination.length()
                if (size < 1024L * 1024L) throw IllegalStateException("Imported file is unexpectedly small.")
                val digest = sha256(destination)
                appendResult(JSONObject().put("event", "model_import").put("model", key)
                    .put("bytes", size).put("sha256", digest).put("timeUtc", System.currentTimeMillis()))
                withContext(Dispatchers.Main) {
                    status("Imported " + destination.name + " (" + size / (1024 * 1024) + " MiB). SHA-256: " + digest)
                }
            } catch (error: Exception) {
                withContext(Dispatchers.Main) { status("Import failed: " + error.message) }
            }
        }
    }

    private fun queryDisplayName(uri: Uri): String? {
        var name: String? = null
        val cursor: Cursor? = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
        cursor?.use { if (it.moveToFirst()) name = it.getString(0) }
        return name
    }

    private fun querySize(uri: Uri): Long {
        var size = -1L
        val cursor: Cursor? = contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)
        cursor?.use { if (it.moveToFirst()) size = it.getLong(0) }
        return size
    }

    private suspend fun loadModelInternal(key: String, backendName: String): Double {
        val file = modelFile(key)
        if (!file.exists()) throw IllegalStateException("Model file missing. Import it first.")
        unloadInternal()
        val backend = if (backendName == "GPU") Backend.GPU() else Backend.CPU()
        val started = System.nanoTime()
        val candidate = Engine(EngineConfig(
            modelPath = file.absolutePath,
            backend = backend,
            maxNumTokens = if (contextSpinner.selectedItemPosition == 0) 2048 else 4096,
            cacheDir = cacheDir.absolutePath
        ))
        candidate.initialize()
        engine = candidate
        loadedModelKey = key
        loadedBackend = backendName
        return (System.nanoTime() - started) / 1_000_000.0
    }

    private fun loadSelectedModel() {
        activeJob?.cancel()
        activeJob = scope.launch {
            val key = selectedKey()
            val backendName = if (backendSpinner.selectedItemPosition == 1) "GPU" else "CPU"
            try {
                val elapsedMs = loadModelInternal(key, backendName)
                val file = modelFile(key)
                appendResult(JSONObject().put("event", "model_load").put("model", key)
                    .put("backend", backendName).put("contextTokens", if (contextSpinner.selectedItemPosition == 0) 2048 else 4096).put("loadMs", elapsedMs).put("fileBytes", file.length())
                    .put("sha256", sha256(file)).put("pssKb", Debug.getPss())
                    .put("batteryPct", batteryPercent()).put("thermalStatus", thermalStatus())
                    .put("timeUtc", System.currentTimeMillis()))
                withContext(Dispatchers.Main) {
                    status("Loaded " + key + " on " + backendName + " in " + elapsedMs.toLong() +
                        " ms. PSS " + Debug.getPss() + " KB.")
                }
            } catch (error: Exception) {
                withContext(Dispatchers.Main) { status("Load failed (" + backendName + "): " + error.message) }
            }
        }
    }

    private suspend fun unloadInternal() {
        val old = engine
        engine = null
        loadedModelKey = null
        loadedBackend = null
        if (old != null) try { old.close() } catch (_: Exception) {}
    }

    private fun unloadModel() {
        activeJob?.cancel()
        scope.launch {
            unloadInternal()
            withContext(Dispatchers.Main) { status("Model unloaded.") }
        }
    }

    private fun sendPrompt() {
        val prompt = promptInput.text.toString().trim()
        if (prompt.isEmpty()) return
        activeJob?.cancel()
        activeJob = scope.launch { runOne(prompt, "manual") }
    }

    private suspend fun runOne(prompt: String, trialId: String) {
        val currentEngine = engine ?: run {
            withContext(Dispatchers.Main) { status("Load a model before sending prompts.") }
            return
        }
        val started = System.nanoTime()
        var firstChunkNs = 0L
        var streamEvents = 0
        val answer = StringBuilder()
        var conversation: Conversation? = null
        try {
            val activeConversation = currentEngine.createConversation(ConversationConfig(
                samplerConfig = SamplerConfig(topK = 20, topP = 0.8, temperature = 0.7, seed = 1234),
                maxOutputToken = 128
            ))
            conversation = activeConversation
            activeConversation.sendMessageAsync(prompt).collect { message ->
                val chunk = message.contents.contents
                    .filterIsInstance<Content.Text>()
                    .joinToString("") { it.text }
                if (chunk.isNotEmpty()) {
                    if (firstChunkNs == 0L) firstChunkNs = System.nanoTime()
                    streamEvents++
                    answer.append(chunk)
                    withContext(Dispatchers.Main) { outputText.text = answer.toString() }
                }
            }
            val finished = System.nanoTime()
            appendResult(JSONObject().put("event", "inference").put("trialId", trialId)
                .put("model", loadedModelKey).put("backend", loadedBackend).put("contextTokens", if (contextSpinner.selectedItemPosition == 0) 2048 else 4096).put("prompt", prompt)
                .put("output", answer.toString()).put("outputChars", answer.length)
                .put("streamEvents", streamEvents)
                .put("ttftMs", if (firstChunkNs == 0L) JSONObject.NULL else (firstChunkNs - started) / 1_000_000.0)
                .put("elapsedMs", (finished - started) / 1_000_000.0)
                .put("pssKb", Debug.getPss()).put("batteryPct", batteryPercent())
                .put("thermalStatus", thermalStatus()).put("timeUtc", System.currentTimeMillis()))
            withContext(Dispatchers.Main) {
                status("Completed " + trialId + ". Output chars: " + answer.length + ". PSS: " + Debug.getPss() + " KB.")
            }
        } catch (cancelled: CancellationException) {
            appendResult(JSONObject().put("event", "cancelled").put("trialId", trialId)
                .put("model", loadedModelKey).put("backend", loadedBackend).put("timeUtc", System.currentTimeMillis()))
            throw cancelled
        } finally {
            try { conversation?.close() } catch (_: Exception) {}
        }
    }

    private fun runColdLoads() {
        activeJob?.cancel()
        activeJob = scope.launch {
            val key = selectedKey()
            val backendName = if (backendSpinner.selectedItemPosition == 1) "GPU" else "CPU"
            repeat(5) { index ->
                try {
                    val ms = loadModelInternal(key, backendName)
                    appendResult(JSONObject().put("event", "cold_load").put("trial", index + 1)
                        .put("model", key).put("backend", backendName)
                        .put("contextTokens", if (contextSpinner.selectedItemPosition == 0) 2048 else 4096)
                        .put("loadMs", ms).put("pssKb", Debug.getPss()).put("timeUtc", System.currentTimeMillis()))
                    withContext(Dispatchers.Main) { status("Cold load " + (index + 1) + "/5: " + ms.toLong() + " ms") }
                } catch (error: Exception) {
                    withContext(Dispatchers.Main) { status("Cold load failed: " + error.message) }
                    return@launch
                }
            }
            withContext(Dispatchers.Main) { status("Five cold-load trials complete. Model remains loaded.") }
        }
    }

    private fun runWarmSuite() {
        activeJob?.cancel()
        activeJob = scope.launch {
            if (engine == null) {
                withContext(Dispatchers.Main) { status("Load a model first.") }
                return@launch
            }
            val prompts = readBenchmarkPrompts()
            repeat(20) { index ->
                val item = prompts.getJSONObject(index % prompts.length())
                runOne(item.getString("prompt"), "warm-" + (index + 1) + "-" + item.getString("id"))
                withContext(Dispatchers.Main) { status("Warm benchmark " + (index + 1) + "/20 complete.") }
            }
            withContext(Dispatchers.Main) { status("Twenty warm trials complete. JSONL saved in app-specific results storage.") }
        }
    }

    private fun runSoak() {
        activeJob?.cancel()
        activeJob = scope.launch {
            if (engine == null) {
                withContext(Dispatchers.Main) { status("Load a model first.") }
                return@launch
            }
            val prompts = readBenchmarkPrompts()
            val stopAt = System.currentTimeMillis() + 30L * 60L * 1000L
            var index = 0
            while (System.currentTimeMillis() < stopAt) {
                val item = prompts.getJSONObject(index % prompts.length())
                runOne(item.getString("prompt"), "soak-" + (index + 1))
                index++
                delay(3000)
            }
            withContext(Dispatchers.Main) { status("30-minute soak completed.") }
        }
    }

    private fun readBenchmarkPrompts() =
        JSONArray(assets.open("benchmark-prompts.json").bufferedReader().use { it.readText() })

    private fun appendResult(value: JSONObject) {
        val dir = File(filesDir, "results")
        if (!dir.exists()) dir.mkdirs()
        File(dir, "litertlm-benchmark.jsonl").appendText(value.toString() + "\n")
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
        activeJob?.cancel()
        scope.launch {
            unloadInternal()
            dispatcher.close()
        }
        super.onDestroy()
    }
}
