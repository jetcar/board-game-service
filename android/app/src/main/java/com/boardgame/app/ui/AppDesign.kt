package com.boardgame.app.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import com.boardgame.app.BuildConfig
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val Ink = Color(0xFF101827)
private val Panel = Color(0xFF1C293C)
private val PanelRaised = Color(0xFF25354B)
private val Ivory = Color(0xFFF5F2EA)
private val Muted = Color(0xFFAAB6C8)
private val Violet = Color(0xFF8B7CFF)
private val Mint = Color(0xFF51E0C2)
private val TvFocus = Color(0xFFFFD54F)

private val BoardGameColors = darkColorScheme(
    primary = Violet,
    onPrimary = Color.White,
    secondary = Mint,
    onSecondary = Ink,
    background = Ink,
    onBackground = Ivory,
    surface = Panel,
    onSurface = Ivory,
    surfaceVariant = PanelRaised,
    onSurfaceVariant = Muted,
    outline = Color(0xFF58677D),
    error = Color(0xFFFF7B83),
    onError = Ink,
)

@Composable
fun BoardGameTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = BoardGameColors, content = content)
}

@Composable
fun AppBackground(content: @Composable () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.background, content = content)
}

@Composable
fun BrandBadge() {
    Surface(color = MaterialTheme.colorScheme.primary, shape = RoundedCornerShape(16.dp)) {
        Text(
            text = "ВМЕСТЕ",
            modifier = Modifier.padding(horizontal = 18.dp, vertical = 10.dp),
            color = Color.White,
            fontWeight = FontWeight.Black,
            letterSpacing = 2.sp,
        )
    }
}

@Composable
fun ScreenHeading(title: String, subtitle: String? = null, onBack: (() -> Unit)? = null) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        if (onBack != null) {
            OutlinedButton(onClick = onBack, modifier = Modifier.size(48.dp), contentPadding = ButtonDefaults.ContentPadding) {
                Text("←", fontSize = 22.sp)
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            subtitle?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        }
    }
}

@Composable
fun ChoiceCard(icon: String, title: String, description: String, onClick: () -> Unit) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, Color(0xFF314157)),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(18.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(16.dp)) {
                Text(icon, modifier = Modifier.padding(13.dp), fontSize = 28.sp)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text(description, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text("›", color = MaterialTheme.colorScheme.secondary, fontSize = 32.sp)
        }
    }
}

@Composable
fun GameIconTile(
    icon: String,
    iconAssetPath: String?,
    title: String,
    players: String,
    onFocused: () -> Unit = {},
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val interactions = remember { MutableInteractionSource() }
    val focused by interactions.collectIsFocusedAsState()
    val highlighted = focused && BuildConfig.APP_DEVICE_TYPE == "tv"
    if (focused) onFocused()
    val bitmap = remember(iconAssetPath) {
        iconAssetPath?.let { path ->
            runCatching { context.assets.open(path).use { BitmapFactory.decodeStream(it)?.asImageBitmap() } }.getOrNull()
        }
    }
    Card(
        onClick = onClick,
        interactionSource = interactions,
        modifier = modifier,
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (highlighted) TvFocus else MaterialTheme.colorScheme.surface,
            contentColor = if (highlighted) Ink else Ivory,
        ),
        border = BorderStroke(if (highlighted) 4.dp else 1.5.dp, if (highlighted) Color.White else Color(0xFF314157)),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Box(
                modifier = Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(14.dp)),
                contentAlignment = Alignment.Center,
            ) {
                if (bitmap != null) {
                    Image(
                        bitmap = bitmap,
                        contentDescription = title,
                        modifier = Modifier.fillMaxWidth().aspectRatio(1f),
                        contentScale = ContentScale.Crop,
                    )
                } else {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        modifier = Modifier.fillMaxWidth().aspectRatio(1f),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(icon, fontSize = 44.sp)
                        }
                    }
                }
            }
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Surface(
                color = if (highlighted) Ink.copy(alpha = 0.16f) else MaterialTheme.colorScheme.surfaceVariant,
                shape = RoundedCornerShape(50),
            ) {
                Text(
                    text = players,
                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 2.dp),
                    color = if (highlighted) Ink else Muted,
                    style = MaterialTheme.typography.labelSmall,
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
fun GameCard(icon: String, title: String, description: String, players: String, onClick: () -> Unit) {
    val interactions = remember { MutableInteractionSource() }
    val focused by interactions.collectIsFocusedAsState()
    val highlighted = focused && BuildConfig.APP_DEVICE_TYPE == "tv"
    Card(
        onClick = onClick,
        interactionSource = interactions,
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (highlighted) TvFocus else MaterialTheme.colorScheme.surface,
            contentColor = if (highlighted) Ink else Ivory,
        ),
        border = BorderStroke(3.dp, if (highlighted) Color.White else Color(0xFF314157)),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(18.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(18.dp)) {
                Text(icon, modifier = Modifier.padding(14.dp), fontSize = 30.sp)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text(description, style = MaterialTheme.typography.bodyMedium, color = if (highlighted) Ink else MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(2.dp))
                Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(50)) {
                    Text(players, modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp), color = Ivory, style = MaterialTheme.typography.labelMedium)
                }
            }
            Text("›", color = if (highlighted) Ink else MaterialTheme.colorScheme.primary, fontSize = 32.sp)
        }
    }
}

@Composable
fun PrimaryAction(label: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val interactions = remember { MutableInteractionSource() }
    val focused by interactions.collectIsFocusedAsState()
    val highlighted = focused && BuildConfig.APP_DEVICE_TYPE == "tv"
    Button(
        onClick = onClick,
        interactionSource = interactions,
        border = BorderStroke(3.dp, if (highlighted) Color.White else Color.Transparent),
        modifier = modifier.fillMaxWidth().height(56.dp),
        shape = RoundedCornerShape(18.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = if (highlighted) TvFocus else MaterialTheme.colorScheme.secondary,
            contentColor = MaterialTheme.colorScheme.onSecondary,
        ),
    ) {
        Text(label, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun PanelCard(content: @Composable () -> Unit) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(24.dp),
        border = BorderStroke(1.dp, Color(0xFF314157)),
        content = content,
    )
}
