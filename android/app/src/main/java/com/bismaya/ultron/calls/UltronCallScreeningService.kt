package com.bismaya.ultron.calls

import android.telecom.Call
import android.telecom.CallScreeningService
import com.bismaya.ultron.data.DeviceAuthStore
import com.bismaya.ultron.data.UltronApiClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Optional, user-controlled Android CallScreeningService.
 *
 * IMPORTANT ANDROID PLATFORM LIMITATION:
 * CallScreeningService CANNOT answer ordinary cellular SIM calls or play an
 * audio greeting ("Hello, Bismaya is currently busy...") into the voice uplink.
 * To play a custom greeting and take messages, configure carrier conditional
 * call forwarding (*61* / *62* / *67*) to your carrier voicemail or an optional
 * cloud telephony number connected to ULTRON's voicemail API.
 *
 * This service NEVER records calls. It only logs incoming/missed call metadata
 * when the user has explicitly enabled consent in Settings.
 */
class UltronCallScreeningService : CallScreeningService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onScreenCall(callDetails: Call.Details) {
        val store = DeviceAuthStore(applicationContext)
        val response = CallResponse.Builder()
            .setDisallowCall(false)
            .setRejectCall(false)
            .setSkipCallLog(false)
            .setSkipNotification(false)
            .build()

        // Always allow the call through — never silently block or secretly record.
        respondToCall(callDetails, response)

        if (!store.isPaired() || !store.callScreeningConsent) return
        if (callDetails.callDirection != Call.Details.DIRECTION_INCOMING) return

        val callerNumber = callDetails.handle?.schemeSpecificPart ?: "Unknown"
        val api = UltronApiClient(store)
        scope.launch {
            api.logCallEvent(
                callerNumber = callerNumber,
                callType = "screened",
                consentVerified = true
            )
        }
    }
}
