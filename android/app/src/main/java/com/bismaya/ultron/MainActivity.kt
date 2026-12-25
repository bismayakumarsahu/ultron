package com.bismaya.ultron

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bismaya.ultron.data.*
import com.bismaya.ultron.ui.*
import com.bismaya.ultron.voice.UltronForegroundService
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { /* User explicitly controls mic/notification permissions */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val authStore = DeviceAuthStore(applicationContext)
        val apiClient = UltronApiClient(authStore)

        permissionLauncher.launch(
            arrayOf(
                Manifest.permission.POST_NOTIFICATIONS,
                Manifest.permission.RECORD_AUDIO
            )
        )

        setContent {
            UltronTheme {
                UltronApp(authStore = authStore, apiClient = apiClient)
            }
        }
    }
}

@Composable
private fun UltronApp(authStore: DeviceAuthStore, apiClient: UltronApiClient) {
    var paired by remember { mutableStateOf(authStore.isPaired()) }
    var tab by remember { mutableStateOf(0) }
    val context = LocalContext.current

    if (!paired) {
        PairingScreen(
            authStore = authStore,
            apiClient = apiClient,
            onPaired = { paired = true }
        )
        return
    }

    Scaffold(
        containerColor = UltronBg,
        bottomBar = {
            NavigationBar(containerColor = UltronSurface) {
                val items = listOf(
                    Triple("Home", Icons.Default.Home, 0),
                    Triple("Chat", Icons.Default.Chat, 1),
                    Triple("Devices", Icons.Default.Devices, 2),
                    Triple("Calls", Icons.Default.PhoneMissed, 3),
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
                0 -> HomeScreen(authStore, apiClient)
                1 -> ChatScreen(apiClient)
                2 -> DevicesScreen(apiClient)
                3 -> CallsScreen(authStore, apiClient)
                4 -> SettingsScreen(authStore, context, onUnpair = {
                    authStore.clearPairing()
                    paired = false
                })
            }
        }
    }
}

@Composable
private fun PairingScreen(
    authStore: DeviceAuthStore,
    apiClient: UltronApiClient,
    onPaired: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var serverUrl by remember { mutableStateOf(authStore.serverUrl) }
    var code by remember { mutableStateOf("") }
    var name by remember { mutableStateOf(authStore.deviceName) }
    var status by remember { mutableStateOf("Enter the 6-digit pairing code from ULTRON Web/Desktop.") }
    var busy by remember { mutableStateOf(false) }
    val context = LocalContext.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(UltronBg)
            .padding(24.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text("ULTRON", color = Color.White, fontSize = 32.sp, fontWeight = FontWeight.Bold, letterSpacing = 6.sp)
        Text("SECURE DEVICE PAIRING", color = UltronSky, fontFamily = FontFamily.Monospace, fontSize = 11.sp)
        Spacer(Modifier.height(24.dp))

        OutlinedTextField(
            value = serverUrl,
            onValueChange = { serverUrl = it },
            label = { Text("ULTRON Cloud / Server URL") },
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = name,
            onValueChange = { name = it },
            label = { Text("Device Name") },
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = code,
            onValueChange = { if (it.length <= 6) code = it.filter(Char::isDigit) },
            label = { Text("6-Digit Pairing Code") },
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(16.dp))

        Button(
            onClick = {
                scope.launch {
                    busy = true
                    authStore.serverUrl = serverUrl
                    val model = DeviceStatusHelper.readStatus(context).model
                    val res = apiClient.pairDevice(code, name, model)
                    busy = false
                    if (res.ok) onPaired() else status = res.error ?: "Pairing failed."
                }
            },
            enabled = !busy && code.length == 6,
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(if (busy) "Pairing..." else "Pair Device")
        }
        Spacer(Modifier.height(12.dp))
        Text(status, color = UltronMuted, fontSize = 12.sp)
    }
}

@Composable
private fun HomeScreen(authStore: DeviceAuthStore, apiClient: UltronApiClient) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var status by remember { mutableStateOf(DeviceStatusHelper.readStatus(context)) }
    var syncText by remember { mutableStateOf("Ready to sync") }
    var voiceActive by remember { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("ULTRON COMMAND", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 20.sp, letterSpacing = 2.sp)
        Text("Paired as ${authStore.deviceName}", color = UltronSky, fontSize = 12.sp, fontFamily = FontFamily.Monospace)

        UltronInfoCard("Phone Telemetry") {
            Text("Battery: ${status.batteryPercent}% ${if (status.charging) "(Charging)" else ""}", color = Color.White)
            Text("Network: ${status.networkType}", color = UltronMuted, fontSize = 13.sp)
            Text("Device: ${status.model} (${status.osVersion})", color = UltronMuted, fontSize = 12.sp)
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            Button(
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
                            syncText = "Heartbeat synced (${cmds.length()} cmd executed)"
                        } else {
                            syncText = res.error ?: "Sync failed"
                        }
                    }
                },
                modifier = Modifier.weight(1f)
            ) {
                Text("Sync Now")
            }
            OutlinedButton(
                onClick = {
                    val intent = Intent(context, UltronForegroundService::class.java)
                    if (voiceActive) {
                        intent.action = UltronForegroundService.ACTION_STOP
                        context.startService(intent)
                        voiceActive = false
                    } else {
                        context.startForegroundService(intent)
                        voiceActive = true
                    }
                },
                modifier = Modifier.weight(1f)
            ) {
                Text(if (voiceActive) "Stop Mic" else "Start Mic")
            }
        }
        Text(syncText, color = UltronMuted, fontSize = 12.sp)
    }
}

@Composable
private fun ChatScreen(apiClient: UltronApiClient) {
    val scope = rememberCoroutineScope()
    var input by remember { mutableStateOf("") }
    var conversationId by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val messages = remember { mutableStateListOf<Pair<String, String>>() }

    Column(modifier = Modifier.fillMaxSize()) {
        LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(messages) { (role, text) ->
                UltronInfoCard(if (role == "user") "You" else "ULTRON") {
                    Text(text, color = Color.White, fontSize = 14.sp)
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = input,
                onValueChange = { input = it },
                placeholder = { Text("Ask ULTRON...") },
                modifier = Modifier.weight(1f)
            )
            Button(
                enabled = !busy && input.isNotBlank(),
                onClick = {
                    val msg = input.trim()
                    input = ""
                    messages.add("user" to msg)
                    scope.launch {
                        busy = true
                        val res = apiClient.sendChat(msg, conversationId)
                        busy = false
                        if (res.ok && res.data != null) {
                            conversationId = res.data.first
                            messages.add("assistant" to res.data.second)
                        } else {
                            messages.add("assistant" to (res.error ?: "Error"))
                        }
                    }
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
    var consent by remember { mutableStateOf(authStore.callScreeningConsent) }
    var calls by remember { mutableStateOf<List<CallEventInfo>>(emptyList()) }

    LaunchedEffect(Unit) {
        val res = apiClient.fetchCalls()
        if (res.ok && res.data != null) calls = res.data
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Phone Call Assistant", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
        UltronInfoCard("Important Android Limitation") {
            Text(
                "Android CallScreeningService cannot answer SIM calls or play audio greetings. " +
                    "Use carrier conditional call forwarding (*61* / *62* / *67*) to your voicemail or a cloud telephony number for the greeting. ULTRON never secretly records calls.",
                color = UltronMuted,
                fontSize = 12.sp
            )
            Spacer(Modifier.height(8.dp))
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
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(calls) { c ->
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
    onUnpair: () -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Settings & Privacy", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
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
