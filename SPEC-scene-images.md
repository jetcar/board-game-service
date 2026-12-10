# SPEC: inline game images

Game bundles may include local PNG artwork. The SDK exposes keyed image nodes with an
optional normalized source crop and output size. Bundling embeds artwork as base64 data
URLs in the game package; snapshots refer to an asset key rather than copying image bytes
into every node. TV and phone decode the same package assets and render the same image node.

Acceptance: images render on both screens, game downloads remain self-contained, missing or
invalid assets degrade to a visible placeholder, and image data is transferred to phones once.
