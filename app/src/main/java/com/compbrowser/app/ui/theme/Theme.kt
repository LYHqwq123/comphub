package com.compbrowser.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val LightColors = lightColorScheme(
    primary = Color(0xFF23664D),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFDCEDE3),
    onPrimaryContainer = Color(0xFF173D30),
    secondary = Color(0xFF536457),
    secondaryContainer = Color(0xFFE5EADF),
    background = Color(0xFFF6F7F4),
    surface = Color(0xFFF6F7F4),
    surfaceContainer = Color(0xFFEDF0E9),
    surfaceContainerLow = Color(0xFFFFFFFF),
    onSurface = Color(0xFF1C2720),
    onSurfaceVariant = Color(0xFF566158),
    outlineVariant = Color(0xFFD6DDD3),
)

@Composable
fun CompBrowserTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (isSystemInDarkTheme()) darkColorScheme(
            primary = Color(0xFF9AD5B8),
            primaryContainer = Color(0xFF204F3B),
            background = Color(0xFF111711),
            surface = Color(0xFF111711),
        ) else LightColors,
        content = content,
    )
}
