// Official Google Gemini REST API client (zero extra dependencies, Node 20+ fetch).
// Set GEMINI_API_KEY in the environment to switch from demo mode to live Gemini inference.

export interface GeminiRequest {
  systemInstruction?: string;
  prompt: string;
  responseMimeType?: "text/plain" | "application/json";
  temperature?: number;
  maxOutputTokens?: number;
  model?: string;
}

export interface GeminiResponse {
  text: string;
  model: string;
  usage?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
}

export function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY ?? "").trim();
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey().length > 0;
}

export function getGeminiModel(): string {
  return (process.env.GEMINI_MODEL ?? "gemini-2.5-flash").trim() || "gemini-2.5-flash";
}

export function getAiStatus() {
  const configured = isGeminiConfigured();
  return {
    configured,
    mode: configured ? ("gemini" as const) : ("demo" as const),
    model: getGeminiModel(),
    provider: "Google Gemini API (generativelanguage.googleapis.com)",
    capabilities: ["game-generator", "content-pack", "tv-commentary"] as const,
  };
}

export async function generateWithGemini(req: GeminiRequest): Promise<GeminiResponse> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  const model = req.model ?? getGeminiModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts: [{ text: req.prompt }] }],
    generationConfig: {
      temperature: req.temperature ?? 0.7,
      maxOutputTokens: req.maxOutputTokens ?? 8192,
      ...(req.responseMimeType ? { responseMimeType: req.responseMimeType } : {}),
    },
  };
  if (req.systemInstruction) {
    body.systemInstruction = { parts: [{ text: req.systemInstruction }] };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const raw = await res.text();
    if (!res.ok) {
      throw new Error(`Gemini API HTTP ${res.status}: ${raw.slice(0, 300)}`);
    }
    const parsed = JSON.parse(raw) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      usageMetadata?: GeminiResponse["usage"];
    };
    const text = parsed.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text.trim()) {
      throw new Error("Gemini API returned an empty candidate");
    }
    return { text, model, usage: parsed.usageMetadata };
  } finally {
    clearTimeout(timer);
  }
}
