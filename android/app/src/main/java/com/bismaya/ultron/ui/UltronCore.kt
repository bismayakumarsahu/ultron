package com.bismaya.ultron.ui

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.PI
import kotlin.math.sin

enum class CoreState(
    val color: Color,
    val ring: Color,
    val statusLabel: String,
    val rotationDurationMs: Int
) {
    IDLE(
        color = Color(0xFFEF4444),
        ring = Color(0xFFF87171),
        statusLabel = "STANDBY",
        rotationDurationMs = 14000
    ),
    LISTENING(
        color = Color(0xFF38BDF8),
        ring = Color(0xFF7DD3FC),
        statusLabel = "LISTENING",
        rotationDurationMs = 3600
    ),
    THINKING(
        color = Color(0xFFF97316),
        ring = Color(0xFFFDBA74),
        statusLabel = "PROCESSING",
        rotationDurationMs = 2400
    ),
    SPEAKING(
        color = Color(0xFFDC2626),
        ring = Color(0xFFFECACA),
        statusLabel = "SPEAKING",
        rotationDurationMs = 4500
    ),
    ERROR(
        color = Color(0xFFFF2D2D),
        ring = Color(0xFFFF8A8A),
        statusLabel = "ALERT",
        rotationDurationMs = 8000
    )
}

@Composable
fun UltronCore(
    state: CoreState,
    audioLevel: Float = 0f,
    size: Dp = 200.dp,
    label: String? = null,
    showStatus: Boolean = true,
    onClick: (() -> Unit)? = null
) {
    val infiniteTransition = rememberInfiniteTransition(label = "ultronCore")

    val outerAngle by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(state.rotationDurationMs, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "outerRing"
    )

    val innerAngle by infiniteTransition.animateFloat(
        initialValue = 360f,
        targetValue = 0f,
        animationSpec = infiniteRepeatable(
            animation = tween((state.rotationDurationMs * 0.72f).toInt(), easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "innerRing"
    )

    val pulse by infiniteTransition.animateFloat(
        initialValue = 0.92f,
        targetValue = 1.08f,
        animationSpec = infiniteRepeatable(
            animation = tween(if (state == CoreState.SPEAKING) 550 else 1800, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "corePulse"
    )

    val clampedAudio = audioLevel.coerceIn(0f, 1f)
    val dynamicScale = pulse + (clampedAudio * 0.16f)

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        val clickModifier = if (onClick != null) {
            Modifier.clickable(
                indication = null,
                interactionSource = remember { MutableInteractionSource() },
                onClick = onClick
            )
        } else {
            Modifier
        }

        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(size)
                .then(clickModifier)
        ) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val canvasSize = this.size.minDimension
                val center = Offset(this.size.width / 2f, this.size.height / 2f)
                val baseRadius = canvasSize / 2f

                // Ambient radial energy field
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            state.color.copy(alpha = (0.38f + clampedAudio * 0.25f).coerceAtMost(0.7f)),
                            state.ring.copy(alpha = 0.12f),
                            Color.Transparent
                        ),
                        center = center,
                        radius = baseRadius * (0.98f + clampedAudio * 0.08f)
                    ),
                    radius = baseRadius,
                    center = center
                )

                // Outer dashed telemetry ring
                rotate(degrees = outerAngle, pivot = center) {
                    val r1 = baseRadius * 0.88f
                    val stroke1 = baseRadius * 0.018f
                    val topLeft1 = Offset(center.x - r1, center.y - r1)
                    val sz1 = Size(r1 * 2, r1 * 2)
                    val segments = listOf(0f to 52f, 70f to 28f, 114f to 56f, 186f to 36f, 240f to 62f, 320f to 22f)
                    segments.forEach { (start, sweep) ->
                        drawArc(
                            color = state.ring.copy(alpha = 0.72f),
                            startAngle = start,
                            sweepAngle = sweep,
                            useCenter = false,
                            topLeft = topLeft1,
                            size = sz1,
                            style = Stroke(width = stroke1, cap = StrokeCap.Round)
                        )
                    }

                    // Thick outer tactical ring
                    val r2 = baseRadius * 0.76f
                    val stroke2 = baseRadius * 0.032f
                    val topLeft2 = Offset(center.x - r2, center.y - r2)
                    val sz2 = Size(r2 * 2, r2 * 2)
                    listOf(10f to 88f, 128f to 74f, 232f to 96f).forEach { (start, sweep) ->
                        drawArc(
                            color = state.color.copy(alpha = 0.92f),
                            startAngle = start,
                            sweepAngle = sweep,
                            useCenter = false,
                            topLeft = topLeft2,
                            size = sz2,
                            style = Stroke(width = stroke2, cap = StrokeCap.Round)
                        )
                    }
                }

                // Counter-rotating inner tactical ring
                rotate(degrees = innerAngle, pivot = center) {
                    val r3 = baseRadius * 0.62f
                    val stroke3 = baseRadius * 0.016f
                    val topLeft3 = Offset(center.x - r3, center.y - r3)
                    val sz3 = Size(r3 * 2, r3 * 2)
                    for (i in 0 until 12) {
                        drawArc(
                            color = state.ring.copy(alpha = 0.75f),
                            startAngle = i * 30f,
                            sweepAngle = 14f,
                            useCenter = false,
                            topLeft = topLeft3,
                            size = sz3,
                            style = Stroke(width = stroke3, cap = StrokeCap.Round)
                        )
                    }

                    val r4 = baseRadius * 0.50f
                    val stroke4 = baseRadius * 0.042f
                    val topLeft4 = Offset(center.x - r4, center.y - r4)
                    val sz4 = Size(r4 * 2, r4 * 2)
                    listOf(0f to 62f, 92f to 62f, 184f to 62f, 274f to 62f).forEach { (start, sweep) ->
                        drawArc(
                            color = state.color,
                            startAngle = start,
                            sweepAngle = sweep,
                            useCenter = false,
                            topLeft = topLeft4,
                            size = sz4,
                            style = Stroke(width = stroke4, cap = StrokeCap.Round)
                        )
                    }
                }

                // Pulsing Neural Iris
                val irisRadius = baseRadius * 0.34f * dynamicScale
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color(0xFFFFF7ED),
                            state.color,
                            Color(0xFF0C1F3D),
                            Color(0xFF02050B)
                        ),
                        center = Offset(center.x - irisRadius * 0.12f, center.y - irisRadius * 0.12f),
                        radius = irisRadius * 1.15f
                    ),
                    radius = irisRadius,
                    center = center
                )
                drawCircle(
                    color = state.ring.copy(alpha = 0.75f),
                    radius = irisRadius,
                    center = center,
                    style = Stroke(width = baseRadius * 0.014f)
                )

                // Dark core ring
                val pupilRingRadius = baseRadius * 0.17f * dynamicScale
                drawCircle(
                    color = Color(0xFF02050B).copy(alpha = 0.85f),
                    radius = pupilRingRadius,
                    center = center
                )
                drawCircle(
                    color = Color(0xFF7DD3FC).copy(alpha = 0.75f),
                    radius = pupilRingRadius,
                    center = center,
                    style = Stroke(width = baseRadius * 0.012f)
                )

                // Inner pupil
                val pupilColor = if (state == CoreState.LISTENING) Color(0xFF7DD3FC) else Color(0xFFFDBA74)
                drawCircle(
                    color = pupilColor,
                    radius = baseRadius * 0.08f * dynamicScale,
                    center = center
                )
            }
        }

        if (showStatus) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Canvas(modifier = Modifier.size(8.dp)) {
                    drawCircle(color = state.color)
                }
                Text(
                    text = label ?: state.statusLabel,
                    color = Color(0xFF7DD3FC),
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 3.sp
                )
            }
        }
    }
}

@Composable
fun VoiceWaveform(
    state: CoreState,
    audioLevel: Float,
    bars: Int = 24,
    modifier: Modifier = Modifier
) {
    val infiniteTransition = rememberInfiniteTransition(label = "waveform")
    val phase by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = (2f * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(900, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "wavePhase"
    )

    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(32.dp)
    ) {
        val step = size.width / bars
        val barWidth = (step * 0.55f).coerceAtLeast(3f)
        val active = state == CoreState.LISTENING || state == CoreState.SPEAKING || state == CoreState.THINKING

        for (i in 0 until bars) {
            val norm = i.toFloat() / bars
            val wave = ((sin(phase + norm * 6.5f) + 1f) / 2f)
            val amplitude = if (active) {
                (0.22f + wave * 0.45f + audioLevel.coerceIn(0f, 1f) * 0.5f).coerceAtMost(1f)
            } else {
                0.12f + wave * 0.10f
            }
            val barHeight = size.height * amplitude
            val x = i * step + (step - barWidth) / 2f
            val y = (size.height - barHeight) / 2f

            drawLine(
                color = if (active) state.color else state.ring.copy(alpha = 0.35f),
                start = Offset(x + barWidth / 2f, y),
                end = Offset(x + barWidth / 2f, y + barHeight),
                strokeWidth = barWidth,
                cap = StrokeCap.Round
            )
        }
    }
}
