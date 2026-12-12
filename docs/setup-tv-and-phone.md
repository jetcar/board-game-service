# Step-by-Step Setup: TV, Phone & Custom Games

This guide is written for a **User + AI Agent** pair. The user handles clicks on the TV remote/phone, and the agent runs the build/install commands on the PC.

---

## Part 1 — Set Up the Android TV (Developer Mode)

1. **User on TV:** Open **Settings** → **Device Preferences** → **About**.
2. **User on TV:** Scroll to **Build** (or **OS Build**) and press **OK** on the remote **7 times** until you see *"You are now a developer!"*.
3. **User on TV:** Go back to **Device Preferences** → **Developer options**.
4. **User on TV:** Turn on **USB debugging** (and **Network / Wireless debugging** if shown).
5. **User on TV:** Find the TV's Wi-Fi IP address in **Settings** → **Network & Internet** (e.g. `192.168.0.25`). Tell the agent this IP.
6. **Agent on PC:** Connect over ADB and verify the exact TV model before installing:
   ```bash
   adb connect <TV_IP>:5555
   adb devices -l
   ```
7. **User on TV:** A popup *"Allow USB debugging?"* will appear on the TV screen — check *"Always allow from this computer"* and press **OK**.

---

## Part 2 — Install the App on the TV

**Agent on PC:** Build and install the TV APK to the verified device:

```bash
cd android
./gradlew assembleTvDebug
adb -s <TV_IP>:5555 install -r app/build/outputs/apk/tv/debug/app-tv-debug.apk
```

Now open **Board Game** on your TV and pick any game.

---

## Part 3 — Phone Controller (Optional — You Can Skip This!)

Players **do not need to install anything** on their phones.

- **Option A — Browser (Zero Install, Recommended):**
  Scan the QR code on the TV, or open `http://<TV_IP>:8082` in any mobile or desktop browser, enter the room code and a unique player name.
- **Option B — Android Phone App (Optional):**
  1. On your phone: **Settings** → **About phone** → tap **Build number** 7 times.
  2. **Settings** → **System** → **Developer options** → enable **USB debugging** (or **Wireless debugging**).
  3. Plug the phone into the PC via USB (or `adb connect <PHONE_IP>:<PORT>`) and tap **Allow** on the phone.
  4. Agent builds and installs:
     ```bash
     cd android
     ./gradlew assemblePhoneDebug
     adb -s <PHONE_ID> install -r app/build/outputs/apk/phone/debug/app-phone-debug.apk
     ```

---

## Part 4 — Adding Your Own Games

1. **User tells the Agent:**
   *"Create a new game `<my-game>` called `<Title>` with these rules: ..."*
   (Or point the agent to an existing `src/games/<id>/AGENT_PROMPT.md` to build a game from scratch.)
2. **Agent scaffolds and implements:**
   - Runs `npm run new-game -- <my-game> "<Title>"`
   - Writes the game in `src/games/<my-game>/index.ts` using `src/sdk/types.ts` and `src/sdk/scene.ts` (keeping private data strictly in `render(ctx).players[pid]`)
   - Writes `src/games/<my-game>/smoke.ts`
3. **Agent verifies:**
   ```bash
   npm run typecheck
   npm run bundle-games
   npx tsx src/games/<my-game>/smoke.ts
   ```
4. **Update the TV:**
   Either reinstall the TV APK (`./gradlew assembleTvDebug` + `adb install -r ...`), or start the catalog server (`npm start` on `http://localhost:8080`) and upload `bundle.js` so the TV downloads it directly.
