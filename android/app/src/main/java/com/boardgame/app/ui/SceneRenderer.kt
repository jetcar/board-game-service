package com.boardgame.app.ui


import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.shape.RoundedCornerShape
import com.boardgame.app.BuildConfig
import androidx.compose.foundation.Image
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import android.graphics.BitmapFactory
import android.graphics.Paint
import android.graphics.Path as AndroidPath
import android.graphics.Bitmap
import android.graphics.Matrix
import android.graphics.RectF
import android.util.Base64
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.boardgame.app.scene.Align
import com.boardgame.app.scene.ButtonVariant
import com.boardgame.app.scene.SceneNode
import com.boardgame.app.scene.TextSize
import com.boardgame.app.scene.TextWeight

@Composable
fun Scene(
    node: SceneNode,
    onAction: (action: String, payload: Any?) -> Unit = { _, _ -> },
    assets: Map<String, String> = emptyMap(),
    fillWidth: Boolean = true,
) {
    when (node) {
        is SceneNode.CardDeck -> CardDeckScene(node, onAction, assets)
        is SceneNode.Column -> {
            Column(
                modifier = if (fillWidth) Modifier.fillMaxWidth() else Modifier,
                horizontalAlignment = node.align.horizontal(),
                verticalArrangement = node.gap?.let { Arrangement.spacedBy(it.dp) } ?: Arrangement.Top,
            ) {
                node.children.forEach { Scene(it, onAction, assets, fillWidth) }
            }
        }
        is SceneNode.Row -> {
            Row(
                modifier = if (fillWidth) Modifier.fillMaxWidth() else Modifier,
                horizontalArrangement = when {
                    node.align == Align.CENTER && node.gap != null -> Arrangement.spacedBy(node.gap.dp, Alignment.CenterHorizontally)
                    node.align == Align.CENTER -> Arrangement.Center
                    node.gap != null -> Arrangement.spacedBy(node.gap.dp)
                    else -> Arrangement.Start
                },
                verticalAlignment = node.align.vertical(),
            ) {
                node.children.forEach {
                    if (node.align == Align.STRETCH) {
                        Box(Modifier.weight(1f)) { Scene(it, onAction, assets, fillWidth = true) }
                    } else Scene(it, onAction, assets, fillWidth = false)
                }
            }
        }
        is SceneNode.Stack -> {
            val background = node.children.firstOrNull() as? SceneNode.Image
            val clickMod = if (node.action != null) Modifier.clickable { onAction(node.action, node.payload) } else Modifier
            if (background?.fit == "fill" && node.children.size > 1) {
                val bitmap = remember(background, assets[background.asset]) { decodeTile(assets[background.asset], background) }
                // A stretched first image is a panel background: let its text determine
                // the required height rather than leave long text outside the paper.
                Box(Modifier.width(background.width.dp).heightIn(min = background.height.dp).then(clickMod), contentAlignment = Alignment.Center) {
                    if (bitmap != null) Image(bitmap.asImageBitmap(), null, Modifier.matchParentSize(), contentScale = ContentScale.FillBounds)
                    Box(Modifier.padding(if (background.width >= 100 && background.height >= 80) 8.dp else 0.dp), contentAlignment = Alignment.Center) {
                        node.children.drop(1).forEach { Scene(it, onAction, assets, fillWidth = false) }
                    }
                }
            } else Box(modifier = clickMod, contentAlignment = Alignment.Center) {
                node.children.forEach { Scene(it, onAction, assets, fillWidth = false) }
            }
        }
        is SceneNode.ZoomView -> {
            var scale by remember(node.key) { mutableStateOf(1f) }
            var offset by remember(node.key) { mutableStateOf(Offset.Zero) }
            val minS = node.minScale.coerceAtLeast(0.25f)
            val maxS = node.maxScale.coerceAtLeast(minS)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(node.height.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(Color(0xFF0B1220))
                    .border(1.dp, Color(0xFF314157), RoundedCornerShape(14.dp))
                    .pointerInput(node.key, minS, maxS) {
                        detectTransformGestures { _, pan, zoom, _ ->
                            val nextScale = (scale * zoom).coerceIn(minS, maxS)
                            scale = nextScale
                            offset = Offset(offset.x + pan.x, offset.y + pan.y)
                        }
                    },
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    modifier = Modifier.graphicsLayer {
                        scaleX = scale
                        scaleY = scale
                        translationX = offset.x
                        translationY = offset.y
                    },
                    contentAlignment = Alignment.Center,
                ) {
                    Scene(node.child, onAction, assets, fillWidth = false)
                }
                Row(
                    modifier = Modifier.align(Alignment.TopEnd).padding(8.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    @Composable
                    fun zoomBtn(label: String, onTap: () -> Unit) {
                        Surface(
                            color = Color(0xCC1E293B),
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, Color(0xFF475569)),
                            modifier = Modifier.clickable(onClick = onTap),
                        ) {
                            Text(label, modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp), color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                    zoomBtn("−") { scale = (scale / 1.3f).coerceIn(minS, maxS) }
                    zoomBtn("+") { scale = (scale * 1.3f).coerceIn(minS, maxS) }
                    zoomBtn("⟲") { scale = 1f; offset = Offset.Zero }
                }
            }
        }
        is SceneNode.Train -> {
            val trainArt = remember(assets["trainLocomotive"], assets["trainWagonOpen"], assets["lootIcons"]) {
                TrainArt(decodeAsset(assets["trainLocomotive"]), decodeAsset(assets["trainWagonOpen"]), decodeAsset(assets["lootIcons"]))
            }
            Canvas(Modifier.fillMaxWidth().height(292.dp).background(Color(0xFF123C40))) {
                drawTrain(drawContext.canvas.nativeCanvas, node, density, trainArt, size.width, size.height)
            }
        }
        is SceneNode.BanditStatus -> {
            val lootIcons = remember(assets["lootIcons"]) { decodeAsset(assets["lootIcons"]) }
            Canvas((if (fillWidth) Modifier.fillMaxWidth() else Modifier.width(176.dp)).height(110.dp)) {
                val c = drawContext.canvas.nativeCanvas
                val p = Paint(Paint.ANTI_ALIAS_FLAG)
                p.color = android.graphics.Color.rgb(18, 60, 64)
                c.drawRoundRect(0f, 0f, size.width, size.height, 12.dp.toPx(), 12.dp.toPx(), p)
                val tint = android.graphics.Color.parseColor(node.color)
                drawBandit(c, 21.dp.toPx(), 10.dp.toPx(), 30.dp.toPx(), tint)
                p.color = tint; p.textSize = 16.sp.toPx(); p.isFakeBoldText = true
                val nameWidth = size.width - 46.dp.toPx()
                var name = node.name
                while (name.isNotEmpty() && p.measureText(name) > nameWidth) name = name.dropLast(1)
                c.drawText(name, 42.dp.toPx(), 29.dp.toPx(), p)
                p.isFakeBoldText = false
                repeat(6) { i ->
                    val x = (21 + i * 24).dp.toPx(); val y = 47.dp.toPx()
                    if (lootIcons != null && i < node.ammo.coerceIn(0, 6)) {
                        drawLoot(c, "bullet", x, y + 10.dp.toPx(), 12.dp.toPx(), lootIcons)
                    } else {
                    p.color = if (i < node.ammo.coerceIn(0, 6)) android.graphics.Color.rgb(244, 192, 77) else android.graphics.Color.rgb(94, 129, 128)
                    p.style = if (i < node.ammo.coerceIn(0, 6)) Paint.Style.FILL else Paint.Style.STROKE
                    p.strokeWidth = 1.4.dp.toPx()
                    c.drawRoundRect(x - 4.dp.toPx(), y, x + 4.dp.toPx(), y + 20.dp.toPx(), 3.dp.toPx(), 3.dp.toPx(), p)
                    c.drawLine(x - 5.dp.toPx(), y + 17.dp.toPx(), x + 5.dp.toPx(), y + 17.dp.toPx(), p)
                    }
                }
                p.style = Paint.Style.FILL; p.color = android.graphics.Color.rgb(243, 230, 204); p.textSize = 16.sp.toPx()
                val values = listOf("purse" to node.purses, "jewel" to node.jewels, "strongbox" to node.strongboxes)
                values.forEachIndexed { i, (kind, count) ->
                    val x = (20 + i * 54).dp.toPx()
                    drawLoot(c, kind, x, 90.dp.toPx(), 11.dp.toPx(), lootIcons)
                    c.drawText(count.toString(), x + 13.dp.toPx(), 96.dp.toPx(), p)
                }
            }
        }
        is SceneNode.Meeple -> {
            val color = parseColor(node.color)
            Canvas(Modifier.offset(node.offsetX.dp, node.offsetY.dp).size(19.dp)) {
                val w = size.width
                val h = size.height
                val shape = Path().apply {
                    moveTo(w * .5f, h * .05f)
                    cubicTo(w * .32f, h * .05f, w * .34f, h * .32f, w * .5f, h * .37f)
                    cubicTo(w * .68f, h * .32f, w * .68f, h * .05f, w * .5f, h * .05f)
                    moveTo(w * .34f, h * .4f)
                    lineTo(w * .66f, h * .4f)
                    lineTo(w * .77f, h * .7f)
                    lineTo(w * .65f, h * .7f)
                    lineTo(w * .76f, h * .96f)
                    lineTo(w * .53f, h * .96f)
                    lineTo(w * .5f, h * .74f)
                    lineTo(w * .47f, h * .96f)
                    lineTo(w * .24f, h * .96f)
                    lineTo(w * .35f, h * .7f)
                    lineTo(w * .23f, h * .7f)
                    close()
                }
                drawPath(shape, color)
                drawPath(shape, Color(0xCC101827), style = Stroke(width = 1.4.dp.toPx()))
            }
        }
        is SceneNode.Text -> {
            Text(
                text = node.text,
                fontSize = node.size.sizeSp.sp,
                fontWeight = if (node.weight == TextWeight.BOLD) FontWeight.Bold else FontWeight.Normal,
                color = node.color?.let { parseColor(it) } ?: Color.Unspecified,
            )
        }
        is SceneNode.Button -> {
            val interactions = remember { MutableInteractionSource() }
            val focused by interactions.collectIsFocusedAsState()
            val highlighted = focused && BuildConfig.APP_DEVICE_TYPE == "tv"
            val containerColor = when (node.variant) {
                ButtonVariant.PRIMARY -> MaterialTheme.colorScheme.primary
                ButtonVariant.DANGER -> MaterialTheme.colorScheme.error
                ButtonVariant.GHOST -> Color.Transparent
            }
            Button(
                onClick = { onAction(node.action, node.payload) },
                enabled = !node.disabled,
                interactionSource = interactions,
                border = BorderStroke(3.dp, if (highlighted) Color.White else Color.Transparent),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (highlighted) Color(0xFFFFD54F) else containerColor,
                    contentColor = if (highlighted) Color(0xFF101827) else MaterialTheme.colorScheme.onPrimary,
                ),
            ) {
                Text(node.label)
            }
        }
        is SceneNode.Input -> {
            var value by remember(node) { mutableStateOf(node.value) }
            val keyboardType = if (node.inputType == "number") KeyboardType.Number else KeyboardType.Text
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = value,
                    onValueChange = { value = it },
                    modifier = Modifier.fillMaxWidth(),
                    placeholder = { if (node.placeholder.isNotEmpty()) Text(node.placeholder) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = keyboardType, imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { onAction(node.action, value) }),
                )
                Button(onClick = { onAction(node.action, value) }, modifier = Modifier.fillMaxWidth()) {
                    Text(node.submitLabel)
                }
            }
        }
        is SceneNode.Image -> {
            val bitmap = remember(node, assets[node.asset]) { decodeTile(assets[node.asset], node) }
            val imageModifier = Modifier
                .size(node.width.dp, node.height.dp)
                .then(if (node.borderColor != null && node.borderWidth > 0f) Modifier.border(node.borderWidth.dp, parseColor(node.borderColor)) else Modifier)
                .then(if (node.action != null) Modifier.clickable { onAction(node.action, node.payload) } else Modifier)
            if (bitmap != null) Image(bitmap = bitmap.asImageBitmap(), contentDescription = null, modifier = imageModifier, contentScale = if (node.fit == "fill") ContentScale.FillBounds else ContentScale.Fit)
            else Text("🃏", fontSize = node.height.sp, modifier = if (node.action != null) Modifier.clickable { onAction(node.action, node.payload) } else Modifier)
        }
        is SceneNode.Spacer -> Spacer(modifier = Modifier.height(node.size.dp))
        SceneNode.Divider -> HorizontalDivider()
    }
}

private data class TrainArt(val locomotive: Bitmap?, val openWagon: Bitmap?, val lootIcons: Bitmap?)

private fun drawBandit(canvas: android.graphics.Canvas, x: Float, top: Float, h: Float, color: Int, sheriff: Boolean = false) {
    val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }
    val shape = AndroidPath().apply {
        moveTo(x - h * .12f, top + h * .29f)
        lineTo(x + h * .12f, top + h * .29f)
        lineTo(x + h * .31f, top + h * .55f)
        lineTo(x + h * .22f, top + h * .65f)
        lineTo(x + h * .15f, top + h * .54f)
        lineTo(x + h * .15f, top + h * .73f)
        lineTo(x + h * .23f, top + h)
        lineTo(x + h * .04f, top + h)
        lineTo(x, top + h * .77f)
        lineTo(x - h * .04f, top + h)
        lineTo(x - h * .23f, top + h)
        lineTo(x - h * .15f, top + h * .73f)
        lineTo(x - h * .15f, top + h * .54f)
        lineTo(x - h * .22f, top + h * .65f)
        lineTo(x - h * .31f, top + h * .55f)
        close()
    }
    canvas.drawPath(shape, p)
    canvas.drawCircle(x, top + h * .145f, h * .145f, p)
    if (sheriff) {
        p.color = android.graphics.Color.rgb(93, 66, 23)
        val star = AndroidPath()
        repeat(10) { i ->
            val angle = -Math.PI / 2 + Math.PI * i / 5
            val r = h * (if (i % 2 == 0) .12f else .05f)
            val sx = x + kotlin.math.cos(angle).toFloat() * r
            val sy = top + h * .47f + kotlin.math.sin(angle).toFloat() * r
            if (i == 0) star.moveTo(sx, sy) else star.lineTo(sx, sy)
        }
        star.close(); canvas.drawPath(star, p)
    }
}

private fun drawTrain(canvas: android.graphics.Canvas, train: SceneNode.Train, density: Float, art: TrainArt, width: Float, height: Float) {
    val cars = train.cars
    if (cars.isEmpty()) return
    val unit = width / cars.size
    val bodyTop = height * .36f
    val bodyBottom = height * .67f
    val railY = height * .75f
    val ink = android.graphics.Color.rgb(40, 34, 31)
    val steel = android.graphics.Color.rgb(92, 105, 116)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    val bitmapPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)

    fun fill(color: Int) { paint.color = color; paint.style = Paint.Style.FILL; paint.strokeWidth = 1f }
    fun stroke(color: Int, thickness: Float) { paint.color = color; paint.style = Paint.Style.STROKE; paint.strokeWidth = thickness }
    fun label(value: String, x: Float, y: Float, size: Float, color: Int) {
        fill(color); paint.textAlign = Paint.Align.CENTER; paint.textSize = size; canvas.drawText(value, x, y, paint)
    }
    // Continuous rail and sleepers anchor every car to the same side-view track.
    fill(steel); canvas.drawRect(0f, railY, width, railY + 5f * density, paint)
    var sleeper = 0f
    while (sleeper < width) {
        canvas.drawRoundRect(sleeper, railY + 5f * density, sleeper + 12f * density, railY + 11f * density, 2f, 2f, paint)
        sleeper += 26f * density
    }

    cars.forEachIndexed { index, car ->
        val center = unit * (index + .5f)
        val left = unit * (index + .07f)
        val right = unit * (index + .93f)
        val bodyHeight = bodyBottom - bodyTop
        val sprite = if (car.kind == "locomotive") art.locomotive else art.openWagon
        val spriteWidth = unit * .98f
        val spriteHeight = sprite?.let { spriteWidth * it.height / it.width } ?: bodyHeight
        val spriteBottom = railY + 7f * density
        val spriteTop = spriteBottom - spriteHeight
        if (sprite != null) {
            canvas.drawBitmap(sprite, null, RectF(center - spriteWidth / 2f, spriteTop, center + spriteWidth / 2f, spriteBottom), bitmapPaint)
        } else {
            // Keep a simple fallback if a remote game bundle has not supplied its illustrations yet.
            fill(if (car.kind == "locomotive") steel else android.graphics.Color.rgb(139, 77, 42))
            canvas.drawRoundRect(left, bodyTop, right, bodyBottom, 6f * density, 6f * density, paint)
        }

        val floorY = spriteTop + spriteHeight * (if (car.kind == "locomotive") .67f else .70f)
        val roofY = spriteTop + spriteHeight * (if (car.kind == "locomotive") .13f else .07f)
        val spriteLeft = center - spriteWidth / 2f
        // Each level has separate figure and loot regions; neither can cover the other.
        val regionLeft = spriteLeft + spriteWidth * (if (car.kind == "locomotive") .60f else .12f)
        val regionRight = spriteLeft + spriteWidth * (if (car.kind == "locomotive") .90f else .88f)
        val regionWidth = regionRight - regionLeft
        for (level in listOf("inside", "roof")) {
            val figures = car.bandits.filter { it.level == level }
            val sheriff = car.marshal && level == "inside"
            val figureCount = figures.size + if (sheriff) 1 else 0
            val tokens = car.loot.filter { it.level == level }.flatMap { item -> List(item.count.coerceAtLeast(0)) { item.kind } }
            val split = figureCount > 0 && tokens.isNotEmpty()
            val figureRight = if (split) regionLeft + regionWidth * .64f else regionRight
            val lootLeft = if (split) regionLeft + regionWidth * .70f else regionLeft
            val figureWidth = figureRight - regionLeft
            val figureH = minOf(unit * .22f, 43f * density, figureWidth / (maxOf(1, figureCount) * .70f))
            val figureGap = figureH * .70f
            val figureCenter = (regionLeft + figureRight) / 2f
            val baseline = if (level == "inside") floorY else roofY
            figures.forEachIndexed { i, b ->
                drawBandit(canvas, figureCenter + (i - (figureCount - 1) / 2f) * figureGap,
                    maxOf(0f, baseline - figureH), figureH, android.graphics.Color.parseColor(b.color))
            }
            if (sheriff) drawBandit(canvas, figureCenter + (figureCount - 1) / 2f * figureGap,
                baseline - figureH, figureH, android.graphics.Color.rgb(242, 190, 52), sheriff = true)
            if (tokens.isEmpty()) continue
            val lootWidth = regionRight - lootLeft
            val columns = minOf(if (split) 2 else 4, tokens.size)
            val rows = (tokens.size + columns - 1) / columns
            val iconSize = minOf(figureH * .23f, lootWidth / (columns * 2.2f), spriteHeight * .25f / (rows * 2.1f))
            val lootCenter = (lootLeft + regionRight) / 2f
            tokens.forEachIndexed { i, kind ->
                val rowCount = minOf(columns, tokens.size - (i / columns) * columns)
                val x = lootCenter + ((i % columns) - (rowCount - 1) / 2f) * iconSize * 2.2f
                val y = baseline - iconSize - (rows - 1 - i / columns) * iconSize * 2.1f
                drawLoot(canvas, kind, x, y, iconSize, art.lootIcons)
            }
        }
        label(car.label, center, railY + 31f * density, 12f * density, android.graphics.Color.rgb(238, 233, 221))
    }
}

private fun decodeAsset(dataUrl: String?): Bitmap? {
    if (dataUrl == null) return null
    return try {
        val bytes = Base64.decode(dataUrl.substringAfter(","), Base64.DEFAULT)
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
    } catch (_: Exception) { null }
}

private fun decodeTile(dataUrl: String?, node: SceneNode.Image): Bitmap? {
    if (dataUrl == null) return null
    return try {
    val bytes = Base64.decode(dataUrl.substringAfter(","), Base64.DEFAULT)
    val source = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
    val left = (source.width * node.cropX).toInt().coerceIn(0, source.width - 1)
    val top = (source.height * node.cropY).toInt().coerceIn(0, source.height - 1)
    val width = (source.width * node.cropWidth).toInt().coerceIn(1, source.width - left)
    val height = (source.height * node.cropHeight).toInt().coerceIn(1, source.height - top)
    val cropped = Bitmap.createBitmap(source, left, top, width, height)
    if (node.rotation % 360f == 0f) cropped else Bitmap.createBitmap(cropped, 0, 0, cropped.width, cropped.height, Matrix().apply { postRotate(node.rotation) }, true)
    } catch (_: Exception) { null }
}

private fun Align.horizontal(): Alignment.Horizontal = when (this) {
    Align.START -> Alignment.Start
    Align.CENTER -> Alignment.CenterHorizontally
    Align.END -> Alignment.End
    Align.STRETCH -> Alignment.Start
}

private fun Align.vertical(): Alignment.Vertical = when (this) {
    Align.START -> Alignment.Top
    Align.CENTER -> Alignment.CenterVertically
    Align.END -> Alignment.Bottom
    Align.STRETCH -> Alignment.Top
}

private fun parseColor(hex: String): Color = try {
    Color(android.graphics.Color.parseColor(hex))
} catch (_: Exception) {
    Color.Unspecified
}

private fun drawLoot(canvas: android.graphics.Canvas, kind: String, x: Float, y: Float, size: Float, atlas: Bitmap? = null) {
    if (atlas != null) {
        val cell = when (kind) { "jewel" -> 1; "strongbox" -> 2; "bullet" -> 3; else -> 0 }
        val source = android.graphics.Rect(atlas.width * cell / 4, 0, atlas.width * (cell + 1) / 4, atlas.height)
        val aspect = source.width().toFloat() / source.height()
        val halfWidth = size * minOf(1f, aspect)
        val halfHeight = size * minOf(1f, 1f / aspect)
        canvas.drawBitmap(atlas, source, RectF(x - halfWidth, y - halfHeight, x + halfWidth, y + halfHeight), Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
        return
    }
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    fun fill(color: Int) { paint.color = color; paint.style = Paint.Style.FILL }
    fun stroke(color: Int, thickness: Float) { paint.color = color; paint.style = Paint.Style.STROKE; paint.strokeWidth = thickness }
        when (kind) {
            "jewel" -> {
                val path = AndroidPath().apply {
                    moveTo(x, y - size); lineTo(x + size * .8f, y - size * .15f); lineTo(x + size * .55f, y + size * .7f)
                    lineTo(x, y + size); lineTo(x - size * .55f, y + size * .7f); lineTo(x - size * .8f, y - size * .15f); close()
                }
                fill(android.graphics.Color.rgb(224, 75, 100)); canvas.drawPath(path, paint)
                stroke(android.graphics.Color.rgb(255, 191, 183), size * .12f); canvas.drawPath(path, paint)
            }
            "strongbox" -> {
                fill(android.graphics.Color.rgb(177, 126, 52))
                canvas.drawRoundRect(x - size, y - size * .6f, x + size, y + size * .6f, size * .15f, size * .15f, paint)
                stroke(android.graphics.Color.rgb(255, 218, 125), size * .12f)
                canvas.drawRoundRect(x - size, y - size * .6f, x + size, y + size * .6f, size * .15f, size * .15f, paint)
            }
            else -> {
                fill(android.graphics.Color.rgb(220, 178, 114))
                canvas.drawRoundRect(x - size * .62f, y - size * .32f, x + size * .62f, y + size * .65f, size * .25f, size * .25f, paint)
                stroke(android.graphics.Color.rgb(112, 75, 43), size * .1f)
                canvas.drawLine(x - size * .25f, y - size * .32f, x - size * .08f, y - size * .78f, paint)
                canvas.drawLine(x + size * .25f, y - size * .32f, x + size * .08f, y - size * .78f, paint)
            }
        }
    }
