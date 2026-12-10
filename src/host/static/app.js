const gamesNode = document.querySelector("#games");
const countNode = document.querySelector("#count");
const statusNode = document.querySelector("#publish-status");
const tokenNode = document.querySelector("#token");
const savedToken = sessionStorage.getItem("catalog-admin-token");
if (savedToken) tokenNode.value = savedToken;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

async function refreshCatalog() {
  gamesNode.replaceChildren(element("p", "muted", "Загрузка каталога…"));
  try {
    const response = await fetch("/api/games");
    if (!response.ok) throw new Error("Не удалось загрузить каталог");
    const games = await response.json();
    countNode.textContent = `${games.length} игр`;
    gamesNode.replaceChildren();
    if (!games.length) gamesNode.append(element("p", "muted", "В каталоге пока нет игр."));
    for (const game of games) {
      const card = element("article", "game-tile");
      const thumb = element("div", "game-thumb");
      if (game.iconUrl) {
        const img = document.createElement("img");
        img.src = game.iconUrl;
        img.alt = game.title;
        img.loading = "lazy";
        thumb.append(img);
      } else {
        thumb.append(element("span", "game-icon", game.icon || "🎲"));
      }
      const title = element("h3", "game-title", game.title);
      const detail = element("span", "game-detail", `${game.minPlayers}–${game.maxPlayers} игроков`);
      const download = element("a", "download", "Скачать");
      download.href = `${game.downloadUrl}?version=${encodeURIComponent(game.version)}`;
      download.download = `${game.id}.js`;
      card.title = game.description || game.title;
      card.append(thumb, title, detail, download);
      gamesNode.append(card);
    }
  } catch (error) {
    gamesNode.replaceChildren(element("p", "error", error.message));
  }
}

document.querySelector("#refresh").addEventListener("click", refreshCatalog);
tokenNode.addEventListener("change", () => sessionStorage.setItem("catalog-admin-token", tokenNode.value));
document.querySelector("#publish").addEventListener("submit", async (event) => {
  event.preventDefault();
  statusNode.textContent = "Загружаю…";
  statusNode.className = "muted";
  const form = event.currentTarget;
  const data = new FormData(form);
  const files = [...form.elements.files.files];
  const players = String(data.get("players") || "2-4").match(/\d+/g)?.map(Number) || [2, 4];
  const token = tokenNode.value.trim();
  if (!token) { statusNode.textContent = "Введите ключ администратора."; statusNode.className = "error"; return; }
  if (!files.some((file) => file.name === "bundle.js")) { statusNode.textContent = "В наборе нужен собранный файл bundle.js."; statusNode.className = "error"; return; }
  const headers = { Authorization: `Bearer ${token}` };
  try {
    const created = await fetch("/api/admin/games", {
      method: "POST", headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ id: data.get("id"), title: data.get("title"), description: data.get("description"), icon: data.get("icon"), minPlayers: players[0], maxPlayers: players[1] ?? players[0] }),
    });
    const result = await created.json();
    if (!created.ok) throw new Error(result.error || "Не удалось зарегистрировать игру");
    for (const file of files) {
      const uploaded = await fetch(`/api/admin/games/${encodeURIComponent(data.get("id"))}/files/${encodeURIComponent(file.name)}`, { method: "PUT", headers, body: file });
      const uploadResult = await uploaded.json();
      if (!uploaded.ok) throw new Error(`${file.name}: ${uploadResult.error || "ошибка загрузки"}`);
    }
    statusNode.textContent = "Игра опубликована. Она появится в каталоге телевизора.";
    statusNode.className = "success";
    form.reset();
    await refreshCatalog();

// --- Gemini AI Studio ---
const aiBadge = document.querySelector("#ai-mode-badge");
const aiGenStatus = document.querySelector("#ai-gen-status");
const aiGmOutput = document.querySelector("#ai-gm-output");

async function loadAiStatus() {
  if (!aiBadge) return;
  try {
    const res = await fetch("/api/ai/status");
    const info = await res.json();
    aiBadge.textContent = info.configured
      ? `Gemini Live · ${info.model}`
      : `Демо-режим · задайте GEMINI_API_KEY`;
    aiBadge.className = info.configured ? "private success" : "private";
  } catch {
    aiBadge.textContent = "AI недоступен";
  }
}

document.querySelector("#ai-gen-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const token = tokenNode.value.trim();
  if (!token) {
    aiGenStatus.textContent = "Введите ключ администратора ниже (в блоке «Опубликовать игру»).";
    aiGenStatus.className = "ai-output error";
    return;
  }
  aiGenStatus.textContent = "Генерирую код, собираю bundle.js и проверяю в песочнице…";
  aiGenStatus.className = "ai-output muted";
  try {
    const res = await fetch("/api/ai/generate-game", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        prompt: data.get("prompt"),
        title: data.get("title"),
        players: data.get("players"),
        icon: data.get("icon"),
        language: "ru",
      }),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || "Ошибка генерации");
    aiGenStatus.textContent = `Готово (${out.mode}, ${out.model}): «${out.game.title}» (${out.smokeReport.bundleBytes} Б, автотест: ${out.smokeReport.actionsDispatched} ходов) опубликована в каталог ТВ!`;
    aiGenStatus.className = "ai-output success";
    form.reset();
    await refreshCatalog();
  } catch (err) {
    aiGenStatus.textContent = err.message;
    aiGenStatus.className = "ai-output error";
  }
});

document.querySelector("#ai-gm-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const mode = String(data.get("mode") || "explain-words");
  const topic = String(data.get("topic") || "").trim();
  aiGmOutput.hidden = false;
  aiGmOutput.textContent = "Запрашиваю Gemini…";
  try {
    const endpoint = mode === "commentary" ? "/api/ai/commentary" : "/api/ai/content-pack";
    const payload = mode === "commentary"
      ? { gameTitle: "Туманы цитадели", event: topic, language: "ru" }
      : { topic, kind: mode, count: 6, language: "ru" };
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || "Ошибка AI-ведущего");
    aiGmOutput.textContent = JSON.stringify(out, null, 2);
  } catch (err) {
    aiGmOutput.textContent = `Ошибка: ${err.message}`;
  }
});

loadAiStatus();
  } catch (error) {
    statusNode.textContent = error.message;
    statusNode.className = "error";
  }
});

refreshCatalog();

// --- Gemini AI Studio ---
const aiBadge = document.querySelector("#ai-mode-badge");
const aiGenStatus = document.querySelector("#ai-gen-status");
const aiGmOutput = document.querySelector("#ai-gm-output");

async function loadAiStatus() {
  if (!aiBadge) return;
  try {
    const res = await fetch("/api/ai/status");
    const info = await res.json();
    aiBadge.textContent = info.configured
      ? `Gemini Live · ${info.model}`
      : `Демо-режим · задайте GEMINI_API_KEY`;
    aiBadge.className = info.configured ? "private success" : "private";
  } catch {
    aiBadge.textContent = "AI недоступен";
  }
}

document.querySelector("#ai-gen-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const token = tokenNode.value.trim();
  if (!token) {
    aiGenStatus.textContent = "Введите ключ администратора ниже (в блоке «Опубликовать игру»).";
    aiGenStatus.className = "ai-output error";
    return;
  }
  aiGenStatus.textContent = "Генерирую код, собираю bundle.js и проверяю в песочнице…";
  aiGenStatus.className = "ai-output muted";
  try {
    const res = await fetch("/api/ai/generate-game", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        prompt: data.get("prompt"),
        title: data.get("title"),
        players: data.get("players"),
        icon: data.get("icon"),
        language: "ru",
      }),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || "Ошибка генерации");
    aiGenStatus.textContent = `Готово (${out.mode}, ${out.model}): «${out.game.title}» (${out.smokeReport.bundleBytes} Б, автотест: ${out.smokeReport.actionsDispatched} ходов) опубликована в каталог ТВ!`;
    aiGenStatus.className = "ai-output success";
    form.reset();
    await refreshCatalog();
  } catch (err) {
    aiGenStatus.textContent = err.message;
    aiGenStatus.className = "ai-output error";
  }
});

document.querySelector("#ai-gm-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const mode = String(data.get("mode") || "explain-words");
  const topic = String(data.get("topic") || "").trim();
  aiGmOutput.hidden = false;
  aiGmOutput.textContent = "Запрашиваю Gemini…";
  try {
    const endpoint = mode === "commentary" ? "/api/ai/commentary" : "/api/ai/content-pack";
    const payload = mode === "commentary"
      ? { gameTitle: "Туманы цитадели", event: topic, language: "ru" }
      : { topic, kind: mode, count: 6, language: "ru" };
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || "Ошибка AI-ведущего");
    aiGmOutput.textContent = JSON.stringify(out, null, 2);
  } catch (err) {
    aiGmOutput.textContent = `Ошибка: ${err.message}`;
  }
});

loadAiStatus();
