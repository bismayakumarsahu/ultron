package com.bismaya.ultron.voice

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.Locale
import java.util.UUID

/**
 * Handles on-device Speech-to-Text (SpeechRecognizer) and Text-to-Speech
 * (ElevenLabs MP3 playback via MediaPlayer with reliable Android TTS fallback).
 *
 * Uses synchronous main-thread cleanup helpers (never posting stop*() behind
 * start*()), USAGE_MEDIA audio attributes, a pending utterance queue while TTS
 * initializes, and Google TTS engine fallback.
 */
class UltronVoiceEngine(private val context: Context) : TextToSpeech.OnInitListener {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var speechRecognizer: SpeechRecognizer? = null
    private var tts: TextToSpeech? = null
    private var triedGoogleTtsFallback = false
    private var ttsReady = false
    var lastInitError: String? = null
        private set

    private var pendingSpeechText: String? = null
    private var mediaPlayer: MediaPlayer? = null
    private var activeTempFile: File? = null

    private var onSpeakingStarted: (() -> Unit)? = null
    private var onSpeakingFinished: (() -> Unit)? = null
    private var onSpeakingError: ((String) -> Unit)? = null
    private var onAudioLevel: ((Float) -> Unit)? = null

    private val speechAudioAttributes: AudioAttributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()

    init {
        initTts(enginePackage = null)
    }

    private fun runOnMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            block()
        } else {
            mainHandler.post(block)
        }
    }

    private fun initTts(enginePackage: String?) {
        try {
            tts?.shutdown()
        } catch (_: Exception) {
        }
        ttsReady = false
        try {
            tts = if (enginePackage != null) {
                TextToSpeech(context.applicationContext, this, enginePackage)
            } else {
                TextToSpeech(context.applicationContext, this)
            }
        } catch (e: Exception) {
            lastInitError = e.message ?: "Failed to create TextToSpeech engine."
            ttsReady = false
        }
    }

    override fun onInit(status: Int) {
        runOnMain {
            if (status == TextToSpeech.SUCCESS) {
                val engine = tts ?: return@runOnMain
                engine.setAudioAttributes(speechAudioAttributes)

                val indiaLocale = Locale.Builder().setLanguage("en").setRegion("IN").build()
                var langResult = engine.setLanguage(indiaLocale)
                if (langResult == TextToSpeech.LANG_MISSING_DATA || langResult == TextToSpeech.LANG_NOT_SUPPORTED) {
                    langResult = engine.setLanguage(Locale.getDefault())
                }
                if (langResult == TextToSpeech.LANG_MISSING_DATA || langResult == TextToSpeech.LANG_NOT_SUPPORTED) {
                    engine.setLanguage(Locale.US)
                }

                engine.setSpeechRate(1.0f)
                engine.setPitch(0.96f)
                engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {
                        runOnMain {
                            onSpeakingStarted?.invoke()
                            onAudioLevel?.invoke(0.65f)
                        }
                    }

                    override fun onDone(utteranceId: String?) {
                        runOnMain {
                            onAudioLevel?.invoke(0f)
                            onSpeakingFinished?.invoke()
                        }
                    }

                    @Deprecated("Deprecated in Java")
                    override fun onError(utteranceId: String?) {
                        runOnMain {
                            onAudioLevel?.invoke(0f)
                            onSpeakingError?.invoke("Phone TTS playback failed.")
                            onSpeakingFinished?.invoke()
                        }
                    }
                })

                ttsReady = true
                lastInitError = null

                // Speak any utterance that was requested before initialization finished
                val queued = pendingSpeechText
                pendingSpeechText = null
                if (!queued.isNullOrBlank()) {
                    speakWithSystemTts(queued)
                }
            } else if (!triedGoogleTtsFallback) {
                triedGoogleTtsFallback = true
                initTts("com.google.android.tts")
            } else {
                ttsReady = false
                lastInitError = "Text-to-Speech engine unavailable. Check Settings → Languages → Text-to-speech output."
                val queued = pendingSpeechText
                pendingSpeechText = null
                if (!queued.isNullOrBlank()) {
                    onSpeakingError?.invoke(lastInitError!!)
                    onSpeakingFinished?.invoke()
                }
            }
        }
    }

    fun isMediaVolumeMuted(): Boolean {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
        return am.getStreamVolume(AudioManager.STREAM_MUSIC) == 0
    }

    fun startListening(
        onPartial: (String) -> Unit,
        onFinal: (String) -> Unit,
        onError: (String) -> Unit,
        onRms: (Float) -> Unit
    ) {
        runOnMain {
            // Stop synchronously BEFORE creating the new SpeechRecognizer
            stopSpeakingNow()
            stopListeningNow()

            if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                onError("Speech recognition unavailable. Install or enable Google Speech Services.")
                return@runOnMain
            }

            val recognizer = SpeechRecognizer.createSpeechRecognizer(context)
            speechRecognizer = recognizer

            recognizer.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    onRms(0.15f)
                }

                override fun onBeginningOfSpeech() {
                    onRms(0.4f)
                }

                override fun onRmsChanged(rmsdB: Float) {
                    val level = ((rmsdB + 2f) / 12f).coerceIn(0f, 1f)
                    onRms(level)
                }

                override fun onBufferReceived(buffer: ByteArray?) {}

                override fun onEndOfSpeech() {
                    onRms(0.1f)
                }

                override fun onError(error: Int) {
                    onRms(0f)
                    val msg = when (error) {
                        SpeechRecognizer.ERROR_AUDIO -> "Audio recording error."
                        SpeechRecognizer.ERROR_CLIENT -> "Speech client error."
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission required."
                        SpeechRecognizer.ERROR_NETWORK -> "Network error during speech recognition."
                        SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Speech recognition network timeout."
                        SpeechRecognizer.ERROR_NO_MATCH -> "Didn't catch that. Tap the core and try again."
                        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Speech recognizer is busy."
                        SpeechRecognizer.ERROR_SERVER -> "Speech server error."
                        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech detected."
                        else -> "Speech error ($error)."
                    }
                    cleanupRecognizer()
                    onError(msg)
                }

                override fun onResults(results: Bundle?) {
                    onRms(0f)
                    val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val text = matches?.firstOrNull()?.trim().orEmpty()
                    cleanupRecognizer()
                    if (text.isNotEmpty()) {
                        onFinal(text)
                    } else {
                        onError("No speech recognized.")
                    }
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val text = matches?.firstOrNull()?.trim().orEmpty()
                    if (text.isNotEmpty()) {
                        onPartial(text)
                    }
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })

            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-IN")
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            }

            try {
                recognizer.startListening(intent)
            } catch (e: Exception) {
                cleanupRecognizer()
                onError(e.message ?: "Failed to start microphone listening.")
            }
        }
    }

    private fun stopListeningNow() {
        try {
            speechRecognizer?.stopListening()
            speechRecognizer?.cancel()
        } catch (_: Exception) {
        }
        cleanupRecognizer()
    }

    fun stopListening() {
        runOnMain { stopListeningNow() }
    }

    private fun cleanupRecognizer() {
        try {
            speechRecognizer?.destroy()
        } catch (_: Exception) {
        }
        speechRecognizer = null
    }

    /**
     * Plays ElevenLabs audio bytes if provided; otherwise falls back to on-device Android TTS.
     */
    fun speak(
        text: String,
        elevenLabsAudio: ByteArray? = null,
        onStart: () -> Unit = {},
        onLevel: (Float) -> Unit = {},
        onDone: () -> Unit = {},
        onError: (String) -> Unit = {}
    ) {
        runOnMain {
            // Stop synchronously BEFORE starting the new MediaPlayer or TTS utterance
            stopSpeakingNow()
            onSpeakingStarted = onStart
            onAudioLevel = onLevel
            onSpeakingFinished = onDone
            onSpeakingError = onError

            if (isMediaVolumeMuted()) {
                onError("Phone media volume is muted (0%). Turn up Media volume to hear ULTRON.")
            }

            if (elevenLabsAudio != null && elevenLabsAudio.isNotEmpty()) {
                try {
                    val tmp = File(context.cacheDir, "ultron_tts_${System.currentTimeMillis()}.mp3")
                    FileOutputStream(tmp).use { it.write(elevenLabsAudio) }
                    activeTempFile = tmp

                    val mp = MediaPlayer()
                    mp.setAudioAttributes(speechAudioAttributes)
                    FileInputStream(tmp).use { fis ->
                        mp.setDataSource(fis.fd)
                    }
                    mp.setOnPreparedListener {
                        runOnMain {
                            onStart()
                            onLevel(0.75f)
                            it.start()
                        }
                    }
                    mp.setOnCompletionListener {
                        runOnMain {
                            releaseMediaPlayerOnly()
                            onLevel(0f)
                            onDone()
                        }
                    }
                    mp.setOnErrorListener { _, _, _ ->
                        runOnMain {
                            releaseMediaPlayerOnly()
                            speakWithSystemTts(text)
                        }
                        true
                    }
                    mediaPlayer = mp
                    mp.prepareAsync()
                    return@runOnMain
                } catch (_: Exception) {
                    releaseMediaPlayerOnly()
                    // Fall through to system TTS
                }
            }

            speakWithSystemTts(text)
        }
    }

    private fun speakWithSystemTts(text: String) {
        val cleanText = text
            .replace(Regex("```[\\s\\S]*?```"), " code block omitted ")
            .replace(Regex("[#*_`>]+"), "")
            .replace(Regex("\\s+"), " ")
            .trim()
            .take(1200)

        if (cleanText.isBlank()) {
            onAudioLevel?.invoke(0f)
            onSpeakingFinished?.invoke()
            return
        }

        if (!ttsReady) {
            if (lastInitError != null) {
                onSpeakingError?.invoke(lastInitError!!)
                onAudioLevel?.invoke(0f)
                onSpeakingFinished?.invoke()
            } else {
                // Still initializing — queue it so it speaks automatically in onInit()
                pendingSpeechText = cleanText
            }
            return
        }

        val id = UUID.randomUUID().toString()
        val params = Bundle().apply {
            putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f)
        }
        val result = tts?.speak(cleanText, TextToSpeech.QUEUE_FLUSH, params, id)
        if (result == TextToSpeech.ERROR) {
            onSpeakingError?.invoke("Phone TTS failed to speak. Check Google Speech Services / TTS settings.")
            onAudioLevel?.invoke(0f)
            onSpeakingFinished?.invoke()
        }
    }

    private fun releaseMediaPlayerOnly() {
        try {
            mediaPlayer?.stop()
        } catch (_: Exception) {
        }
        try {
            mediaPlayer?.release()
        } catch (_: Exception) {
        }
        mediaPlayer = null

        activeTempFile?.let { file ->
            try {
                if (file.exists()) file.delete()
            } catch (_: Exception) {
            }
        }
        activeTempFile = null
    }

    private fun stopSpeakingNow() {
        pendingSpeechText = null
        releaseMediaPlayerOnly()
        try {
            tts?.stop()
        } catch (_: Exception) {
        }
    }

    fun stopSpeaking() {
        runOnMain { stopSpeakingNow() }
    }

    fun release() {
        runOnMain {
            stopSpeakingNow()
            stopListeningNow()
            try {
                tts?.shutdown()
            } catch (_: Exception) {
            }
            tts = null
        }
    }
}
