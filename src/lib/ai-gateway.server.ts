export interface AiChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

function resolveEndpoint(): string {
  const baseUrl = process.env.AI_BASE_URL?.trim() || "https://api.openai.com/v1";
  const endpoint = new URL(baseUrl);
  if (endpoint.protocol !== "https:") {
    throw new Error("AI_BASE_URL must use HTTPS.");
  }
  if (!endpoint.pathname.replace(/\/$/, "").endsWith("/chat/completions")) {
    endpoint.pathname = `${endpoint.pathname.replace(/\/$/, "")}/chat/completions`;
  }
  return endpoint.toString();
}

export async function chatCompletion(opts: {
  model?: string;
  messages: AiChatMessage[];
  temperature?: number;
}): Promise<string> {
  const key = process.env.AI_API_KEY?.trim();
  if (!key) throw new Error("AI_API_KEY is not configured.");

  const res = await fetch(resolveEndpoint(), {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: opts.model ?? process.env.AI_MODEL?.trim() ?? "gpt-4o-mini",
      messages: opts.messages,
      temperature: opts.temperature ?? 0.2,
    }),
  });

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error("The AI provider rejected the configured credentials.");
    }
    if (res.status === 429) throw new Error("AI rate limit reached — try again in a moment.");
    if (res.status === 402) throw new Error("The AI provider billing balance needs attention.");
    throw new Error(`AI provider error ${res.status}.`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return json.choices?.[0]?.message?.content ?? "";
}
