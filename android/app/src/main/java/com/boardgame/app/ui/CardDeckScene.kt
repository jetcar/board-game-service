package com.boardgame.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.dp
import com.boardgame.app.scene.SceneNode

/** Bounded local browsing: a swipe changes only the visible card, never game state. */
@Composable
fun CardDeckScene(
    node: SceneNode.CardDeck,
    onAction: (String, Any?) -> Unit,
    assets: Map<String, String>,
) {
    if (node.children.isEmpty()) return
    var storedIndex by rememberSaveable(node.key) { mutableIntStateOf(0) }
    val index = storedIndex.coerceIn(0, node.children.lastIndex)
    SideEffect { if (storedIndex != index) storedIndex = index }
    var drag by remember(node.key, index) { mutableFloatStateOf(0f) }
    val threshold = with(LocalDensity.current) { 56.dp.toPx() }
    val areaHeight = (LocalConfiguration.current.screenHeightDp - 290).coerceIn(220, 460).dp
    val peekHeight = 64.dp
    val peeks = minOf(2, node.children.lastIndex - index, ((areaHeight.value - 180) / peekHeight.value).toInt().coerceAtLeast(0))
    val cardHeight = areaHeight - peekHeight * peeks
    val shape = RoundedCornerShape(12.dp)
    val paper = Color(0xFFF1E0B5)
    fun advance(amount: Float) {
        if (amount < -threshold && index < node.children.lastIndex) storedIndex = index + 1
        else if (amount > threshold && index > 0) storedIndex = index - 1
    }
    // Long descriptions scroll first; continuing beyond their edge turns the card.
    val edgeScroll = remember(node.key, index, node.children.size) {
        object : NestedScrollConnection {
            var overflow = 0f
            var turned = false
            override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
                if (source != NestedScrollSource.UserInput || turned) return Offset.Zero
                if (consumed.y != 0f) overflow = 0f
                if ((available.y < 0 && index < node.children.lastIndex) || (available.y > 0 && index > 0)) {
                    overflow += available.y
                    if (kotlin.math.abs(overflow) > threshold) { turned = true; advance(overflow) }
                    return Offset(0f, available.y)
                }
                return Offset.Zero
            }
        }
    }

    Column(Modifier.width(306.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.fillMaxWidth().height(areaHeight).clipToBounds()) {
            // Wide title strips remain readable instead of clipping a rendered card.
            for (depth in peeks downTo 1) {
                Box(
                    Modifier.fillMaxWidth().padding(horizontal = (depth * 4).dp)
                        .offset(y = peekHeight * (peeks - depth)).height(peekHeight)
                        .clip(shape).background(paper).border(1.dp, Color(0xFF8C653B), shape)
                        .clickable { storedIndex = index + depth }
                        .pointerInput(node.key, index) {
                            detectVerticalDragGestures(
                                onVerticalDrag = { change, amount -> change.consume(); drag += amount },
                                onDragEnd = { advance(drag); drag = 0f },
                                onDragCancel = { drag = 0f },
                            )
                        },
                    contentAlignment = Alignment.CenterStart,
                ) {
                    Text(cardTitle(node.children[index + depth]), Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
                        color = Color(0xFF352416), fontSize = 18.sp, fontWeight = FontWeight.Bold)
                }
            }
            val revealed = if (drag > 0 && index > 0) index - 1 else (index + 1).coerceAtMost(node.children.lastIndex)
            if (drag != 0f && revealed != index) {
                Box(
                    Modifier.offset(y = peekHeight * peeks).fillMaxWidth().height(cardHeight)
                        .clip(shape).background(paper).clearAndSetSemantics { },
                ) {
                    Column(Modifier.fillMaxWidth().wrapContentHeight(unbounded = true, align = Alignment.Top)) {
                        Scene(node.children[revealed], { _, _ -> }, assets)
                    }
                }
            }
            key(node.key, index) {
                Box(
                    Modifier.offset(y = peekHeight * peeks).fillMaxWidth().height(cardHeight)
                        .graphicsLayer { translationY = drag }
                        .clip(shape).background(paper).border(2.dp, Color(0xFF8C653B), shape)
                        .pointerInput(node.key, index, node.children.size) {
                            detectVerticalDragGestures(
                                onVerticalDrag = { change, amount ->
                                    change.consume()
                                    val next = drag + amount
                                    drag = if ((next > 0 && index == 0) || (next < 0 && index == node.children.lastIndex)) next * .35f else next
                                },
                                onDragCancel = { drag = 0f },
                                onDragEnd = {
                                    advance(drag)
                                    drag = 0f
                                },
                            )
                        },
                ) {
                    Column(Modifier.fillMaxSize().nestedScroll(edgeScroll).verticalScroll(rememberScrollState())) {
                        Scene(node.children[index], onAction, assets)
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Button(onClick = { storedIndex = index - 1 }, enabled = index > 0) { Text("↑ Назад") }
            Text("${index + 1} / ${node.children.size}")
            Button(onClick = { storedIndex = index + 1 }, enabled = index < node.children.lastIndex) { Text("Далее ↓") }
        }
    }
}

private fun cardTitle(node: SceneNode): String = when (node) {
    is SceneNode.Text -> node.text
    is SceneNode.Column -> node.children.firstNotNullOfOrNull { cardTitle(it).takeIf(String::isNotBlank) } ?: ""
    is SceneNode.Stack -> node.children.firstNotNullOfOrNull { cardTitle(it).takeIf(String::isNotBlank) } ?: ""
    else -> ""
}
