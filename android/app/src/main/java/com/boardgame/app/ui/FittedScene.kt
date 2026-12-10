package com.boardgame.app.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import com.boardgame.app.scene.SceneNode
import kotlin.math.min
import kotlin.math.roundToInt

internal fun sceneFitScale(contentWidth: Int, contentHeight: Int, viewportWidth: Int, viewportHeight: Int): Float =
    min(viewportWidth.toFloat() / contentWidth.coerceAtLeast(1), viewportHeight.toFloat() / contentHeight.coerceAtLeast(1)).coerceAtLeast(0f)

/** Measure the complete scene, then fit both axes into the TV viewport without scrolling. */
@Composable
fun FittedScene(node: SceneNode, onAction: (String, Any?) -> Unit, assets: Map<String, String>, modifier: Modifier = Modifier) {
    Layout(content = { Scene(node, onAction, assets) }, modifier = modifier.clipToBounds()) { children, constraints ->
        val child = children.single()
        // Fixed-size boards retain their natural width; fluid scenes get a useful canvas width.
        val naturalWidth = child.maxIntrinsicWidth(Constraints.Infinity)
        val canvasWidth = naturalWidth.coerceIn(640.dp.roundToPx(), 4096.dp.roundToPx())
        val board = child.measure(Constraints(minWidth = canvasWidth, maxWidth = canvasWidth))
        val width = constraints.maxWidth
        val height = constraints.maxHeight
        val scale = sceneFitScale(board.width, board.height, width, height)
        layout(width, height) {
            board.placeWithLayer(((width - board.width * scale) / 2).roundToInt(), ((height - board.height * scale) / 2).roundToInt()) {
                transformOrigin = TransformOrigin(0f, 0f)
                scaleX = scale
                scaleY = scale
            }
        }
    }
}
