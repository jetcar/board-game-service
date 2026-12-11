package com.boardgame.app.scene

import org.json.JSONObject

/**
 * Parses a SceneNode JSON tree (as produced by the TypeScript game render()).
 * Uses Android's built-in org.json — no extra runtime dependency.
 */
object SceneJson {

    fun parse(json: String): SceneNode = parseNode(JSONObject(json))

    fun parseNode(o: JSONObject): SceneNode = when (o.optString("kind")) {
        "column" -> SceneNode.Column(
            children = parseChildren(o),
            gap = optFloat(o, "gap"),
            align = Align.from(o.optString("align").takeIf { it.isNotEmpty() }),
        )
        "row" -> SceneNode.Row(
            children = parseChildren(o),
            gap = optFloat(o, "gap"),
            align = Align.from(o.optString("align").takeIf { it.isNotEmpty() }),
        )
        "stack" -> SceneNode.Stack(
            children = parseChildren(o),
            action = o.optString("action").takeIf { it.isNotEmpty() },
            payload = o.opt("payload").takeUnless { it === JSONObject.NULL },
        )
        "zoom-view" -> SceneNode.ZoomView(
            child = o.optJSONObject("child")?.let(::parseNode) ?: SceneNode.Spacer(0f),
            height = optFloat(o, "height") ?: 340f,
            minScale = optFloat(o, "minScale") ?: 0.4f,
            maxScale = optFloat(o, "maxScale") ?: 3.0f,
            key = o.optString("key").takeIf { it.isNotEmpty() },
        )
        "card-deck" -> SceneNode.CardDeck(parseChildren(o), o.optString("key").takeIf { it.isNotEmpty() })
        "bandit-status" -> SceneNode.BanditStatus(o.optString("name"), o.optString("color", "#FFFFFF"),
            o.optInt("ammo"), o.optInt("purses"), o.optInt("jewels"), o.optInt("strongboxes"))
        "train" -> SceneNode.Train(cars = o.optJSONArray("cars")?.let { cars ->
            (0 until cars.length()).map { index ->
                val car = cars.getJSONObject(index)
                val bandits = car.optJSONArray("bandits")?.let { values -> (0 until values.length()).map { i ->
                    val item = values.getJSONObject(i)
                    SceneNode.TrainBandit(item.optString("color", "#FFFFFF"), item.optString("level", "inside"))
                } } ?: emptyList()
                val loot = car.optJSONArray("loot")?.let { values -> (0 until values.length()).map { i ->
                    val item = values.getJSONObject(i)
                    SceneNode.TrainLoot(item.optString("kind", "purse"), item.optString("level", "inside"), item.optInt("count", 1))
                } } ?: emptyList()
                SceneNode.TrainCar(car.optString("kind", "wagon"), car.optString("label"), car.optBoolean("marshal"), bandits, loot)
            }
        } ?: emptyList())
        "meeple" -> SceneNode.Meeple(color = o.optString("color", "#FFFFFF"), role = o.optString("role", "builder"), offsetX = optFloat(o, "offsetX") ?: 0f, offsetY = optFloat(o, "offsetY") ?: 0f)
        "text" -> SceneNode.Text(
            text = o.optString("text"),
            size = TextSize.from(o.optString("size").takeIf { it.isNotEmpty() }),
            color = o.optString("color").takeIf { it.isNotEmpty() },
            weight = TextWeight.from(o.optString("weight")),
        )
        "button" -> SceneNode.Button(
            label = o.optString("label"),
            action = o.optString("action"),
            payload = o.opt("payload").takeUnless { it === JSONObject.NULL },
            disabled = o.optBoolean("disabled", false),
            variant = ButtonVariant.from(o.optString("variant")),
        )
        "input" -> SceneNode.Input(
            action = o.optString("action"),
            inputType = o.optString("inputType", "text").takeIf { it == "number" } ?: "text",
            placeholder = o.optString("placeholder"),
            value = o.optString("value"),
            submitLabel = o.optString("submitLabel", "Отправить"),
        )
        "image" -> {
            val crop = o.optJSONObject("crop")
            SceneNode.Image(
                asset = o.optString("asset"), width = optFloat(o, "width") ?: 96f,
                height = optFloat(o, "height") ?: 96f, rotation = optFloat(o, "rotation") ?: 0f,
                cropX = crop?.optDouble("x", 0.0)?.toFloat() ?: 0f,
                cropY = crop?.optDouble("y", 0.0)?.toFloat() ?: 0f,
                cropWidth = crop?.optDouble("width", 1.0)?.toFloat() ?: 1f,
                cropHeight = crop?.optDouble("height", 1.0)?.toFloat() ?: 1f,
                borderColor = o.optString("borderColor").takeIf { it.isNotEmpty() },
                borderWidth = optFloat(o, "borderWidth") ?: 0f,
                fit = if (o.optString("fit") == "fill") "fill" else "contain",
                action = o.optString("action").takeIf { it.isNotEmpty() },
                payload = o.opt("payload").takeUnless { it === JSONObject.NULL },
            )
        }
        "spacer" -> SceneNode.Spacer(size = optFloat(o, "size") ?: 16f)
        "divider" -> SceneNode.Divider
        else -> SceneNode.Text(text = "(unknown: ${o.optString("kind")})")
    }

    private fun parseChildren(o: JSONObject): List<SceneNode> {
        val arr = o.optJSONArray("children") ?: return emptyList()
        return (0 until arr.length()).map { parseNode(arr.getJSONObject(it)) }
    }

    private fun optFloat(o: JSONObject, key: String): Float? {
        if (o.isNull(key)) return null
        val d = o.optDouble(key)
        return if (d.isNaN()) null else d.toFloat()
    }
}
