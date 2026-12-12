package com.boardgame.app.scene

// Mirrors the TypeScript SceneNode contract in src/sdk/types.ts.
// Pure model: no Android/Compose dependencies, so it is JVM-testable.

enum class Align {
    START, CENTER, END, STRETCH;

    companion object {
        fun from(v: String?): Align = when (v) {
            "center" -> CENTER
            "end" -> END
            "stretch" -> STRETCH
            else -> START
        }
    }
}

enum class TextSize(val sizeSp: Float) {
    S(14f), M(20f), L(32f), XL(56f);

    companion object {
        fun from(v: String?): TextSize = when (v) {
            "s" -> S
            "l" -> L
            "xl" -> XL
            else -> M
        }
    }
}

enum class TextWeight {
    NORMAL, BOLD;

    companion object {
        fun from(v: String?): TextWeight = if (v == "bold") BOLD else NORMAL
    }
}

enum class ButtonVariant {
    PRIMARY, DANGER, GHOST;

    companion object {
        fun from(v: String?): ButtonVariant = when (v) {
            "danger" -> DANGER
            "ghost" -> GHOST
            else -> PRIMARY
        }
    }
}

sealed class SceneNode {
    data class Column(
        val children: List<SceneNode> = emptyList(),
        val gap: Float? = null,
        val align: Align = Align.START,
    ) : SceneNode()

    data class Row(
        val children: List<SceneNode> = emptyList(),
        val gap: Float? = null,
        val align: Align = Align.START,
    ) : SceneNode()

    data class Stack(
        val children: List<SceneNode> = emptyList(),
        val action: String? = null,
        val payload: Any? = null,
    ) : SceneNode()

    data class ZoomView(
        val child: SceneNode,
        val height: Float = 340f,
        val minScale: Float = 0.4f,
        val maxScale: Float = 3.0f,
        val key: String? = null,
    ) : SceneNode()

    data class CardDeck(val children: List<SceneNode> = emptyList(), val key: String? = null) : SceneNode()

    data class BanditStatus(val name: String, val color: String, val ammo: Int, val purses: Int, val jewels: Int, val strongboxes: Int) : SceneNode()

    data class Train(val cars: List<TrainCar>) : SceneNode()
    data class TrainCar(
        val kind: String,
        val label: String,
        val marshal: Boolean,
        val bandits: List<TrainBandit>,
        val loot: List<TrainLoot>,
    )
    data class TrainBandit(val color: String, val level: String)
    data class TrainLoot(val kind: String, val level: String, val count: Int)

    data class SettlersBoard(
        val asset: String,
        val hexes: List<SettlersHex>,
        val buildings: List<SettlersBuilding>,
        val roads: List<SettlersRoad>,
        val ports: List<SettlersPort> = emptyList(),
        val robber: String? = null,
        val targets: List<SettlersTarget> = emptyList(),
        val width: Float = 640f,
        val height: Float = 570f,
        val language: String = "ru",
    ) : SceneNode()
    data class SettlersHex(
        val id: String,
        val label: String,
        val q: Int,
        val r: Int,
        val terrain: String,
        val number: Int,
        val vertices: List<String>,
        val edges: List<String>,
    )
    data class SettlersBuilding(val vertex: String, val color: String, val level: Int)
    data class SettlersRoad(val edge: String, val color: String)
    data class SettlersPort(val edge: String, val rate: Int, val resource: String?)
    data class SettlersTarget(val kind: String, val id: String, val action: String, val payload: Any? = null)

    data class Meeple(val color: String, val role: String = "builder", val offsetX: Float = 0f, val offsetY: Float = 0f) : SceneNode()

    data class Text(
        val text: String,
        val size: TextSize = TextSize.M,
        val color: String? = null,
        val weight: TextWeight = TextWeight.NORMAL,
    ) : SceneNode()

    data class Button(
        val label: String,
        val action: String,
        /** JSON value: objects, arrays and scalar types must survive the action round trip. */
        val payload: Any? = null,
        val disabled: Boolean = false,
        val variant: ButtonVariant = ButtonVariant.PRIMARY,
    ) : SceneNode()

    data class Input(
        val action: String,
        val inputType: String = "text",
        val placeholder: String = "",
        val value: String = "",
        val submitLabel: String = "Отправить",
    ) : SceneNode()

    data class Image(
        val asset: String,
        val width: Float,
        val height: Float,
        val rotation: Float = 0f,
        val cropX: Float = 0f,
        val cropY: Float = 0f,
        val cropWidth: Float = 1f,
        val cropHeight: Float = 1f,
        val borderColor: String? = null,
        val borderWidth: Float = 0f,
        val fit: String = "contain",
        val action: String? = null,
        val payload: Any? = null,
    ) : SceneNode()

    data class Spacer(val size: Float = 16f) : SceneNode()

    data object Divider : SceneNode()
}
