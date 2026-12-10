package com.boardgame.app.scene

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.assertNull
import org.junit.Test
import org.json.JSONArray
import org.json.JSONObject

class SceneJsonTest {

    private fun roundTripPayload(literal: String): Any {
        val button = SceneJson.parse(
            """{"kind":"button","label":"Действие","action":"play","payload":$literal}""",
        ) as SceneNode.Button
        // The transport serializes the parsed value directly, without calling toString on it.
        val outgoing = JSONObject().put("type", button.action)
            .put("payload", button.payload ?: JSONObject.NULL)
        return JSONObject(outgoing.toString()).get("payload")
    }

    @Test
    fun objectPayloadRemainsAnObjectForFarmPurchasesAndCards() {
        val purchase = roundTripPayload("""{"what":"barn","region":"12"}""") as JSONObject
        assertEquals("barn", purchase.getString("what"))
        assertEquals("12", purchase.getString("region"))

        val card = roundTripPayload("""{"card":"s7","resource":"plutonium"}""") as JSONObject
        assertEquals("s7", card.getString("card"))
        assertEquals("plutonium", card.getString("resource"))
    }

    @Test
    fun nestedObjectsArraysAndNullValuesKeepTheirTypes() {
        val payload = roundTripPayload("""{"targets":[1,"2",false,null,{"region":3}],"options":{"count":2,"enabled":true},"empty":null}""") as JSONObject
        val targets = payload.getJSONArray("targets")
        assertTrue(targets.get(0) is Number)
        assertEquals(1, targets.getInt(0))
        assertEquals("2", targets.get(1))
        assertEquals(false, targets.get(2))
        assertTrue(targets.isNull(3))
        assertEquals(3, targets.getJSONObject(4).getInt("region"))
        assertEquals(2, payload.getJSONObject("options").getInt("count"))
        assertEquals(true, payload.getJSONObject("options").get("enabled"))
        assertTrue(payload.isNull("empty"))
        assertTrue(roundTripPayload("""[0,"",true,null]""") is JSONArray)
    }

    @Test
    fun scalarPayloadsAreNotCoercedToStringsOrDropped() {
        assertEquals(0, (roundTripPayload("0") as Number).toInt())
        assertEquals(-4, (roundTripPayload("-4") as Number).toInt())
        assertEquals(2.5, (roundTripPayload("2.5") as Number).toDouble(), 0.0)
        assertEquals(true, roundTripPayload("true"))
        assertEquals(false, roundTripPayload("false"))
        assertEquals("", roundTripPayload("\"\""))
        assertEquals("12", roundTripPayload("\"12\""))
        assertEquals("null", roundTripPayload("\"null\""))
    }

    @Test
    fun missingAndExplicitNullPayloadsBecomeKotlinNull() {
        val missing = SceneJson.parse("""{"kind":"button","action":"next"}""") as SceneNode.Button
        val explicit = SceneJson.parse("""{"kind":"button","action":"next","payload":null}""") as SceneNode.Button
        assertNull(missing.payload)
        assertNull(explicit.payload)
        assertTrue(roundTripPayload("null") === JSONObject.NULL)
    }

    @Test
    fun parsesColumnWithTextButtonDivider() {
        val json = """
            {
              "kind": "column",
              "gap": 12,
              "children": [
                { "kind": "text", "text": "Привет", "size": "l", "weight": "bold" },
                { "kind": "button", "label": "Вскрыть", "action": "reveal", "payload": "A", "variant": "primary" },
                { "kind": "divider" }
              ]
            }
        """.trimIndent()

        val node = SceneJson.parse(json) as SceneNode.Column
        assertEquals(12f, node.gap ?: 0f)
        assertEquals(Align.START, node.align)
        assertEquals(3, node.children.size)

        val text = node.children[0] as SceneNode.Text
        assertEquals("Привет", text.text)
        assertEquals(TextSize.L, text.size)
        assertEquals(TextWeight.BOLD, text.weight)

        val button = node.children[1] as SceneNode.Button
        assertEquals("Вскрыть", button.label)
        assertEquals("reveal", button.action)
        assertEquals("A", button.payload)
        assertEquals(ButtonVariant.PRIMARY, button.variant)
        assertEquals(false, button.disabled)

        assertTrue(node.children[2] is SceneNode.Divider)
    }

    @Test
    fun defaultsOnMissingFields() {
        val node = SceneJson.parse("""{ "kind": "text", "text": "x" }""") as SceneNode.Text
        assertEquals(TextSize.M, node.size)
        assertEquals(TextWeight.NORMAL, node.weight)
        assertEquals(null, node.color)
    }

    @Test
    fun parsesTextAndNumberInputs() {
        val text = SceneJson.parse(
            """{"kind":"input","action":"guess","placeholder":"Ваш ответ","submitLabel":"Угадать"}""",
        ) as SceneNode.Input
        assertEquals("guess", text.action)
        assertEquals("text", text.inputType)
        assertEquals("Ваш ответ", text.placeholder)
        assertEquals("Угадать", text.submitLabel)

        val number = SceneJson.parse(
            """{"kind":"input","action":"score","inputType":"number","value":"7"}""",
        ) as SceneNode.Input
        assertEquals("number", number.inputType)
        assertEquals("7", number.value)
    }
}
