package com.boardgame.app.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FittedSceneTest {
    @Test fun fitsWholeBoardAtCommonTvSizesWithoutCropping() {
        for ((vw, vh) in listOf(960 to 540, 1280 to 720, 1920 to 1080, 3840 to 2160, 720 to 576)) {
            for ((cw, ch) in listOf(780 to 574, 1560 to 1148, 2400 to 900, 800 to 2400)) {
                val scale = sceneFitScale(cw, ch, vw, vh)
                assertTrue(scale > 0)
                assertTrue(cw * scale <= vw + 0.01f)
                assertTrue(ch * scale <= vh + 0.01f)
                assertTrue(kotlin.math.abs(cw * scale - vw) < 0.01f || kotlin.math.abs(ch * scale - vh) < 0.01f)
            }
        }
    }
    @Test fun preservesAspectRatioAndHandlesEmptySpace() {
        assertEquals(0.5f, sceneFitScale(1000, 600, 500, 500), 0.0001f)
        assertEquals(0f, sceneFitScale(1000, 600, 0, 0), 0f)
    }
}
