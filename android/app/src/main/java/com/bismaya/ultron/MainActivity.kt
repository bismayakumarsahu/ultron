package com.bismaya.ultron

import android.Manifest
import android.app.role.RoleManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.automirrored.filled.PhoneMissed
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.bismaya.ultron.data.*
import com.bismaya.ultron.ui.*
import com.bismaya.ultron.voice.UltronForegroundService
import com.bismaya.ultron.voice.UltronVoiceEngine
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    private lateinit var voiceEngine: UltronVoiceEngine

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { /* User explicitly controls mic/notification permissions */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val authStore = DeviceAuthStore(applicationContext)
        val apiClient = UltronApiClient(authStore)
        voiceEngine = UltronVoiceEngine(applicationContext)

        permissionLauncher.launch(
            arrayOf(
                Manifest.permission.POST_NOTIFICATIONS,
                Manifest.permission.RECORD_AUDIO
            )
        )

        setContent {
            UltronTheme {
                UltronApp(
                    authStore = authStore,
                    apiClient = apiClient,
                    voiceEngine = voiceEngine,
                    onRequestMicPermission = {
                        permissionLauncher.launch(arrayOf(Manifest.permission.RECORD_AUDIO))
                    }
                )
            }
        }
    }

    override fun onDestroy() {
        if (::voiceEngine.isInitialized) {
            voiceEngine.release()
        }
        super.onDestroy()
    }
}

@Composable
private fun UltronApp(
    authStore: DeviceAuthStore,
    apiClient: UltronApiClient,
    voiceEngine: UltronVoiceEngine,
    onRequestMicPermission: () -> Unit
) {
    var paired by remember { mutableStateOf(authStore.isPaired()) }
    var tab by remember { mutableStateOf(0) }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var coreState by remember { mutableStateOf(CoreState.IDLE) }
    var audioLevel by remember { mutableStateOf(0f) }
    var handsFreeMode by remember { mutableStateOf(false) }
    var liveTranscript by remember { mutableStateOf("") }
    var lastReply by remember { mutableStateOf("") }
    var voiceFeedback by remember { mutableStateOf("") }
    var conversationId by remember { mutableStateOf<String?>(null) }
    val messages = remember { mutableStateListOf<Pair<String, String>>() }

    lateinit var toggleVoiceCommand: () -> Unit

    fun speakOut(text: String, allowAutoRelisten: Boolean = true) {
        if (text.isBlank()) {
            coreState = CoreState.IDLE
            return
        }
        scope.launch {
            coreState = CoreState.SPEAKING
            val ttsRes = apiClient.synthesizeSpeech(text)
            val audioBytes = if (ttsRes.ok) ttsRes.data else null
            voiceEngine.speak(
                text = text,
                elevenLabsAudio = audioBytes,
                onStart = { coreState = CoreState.SPEAKING },
                onLevel = { lvl -> audioLevel = lvl },
                onDone = {
                    audioLevel = 0f
                    coreState = CoreState.IDLE
                    if (allowAutoRelisten && handsFreeMode) {
                        scope.launch {
                            delay(450L)
                            if (handsFreeMode && coreState == CoreState.IDLE) {
                                toggleVoiceCommand()
                            }
                        }
                    }
                },
                onError = { err ->
                    voiceFeedback = err
                }
            )
        }
    }

    fun sendToUltron(prompt: String, speakReply: Boolean = true) {
        val clean = prompt.trim()
        if (clean.isEmpty()) return
        val lower = clean.lowercase()
        voiceFeedback = ""
        messages.add("user" to clean)

        // Voice exit command for hands-free mode
        if (lower in setOf("stop listening", "exit hands free", "cancel", "go to sleep", "standby")) {
            handsFreeMode = false
            val bye = "Standing by."
            lastReply = bye
            messages.add("assistant" to bye)
            if (speakReply) speakOut(bye, allowAutoRelisten = false) else coreState = CoreState.IDLE
            return
        }

        // 1. Handle direct phone app-launch / URL / dialer commands locally on Android
        val localResult = tryHandleLocalPhoneCommand(context, clean)
        if (localResult != null) {
            lastReply = localResult
            messages.add("assistant" to localResult)
            if (speakReply) {
                speakOut(localResult, allowAutoRelisten = false)
            } else {
                coreState = CoreState.IDLE
            }
            return
        }

        // 2. Handle cross-device Phone -> PC voice commands
        val pcIntent = parseRemotePcCommand(lower)
        if (pcIntent != null) {
            coreState = CoreState.THINKING
            scope.launch {
                val devRes = apiClient.fetchDevices()
                val winDevice = devRes.data?.firstOrNull { it.platform == "windows" && it.status != "revoked" }
                val reply = if (winDevice == null) {
                    "No paired Windows laptop found. Pair your PC in Device Manager first."
                } else if (pcIntent.action == "status") {
                    val bat = winDevice.batteryPercent?.let { "battery at $it percent" } ?: "battery unknown"
                    val ram = winDevice.memoryPercent?.let { "RAM usage at $it percent" } ?: "RAM unknown"
                    "${winDevice.name} is ${winDevice.status}. $bat, $ram."
                } else {
                    val cmdRes = apiClient.sendCommand(
                        targetDeviceId = winDevice.id,
                        actionType = pcIntent.action,
                        summary = "${pcIntent.summary} on ${winDevice.name}",
                        params = pcIntent.payload
                    )
                    if (cmdRes.ok) {
                        cmdRes.data ?: "Command sent to ${winDevice.name}."
                    } else {
                        cmdRes.error ?: "Failed to send command to ${winDevice.name}."
                    }
                }
                lastReply = reply
                messages.add("assistant" to reply)
                if (speakReply) speakOut(reply) else coreState = CoreState.IDLE
            }
            return
        }

        // 3. Proactive Daily Briefing shortcut
        if (lower.contains("daily briefing") || lower.contains("morning briefing") || lower.contains("my briefing")) {
            coreState = CoreState.THINKING
            scope.launch {
                val phoneSt = DeviceStatusHelper.readStatus(context)
                val devRes = apiClient.fetchDevices()
                val win = devRes.data?.firstOrNull { it.platform == "windows" && it.status != "revoked" }
                val pcNote = if (win != null) {
                    "Paired PC ${win.name} is ${win.status} (battery ${win.batteryPercent ?: "unknown"}%, RAM ${win.memoryPercent ?: "unknown"}%)."
                } else {
                    "No paired PC currently online."
                }
                val briefingPrompt =
                    "Give me a tight, executive spoken daily briefing (3-5 crisp sentences, no markdown). " +
                        "Include my tasks, today's top tech news, and schedule if Google is connected. " +
                        "Live device context: Phone battery ${phoneSt.batteryPercent}% (${phoneSt.networkType}). $pcNote"
                val res = apiClient.sendChat(briefingPrompt, conversationId)
                val reply = if (res.ok && res.data != null) {
                    conversationId = res.data.first
                    res.data.second
                } else {
                    res.error ?: "Unable to fetch daily briefing right now."
                }
                lastReply = reply
                messages.add("assistant" to reply)
                if (speakReply) speakOut(reply) else coreState = CoreState.IDLE
            }
            return
        }

        coreState = CoreState.THINKING

        scope.launch {
            val res = apiClient.sendChat(clean, conversationId)
            if (res.ok && res.data != null) {
                conversationId = res.data.first
                val reply = res.data.second
                lastReply = reply
                messages.add("assistant" to reply)
                if (speakReply) {
                    speakOut(reply)
                } else {
                    coreState = CoreState.IDLE
                }
            } else {
                val errMsg = res.error ?: "Unable to reach ULTRON server."
                voiceFeedback = errMsg
                messages.add("assistant" to errMsg)
                coreState = CoreState.ERROR
                if (speakReply) {
                    speakOut(errMsg)
                } else {
                    delay(2200)
                    coreState = CoreState.IDLE
                }
            }
        }
    }

    toggleVoiceCommand = {
        if (coreState == CoreState.LISTENING) {
            voiceEngine.stopListening()
            audioLevel = 0f
            coreState = CoreState.IDLE
        } else if (coreState == CoreState.SPEAKING) {
            voiceEngine.stopSpeaking()
            audioLevel = 0f
            coreState = CoreState.IDLE
        } else {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                voiceFeedback = "Please allow Microphone permission to talk to ULTRON."
                onRequestMicPermission()
            } else {
                voiceFeedback = ""
                liveTranscript = "Listening..."
                coreState = CoreState.LISTENING

                voiceEngine.startListening(
                    onPartial = { partial ->
                        liveTranscript = partial
                    },
                    onFinal = { spokenText ->
                        liveTranscript = spokenText
                        sendToUltron(spokenText, speakReply = true)
                    },
                    onError = { err ->
                        audioLevel = 0f
                        voiceFeedback = err
                        coreState = CoreState.IDLE
                    },
                    onRms = { level ->
                        audioLevel = level
                    }
                )
            }
        }
    }

    if (!paired) {
        PairingScreen(
            authStore = authStore,
            apiClient = apiClient,
            voiceEngine = voiceEngine,
            onPaired = {
                paired = true
                speakOut("Device paired successfully. All systems online, standing by.")
            }
        )
        return
    }

    // Gentle periodic heartbeat so the phone stays online & pulls queued commands
    LaunchedEffect(paired) {
        while (paired) {
            try {
                val st = DeviceStatusHelper.readStatus(context)
                val res = apiClient.sendHeartbeat(st)
                if (res.ok && res.data != null) {
                    val cmds = res.data
                    for (i in 0 until cmds.length()) {
                        val cmd = cmds.getJSONObject(i)
                        val cmdId = cmd.getString("id")
                        val action = cmd.getString("action_type")
                        val payload = cmd.optJSONObject("payload") ?: JSONObject()
                        val (ok, msg) = PhoneCommandExecutor.execute(context, action, payload)
                        apiClient.reportCommandResult(
                            commandId = cmdId,
                            status = if (ok) "completed" else "failed",
                            resultMsg = if (ok) msg else null,
                            errorMsg = if (ok) null else msg
                        )
                    }
                }
            } catch (_: Exception) {
            }
            delay(30_000L)
        }
    }

    Scaffold(
        containerColor = UltronBg,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(UltronSurface)
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    UltronCore(
                        state = coreState,
                        audioLevel = audioLevel,
                        size = 40.dp,
                        showStatus = false,
                        onClick = { toggleVoiceCommand() }
                    )
                    Column {
                        Text(
                            "ULTRON",
                            color = Color.White,
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp,
                            letterSpacing = 3.sp
                        )
                        Text(
                            "CORE: ${coreState.statusLabel}",
                            color = UltronSky,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 10.sp
                        )
                    }
                }

                IconButton(
                    onClick = { toggleVoiceCommand() },
                    modifier = Modifier
                        .background(
                            if (coreState == CoreState.LISTENING) UltronSky.copy(alpha = 0.25f)
                            else UltronCard,
                            RoundedCornerShape(12.dp)
                        )
                        .border(
                            1.dp,
                            if (coreState == CoreState.LISTENING) UltronSky
                            else UltronSky.copy(alpha = 0.3f),
                            RoundedCornerShape(12.dp)
                        )
                ) {
                    Icon(
                        if (coreState == CoreState.LISTENING) Icons.Default.MicOff
                        else if (coreState == CoreState.SPEAKING) Icons.Default.Stop
                        else Icons.Default.Mic,
                        contentDescription = "Speak",
                        tint = if (coreState == CoreState.SPEAKING) UltronRed else UltronSky
                    )
                }
            }
        },
        bottomBar = {
            NavigationBar(containerColor = UltronSurface) {
                val items = listOf(
                    Triple("Home", Icons.Default.Home, 0),
                    Triple("Chat", Icons.AutoMirrored.Filled.Chat, 1),
                    Triple("Devices", Icons.Default.Devices, 2),
                    Triple("Calls", Icons.AutoMirrored.Filled.PhoneMissed, 3),
                    Triple("Settings", Icons.Default.Settings, 4)
                )
                items.forEach { (label, icon, idx) ->
                    NavigationBarItem(
                        selected = tab == idx,
                        onClick = { tab = idx },
                        icon = { Icon(icon, contentDescription = label) },
                        label = { Text(label, fontSize = 10.sp) }
                    )
                }
            }
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp)
        ) {
            when (tab) {
                0 -> HomeScreen(
                    authStore = authStore,
                    apiClient = apiClient,
                    coreState = coreState,
                    audioLevel = audioLevel,
                    handsFreeMode = handsFreeMode,
                    liveTranscript = liveTranscript,
                    lastReply = lastReply,
                    voiceFeedback = voiceFeedback,
                    onToggleVoice = { toggleVoiceCommand() },
                    onToggleHandsFree = {
                        handsFreeMode = !handsFreeMode
                        if (handsFreeMode && coreState == CoreState.IDLE) {
                            toggleVoiceCommand()
                        } else if (!handsFreeMode && coreState == CoreState.LISTENING) {
                            voiceEngine.stopListening()
                            audioLevel = 0f
                            coreState = CoreState.IDLE
                        }
                    },
                    onStopSpeaking = {
                        voiceEngine.stopSpeaking()
                        audioLevel = 0f
                        coreState = CoreState.IDLE
                    },
                    onReplayReply = { if (lastReply.isNotBlank()) speakOut(lastReply, allowAutoRelisten = false) },
                    onTestVoice = {
                        voiceFeedback = ""
                        speakOut("Hello Bismaya, ULTRON voice systems are online and working.", allowAutoRelisten = false)
                    },
                    onSendPrompt = { text -> sendToUltron(text, speakReply = true) }
                )

                1 -> ChatScreen(
                    messages = messages,
                    coreState = coreState,
                    onSend = { msg -> sendToUltron(msg, speakReply = true) },
                    onToggleVoice = { toggleVoiceCommand() },
                    onSpeakText = { text -> speakOut(text) }
                )

                2 -> DevicesScreen(apiClient)
                3 -> CallsScreen(authStore, apiClient)
                4 -> SettingsScreen(
                    authStore = authStore,
                    context = context,
                    onTestVoice = {
                        voiceFeedback = ""
                        speakOut("ULTRON audio check complete. Speaker output is working.")
                    },
                    onUnpair = {
                        voiceEngine.stopSpeaking()
                        voiceEngine.stopListening()
                        authStore.clearPairing()
                        paired = false
                    }
                )
            }
        }
    }
}

@Composable
private fun PairingScreen(
    authStore: DeviceAuthStore,
    apiClient: UltronApiClient,
    voiceEngine: UltronVoiceEngine,
    onPaired: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var serverUrl by remember { mutableStateOf(authStore.serverUrl) }
    var code by remember { mutableStateOf("") }
    var name by remember { mutableStateOf(authStore.deviceName) }
    var status by remember { mutableStateOf("Enter the 6-digit pairing code from ULTRON Web/Desktop.") }
    var busy by remember { mutableStateOf(false) }
    var hasError by remember { mutableStateOf(false) }
    val context = LocalContext.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(UltronBg)
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        UltronCore(
            state = when {
                busy -> CoreState.THINKING
                hasError -> CoreState.ERROR
                else -> CoreState.IDLE
            },
            size = 160.dp,
            label = "IDENTITY REQUIRED",
            onClick = {
                voiceEngine.speak("ULTRON standing by. Enter your six digit pairing code to connect.")
            }
        )
        Spacer(Modifier.height(14.dp))
        Text(
            "ULTRON",
            color = Color.White,
            fontSize = 32.sp,
            fontWeight = FontWeight.Bold,
            letterSpacing = 6.sp
        )
        Text(
            "SECURE DEVICE PAIRING",
            color = UltronSky,
            fontFamily = FontFamily.Monospace,
            fontSize = 11.sp
        )
        Spacer(Modifier.height(24.dp))

        OutlinedTextField(
            value = serverUrl,
            onValueChange = { serverUrl = it },
            label = { Text("ULTRON Cloud / Server URL") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = name,
            onValueChange = { name = it },
            label = { Text("Device Name") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = code,
            onValueChange = { if (it.length <= 6) code = it.filter(Char::isDigit) },
            label = { Text("6-Digit Pairing Code") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(16.dp))

        Button(
            onClick = {
                scope.launch {
                    busy = true
                    hasError = false
                    authStore.serverUrl = serverUrl
                    val model = DeviceStatusHelper.readStatus(context).model
                    val res = apiClient.pairDevice(code, name, model)
                    busy = false
                    if (res.ok) {
                        onPaired()
                    } else {
                        hasError = true
                        status = res.error ?: "Pairing failed."
                    }
                }
            },
            enabled = !busy && code.length == 6,
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp)
        ) {
            Text(if (busy) "Pairing..." else "Pair Device", fontWeight = FontWeight.SemiBold)
        }
        Spacer(Modifier.height(12.dp))
        Text(
            status,
            color = if (hasError) UltronRed else UltronMuted,
            fontSize = 12.sp
        )
    }
}

@Composable
private fun HomeScreen(
    authStore: DeviceAuthStore,
    apiClient: UltronApiClient,
    coreState: CoreState,
    audioLevel: Float,
    handsFreeMode: Boolean,
    liveTranscript: String,
    lastReply: String,
    voiceFeedback: String,
    onToggleVoice: () -> Unit,
    onToggleHandsFree: () -> Unit,
    onStopSpeaking: () -> Unit,
    onReplayReply: () -> Unit,
    onTestVoice: () -> Unit,
    onSendPrompt: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var status by remember { mutableStateOf(DeviceStatusHelper.readStatus(context)) }
    var syncText by remember { mutableStateOf("Connected • ${authStore.deviceName}") }
    var voiceServiceActive by remember { mutableStateOf(false) }
    var prompt by remember { mutableStateOf("") }

    val quickCommands = listOf(
        "Give me my daily briefing",
        "Check my laptop status",
        "Lock my PC",
        "Open VS Code on my laptop",
        "Open YouTube"
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        // Hero Animated Core Deck
        UltronInfoCard("ULTRON NEURAL CORE") {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                UltronCore(
                    state = coreState,
                    audioLevel = audioLevel,
                    size = 190.dp,
                    onClick = onToggleVoice
                )
                Spacer(Modifier.height(8.dp))
                VoiceWaveform(
                    state = coreState,
                    audioLevel = audioLevel,
                    bars = 26,
                    modifier = Modifier.padding(horizontal = 8.dp)
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = when (coreState) {
                        CoreState.LISTENING -> "Listening... tap core to stop"
                        CoreState.THINKING -> "Processing your directive..."
                        CoreState.SPEAKING -> "Speaking... tap core to interrupt"
                        else -> "Tap the core to speak with ULTRON"
                    },
                    color = UltronMuted,
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace
                )
            }
        }

        // Voice & Quick Action Buttons
        Row(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Button(
                onClick = onToggleVoice,
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (coreState == CoreState.LISTENING) UltronSky else UltronOrange
                )
            ) {
                Icon(
                    if (coreState == CoreState.LISTENING) Icons.Default.MicOff else Icons.Default.Mic,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    if (coreState == CoreState.LISTENING) "Stop Mic" else "Speak",
                    fontWeight = FontWeight.SemiBold
                )
            }

            if (coreState == CoreState.SPEAKING) {
                OutlinedButton(onClick = onStopSpeaking, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Default.Stop, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Mute")
                }
            } else if (lastReply.isNotBlank()) {
                OutlinedButton(onClick = onReplayReply, modifier = Modifier.weight(1f)) {
                    Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Replay")
                }
            } else {
                OutlinedButton(onClick = onTestVoice, modifier = Modifier.weight(1f)) {
                    Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Test Voice")
                }
            }
        }

        // Hands-Free continuous mode & Background voice service toggles
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            OutlinedButton(
                onClick = onToggleHandsFree,
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.outlinedButtonColors(
                    containerColor = if (handsFreeMode) UltronSky.copy(alpha = 0.2f) else Color.Transparent
                )
            ) {
                Text(
                    if (handsFreeMode) "Hands-Free: ON" else "Hands-Free: OFF",
                    fontSize = 11.sp,
                    color = if (handsFreeMode) UltronSky else Color.White
                )
            }
            OutlinedButton(
                onClick = {
                    val intent = Intent(context, UltronForegroundService::class.java)
                    if (voiceServiceActive) {
                        intent.action = UltronForegroundService.ACTION_STOP
                        context.startService(intent)
                        voiceServiceActive = false
                    } else {
                        context.startForegroundService(intent)
                        voiceServiceActive = true
                    }
                },
                modifier = Modifier.weight(1f)
            ) {
                Text(
                    if (voiceServiceActive) "BG Mic: ON" else "BG Mic: OFF",
                    fontSize = 11.sp
                )
            }
        }

        // Quick command input
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            OutlinedTextField(
                value = prompt,
                onValueChange = { prompt = it },
                placeholder = { Text("Type a command...") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            Button(
                enabled = prompt.isNotBlank() && coreState != CoreState.THINKING,
                onClick = {
                    val p = prompt.trim()
                    prompt = ""
                    onSendPrompt(p)
                }
            ) {
                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", modifier = Modifier.size(18.dp))
            }
        }

        // Quick command chips
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            quickCommands.forEach { cmd ->
                AssistChip(
                    onClick = { onSendPrompt(cmd) },
                    label = { Text(cmd, fontSize = 11.sp, color = Color.White) }
                )
            }
        }

        if (voiceFeedback.isNotBlank()) {
            UltronInfoCard("Status Notice") {
                Text(voiceFeedback, color = UltronOrange, fontSize = 12.sp)
            }
        }

        if (liveTranscript.isNotBlank() || lastReply.isNotBlank()) {
            UltronInfoCard("Live Interaction") {
                if (liveTranscript.isNotBlank()) {
                    Text("You: $liveTranscript", color = UltronSky, fontSize = 12.sp)
                }
                if (lastReply.isNotBlank()) {
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "ULTRON: $lastReply",
                        color = Color.White,
                        fontSize = 13.sp,
                        maxLines = 5,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }

        UltronInfoCard("Phone Telemetry") {
            Text(
                "Battery: ${status.batteryPercent}% ${if (status.charging) "(Charging)" else ""} • ${status.networkType}",
                color = Color.White,
                fontSize = 13.sp
            )
            Text("${status.model} (${status.osVersion})", color = UltronMuted, fontSize = 12.sp)
            Spacer(Modifier.height(6.dp))
            OutlinedButton(
                onClick = {
                    scope.launch {
                        status = DeviceStatusHelper.readStatus(context)
                        val res = apiClient.sendHeartbeat(status)
                        if (res.ok && res.data != null) {
                            val cmds = res.data
                            for (i in 0 until cmds.length()) {
                                val cmd = cmds.getJSONObject(i)
                                val cmdId = cmd.getString("id")
                                val action = cmd.getString("action_type")
                                val payload = cmd.optJSONObject("payload") ?: JSONObject()
                                val (ok, msg) = PhoneCommandExecutor.execute(context, action, payload)
                                apiClient.reportCommandResult(
                                    commandId = cmdId,
                                    status = if (ok) "completed" else "failed",
                                    resultMsg = if (ok) msg else null,
                                    errorMsg = if (ok) null else msg
                                )
                            }
                            syncText = "Synced (${cmds.length()} cmd executed)"
                        } else {
                            syncText = res.error ?: "Sync failed"
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Default.Sync, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text("Sync Now ($syncText)", fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun ChatScreen(
    messages: List<Pair<String, String>>,
    coreState: CoreState,
    onSend: (String) -> Unit,
    onToggleVoice: () -> Unit,
    onSpeakText: (String) -> Unit
) {
    var input by remember { mutableStateOf("") }

    Column(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (messages.isEmpty()) {
                item {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 32.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        UltronCore(state = coreState, size = 120.dp, onClick = onToggleVoice)
                        Spacer(Modifier.height(10.dp))
                        Text(
                            "Ask ULTRON anything or tap the core to speak.",
                            color = UltronMuted,
                            fontSize = 13.sp
                        )
                    }
                }
            }
            items(messages) { (role, text) ->
                UltronInfoCard(if (role == "user") "You" else "ULTRON") {
                    Text(text, color = Color.White, fontSize = 14.sp)
                    if (role == "assistant") {
                        Spacer(Modifier.height(4.dp))
                        TextButton(
                            onClick = { onSpeakText(text) },
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp)
                        ) {
                            Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = "Speak", modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Speak", fontSize = 11.sp)
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            IconButton(onClick = onToggleVoice) {
                Icon(
                    if (coreState == CoreState.LISTENING) Icons.Default.MicOff else Icons.Default.Mic,
                    contentDescription = "Voice",
                    tint = if (coreState == CoreState.LISTENING) UltronRed else UltronSky
                )
            }
            OutlinedTextField(
                value = input,
                onValueChange = { input = it },
                placeholder = { Text("Ask ULTRON...") },
                modifier = Modifier.weight(1f)
            )
            Button(
                enabled = coreState != CoreState.THINKING && input.isNotBlank(),
                onClick = {
                    val msg = input.trim()
                    input = ""
                    onSend(msg)
                }
            ) {
                Text("Send")
            }
        }
    }
}

@Composable
private fun DevicesScreen(apiClient: UltronApiClient) {
    val scope = rememberCoroutineScope()
    var devices by remember { mutableStateOf<List<PairedDeviceInfo>>(emptyList()) }
    var feedback by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        val res = apiClient.fetchDevices()
        if (res.ok && res.data != null) devices = res.data else feedback = res.error ?: ""
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Paired Devices", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
        if (feedback.isNotBlank()) Text(feedback, color = UltronSky, fontSize = 12.sp)
        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(devices) { d ->
                UltronInfoCard("${d.name} (${d.platform.uppercase()})") {
                    Text(
                        "Status: ${d.status.uppercase()}" +
                            (d.batteryPercent?.let { " • Battery: $it%" } ?: "") +
                            (d.memoryPercent?.let { " • RAM: $it%" } ?: ""),
                        color = if (d.status == "online") UltronGreen else UltronMuted,
                        fontSize = 12.sp
                    )
                    if (d.platform == "windows") {
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = {
                                scope.launch {
                                    val r = apiClient.sendCommand(d.id, "lock_screen", "Lock ${d.name}")
                                    feedback = r.data ?: r.error ?: ""
                                }
                            }) { Text("Lock PC", fontSize = 12.sp) }
                            OutlinedButton(onClick = {
                                scope.launch {
                                    val r = apiClient.sendCommand(
                                        d.id,
                                        "open_app",
                                        "Open VS Code on ${d.name}",
                                        JSONObject().put("target", "vscode")
                                    )
                                    feedback = r.data ?: r.error ?: ""
                                }
                            }) { Text("VS Code", fontSize = 12.sp) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CallsScreen(authStore: DeviceAuthStore, apiClient: UltronApiClient) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var consent by remember { mutableStateOf(authStore.callScreeningConsent) }
    var calls by remember { mutableStateOf<List<CallEventInfo>>(emptyList()) }
    var statusMsg by remember { mutableStateOf("") }

    val roleManager = remember { context.getSystemService(RoleManager::class.java) }
    var isScreeningHeld by remember {
        mutableStateOf(
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                roleManager?.isRoleHeld(RoleManager.ROLE_CALL_SCREENING) == true
        )
    }

    val roleLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        isScreeningHeld = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
            roleManager?.isRoleHeld(RoleManager.ROLE_CALL_SCREENING) == true
        statusMsg = if (isScreeningHeld) {
            "ULTRON is now set as your Call Screening app."
        } else {
            "Call Screening role was not granted."
        }
    }

    suspend fun refreshCalls() {
        val res = apiClient.fetchCalls()
        if (res.ok && res.data != null) calls = res.data
    }

    LaunchedEffect(Unit) { refreshCalls() }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Phone Call Assistant", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
            OutlinedButton(onClick = { scope.launch { refreshCalls() } }) {
                Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text("Refresh", fontSize = 11.sp)
            }
        }

        UltronInfoCard("Step 1: Enable Call Screening (Missed-Call Logging)") {
            Text(
                if (isScreeningHeld) "Status: ACTIVE — ULTRON can log incoming calls when consented."
                else "Status: NOT ENABLED — Tap below to grant Android Call Screening role.",
                color = if (isScreeningHeld) UltronGreen else UltronOrange,
                fontSize = 12.sp
            )
            Spacer(Modifier.height(6.dp))
            if (!isScreeningHeld && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && roleManager != null) {
                Button(onClick = {
                    val intent = roleManager.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING)
                    roleLauncher.launch(intent)
                }) {
                    Text("Set as Call Screening App", fontSize = 12.sp)
                }
            }
            if (statusMsg.isNotBlank()) {
                Text(statusMsg, color = UltronSky, fontSize = 11.sp)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(
                    checked = consent,
                    onCheckedChange = {
                        consent = it
                        authStore.callScreeningConsent = it
                    }
                )
                Text("Allow consented missed-call logging", color = Color.White, fontSize = 12.sp)
            }
        }

        UltronInfoCard("Step 2: Auto-Answer Unanswered Calls (Important!)") {
            Text(
                "Android strictly blocks apps (including CallScreeningService) from answering SIM calls or speaking into a live cellular call.\n\n" +
                    "To make ULTRON greet callers when you don't pick up and take a voice message, forward unanswered calls from your SIM to a voicemail/Twilio number wired to:\n" +
                    "${authStore.serverUrl}/api/calls/voicemail-webhook",
                color = UltronMuted,
                fontSize = 12.sp
            )
            Spacer(Modifier.height(6.dp))
            Text(
                "Carrier forwarding dial codes (India):\n" +
                    "• Unanswered: *61*<number>#\n" +
                    "• Busy: *67*<number>#\n" +
                    "• Unreachable: *62*<number>#\n" +
                    "• Cancel all: ##002#",
                color = UltronSky,
                fontFamily = FontFamily.Monospace,
                fontSize = 11.sp
            )
        }

        if (calls.isEmpty()) {
            UltronInfoCard("Call & Voicemail Log") {
                Text("No missed calls or voicemails logged yet.", color = UltronMuted, fontSize = 12.sp)
            }
        } else {
            calls.forEach { c ->
                UltronInfoCard(c.callerName ?: c.callerNumber) {
                    Text("${c.callType.uppercase()} • ${c.createdAt}", color = UltronSky, fontSize = 11.sp)
                    c.transcript?.let { Text(it, color = Color.White, fontSize = 12.sp) }
                }
            }
        }
    }
}

@Composable
private fun SettingsScreen(
    authStore: DeviceAuthStore,
    context: android.content.Context,
    onTestVoice: () -> Unit,
    onUnpair: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Settings & Privacy", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
        UltronInfoCard("Voice & Audio Check") {
            Text(
                "If ULTRON is silent, test voice output below and verify Media volume is turned up and Google Speech Services is enabled.",
                color = UltronMuted,
                fontSize = 12.sp
            )
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = onTestVoice) {
                    Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Test Voice", fontSize = 12.sp)
                }
                OutlinedButton(onClick = {
                    try {
                        context.startActivity(Intent("com.android.settings.TTS_SETTINGS"))
                    } catch (_: Exception) {
                        context.startActivity(Intent(Settings.ACTION_SETTINGS))
                    }
                }) {
                    Text("TTS Settings", fontSize = 12.sp)
                }
            }
        }
        UltronInfoCard("Connection") {
            Text("Server: ${authStore.serverUrl}", color = Color.White, fontSize = 12.sp)
            Text("Device: ${authStore.deviceName}", color = UltronSky, fontSize = 12.sp)
            Text("ID: ${authStore.deviceId ?: "Not paired"}", color = UltronMuted, fontSize = 11.sp)
        }
        UltronInfoCard("Realme / ColorOS Battery Guidance") {
            Text(
                "To keep ULTRON voice & heartbeat reliable on Realme 12+, set Battery Usage to 'Unrestricted' and lock ULTRON in Recent Apps if desired.",
                color = UltronMuted,
                fontSize = 12.sp
            )
            Spacer(Modifier.height(8.dp))
            OutlinedButton(onClick = {
                val intent = Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", context.packageName, null)
                )
                context.startActivity(intent)
            }) {
                Text("Open App Battery Settings")
            }
        }
        Button(
            onClick = onUnpair,
            colors = ButtonDefaults.buttonColors(containerColor = UltronRed)
        ) {
            Text("Unpair This Device")
        }
    }
}

@Composable
private fun UltronInfoCard(title: String, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(UltronCard, RoundedCornerShape(14.dp))
            .border(1.dp, UltronSky.copy(alpha = 0.2f), RoundedCornerShape(14.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Text(title, color = UltronOrange, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, fontFamily = FontFamily.Monospace)
        content()
    }
}

private fun tryHandleLocalPhoneCommand(context: android.content.Context, raw: String): String? {
    val text = raw.trim().lowercase()

    fun launchPackageOrUrl(pkg: String, fallbackUrl: String?, label: String): String {
        val launchIntent = context.packageManager.getLaunchIntentForPackage(pkg)
        if (launchIntent != null) {
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(launchIntent)
            return "Opening $label."
        }
        if (fallbackUrl != null) {
            val webIntent = Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(webIntent)
            return "Opening $label in browser."
        }
        return "$label is not installed on this phone."
    }

    // "search youtube for ..."
    val ytSearch = Regex("^(?:search|play)\\s+(?:on\\s+)?youtube\\s+(?:for\\s+)?(.+)$").find(text)
    if (ytSearch != null) {
        val query = ytSearch.groupValues[1].trim()
        val encoded = Uri.encode(query)
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=$encoded")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "Searching YouTube for $query."
    }

    // "open/launch/start <target>"
    val openMatch = Regex("^(?:please\\s+)?(?:open|launch|start)\\s+(.+?)(?:\\s+(?:app|on\\s+(?:my\\s+)?phone))?$").find(text)
    if (openMatch != null) {
        val target = openMatch.groupValues[1].trim().replace(Regex("[.!?]+$"), "")
        return when {
            target == "youtube music" || target == "yt music" ->
                launchPackageOrUrl("com.google.android.apps.youtube.music", "https://music.youtube.com", "YouTube Music")
            target.contains("youtube") || target == "yt" ->
                launchPackageOrUrl("com.google.android.youtube", "https://www.youtube.com", "YouTube")
            target.contains("chrome") || target == "browser" ->
                launchPackageOrUrl("com.android.chrome", "https://www.google.com", "Chrome")
            target.contains("whatsapp") ->
                launchPackageOrUrl("com.whatsapp", null, "WhatsApp")
            target.contains("instagram") || target == "insta" ->
                launchPackageOrUrl("com.instagram.android", "https://www.instagram.com", "Instagram")
            target.contains("spotify") ->
                launchPackageOrUrl("com.spotify.music", "https://open.spotify.com", "Spotify")
            target.contains("gmail") || target == "mail" || target == "email" ->
                launchPackageOrUrl("com.google.android.gm", "https://mail.google.com", "Gmail")
            target.contains("maps") ->
                launchPackageOrUrl("com.google.android.apps.maps", "https://maps.google.com", "Google Maps")
            target.contains("settings") -> {
                context.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                "Opening Settings."
            }
            target.contains("camera") -> {
                context.startActivity(
                    Intent(android.provider.MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
                "Opening Camera."
            }
            target.contains("dialer") || target == "phone" -> {
                context.startActivity(Intent(Intent.ACTION_DIAL).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                "Opening Phone dialer."
            }
            target.contains("calculator") || target == "calc" -> {
                val intent = Intent(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_APP_CALCULATOR)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                try {
                    context.startActivity(intent)
                    "Opening Calculator."
                } catch (_: Exception) {
                    null
                }
            }
            target.startsWith("http://") || target.startsWith("https://") -> {
                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(target)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                "Opening website."
            }
            target.contains(".") && !target.contains(" ") -> {
                context.startActivity(
                    Intent(Intent.ACTION_VIEW, Uri.parse("https://$target")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
                "Opening $target."
            }
            else -> null
        }
    }

    // "call <digits>"
    val callMatch = Regex("^(?:please\\s+)?call\\s+([+0-9\\s-]{5,})$").find(text)
    if (callMatch != null) {
        val number = callMatch.groupValues[1].replace(Regex("\\s+"), "")
        context.startActivity(
            Intent(Intent.ACTION_DIAL, Uri.parse("tel:$number")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        return "Opening dialer for $number."
    }

    return null
}

private data class RemotePcIntent(
    val action: String,
    val summary: String,
    val payload: JSONObject = JSONObject()
)

private fun parseRemotePcCommand(lower: String): RemotePcIntent? {
    val mentionsPc = lower.contains("laptop") || lower.contains(" pc") || lower.endsWith("pc") || lower.contains("computer")
    if (!mentionsPc) return null

    return when {
        lower.contains("status") || lower.contains("battery") || lower.contains("ram") || lower.contains("online") ->
            RemotePcIntent("status", "Check status")

        lower.contains("lock") ->
            RemotePcIntent("lock_screen", "Lock screen")

        lower.contains("sleep") ->
            RemotePcIntent("sleep_device", "Sleep")

        lower.contains("restart") || lower.contains("reboot") ->
            RemotePcIntent("restart_device", "Restart")

        lower.contains("shut down") || lower.contains("shutdown") ->
            RemotePcIntent("shutdown_device", "Shut down")

        lower.contains("vs code") || lower.contains("vscode") ->
            RemotePcIntent("open_app", "Open VS Code", JSONObject().put("target", "vscode"))

        lower.contains("chrome") ->
            RemotePcIntent("open_app", "Open Chrome", JSONObject().put("target", "chrome"))

        lower.contains("edge") ->
            RemotePcIntent("open_app", "Open Edge", JSONObject().put("target", "edge"))

        lower.contains("notepad") ->
            RemotePcIntent("open_app", "Open Notepad", JSONObject().put("target", "notepad"))

        lower.contains("calculator") || lower.contains("calc") ->
            RemotePcIntent("open_app", "Open Calculator", JSONObject().put("target", "calculator"))

        lower.contains("explorer") || lower.contains("files") ->
            RemotePcIntent("open_app", "Open Explorer", JSONObject().put("target", "explorer"))

        lower.contains("settings") ->
            RemotePcIntent("open_app", "Open Settings", JSONObject().put("target", "settings"))

        else -> null
    }
}
