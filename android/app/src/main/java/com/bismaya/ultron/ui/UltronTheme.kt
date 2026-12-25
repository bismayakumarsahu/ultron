package com.bismaya.ultron.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val UltronBg = Color(0xFF030712)
val UltronSurface = Color(0xFF071120)
val UltronCard = Color(0xFF0B172A)
val UltronOrange = Color(0xFFF97316)
val UltronSky = Color(0xFF38BDF8)
val UltronGreen = Color(0xFF22C55E)
val UltronRed = Color(0xFFEF4444)
val UltronMuted = Color(0xFF94A3B8)

private val UltronDarkScheme = darkColorScheme(
    primary = UltronOrange,
    secondary = UltronSky,
    background = UltronBg,
    surface = UltronSurface,
    onPrimary = Color.White,
    onSecondary = Color(0xFF04121F),
    onBackground = Color(0xFFF1F5F9),
    onSurface = Color(0xFFF1F5F9)
)

@Composable
fun UltronTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = UltronDarkScheme,
        content = content
    )
}
