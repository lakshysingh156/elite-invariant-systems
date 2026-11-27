import { afterEach, describe, expect, it, vi } from "vitest";

import { chatCompletion } from "@/lib/ai-gateway.server";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("AI gateway", () => {
  it("fails closed when no API key is configured", async () => {
    vi.stubEnv("AI_API_KEY", "");

    await expect(
      chatCompletion({ messages: [{ role: "user", content: "Hello" }] }),
    ).rejects.toThrow("AI_API_KEY is not configured");
  });

  it("supports a custom OpenAI-compatible provider", async () => {
    vi.stubEnv("AI_API_KEY", "test-key");
    vi.stubEnv("AI_BASE_URL", "https://router.example/v1/");
    vi.stubEnv("AI_MODEL", "custom-model");
    const fetchMock = vi.fn(async () =>
      Response.json({ choices: [{ message: { content: "Grounded answer" } }] }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const answer = await chatCompletion({
      messages: [{ role: "user", content: "What changed?" }],
      temperature: 0.1,
    });

    expect(answer).toBe("Grounded answer");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://router.example/v1/chat/completions",
      expect.objectContaining({
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-key",
        },
        body: expect.stringContaining('"model":"custom-model"'),
      }),
    );
  });

  it("returns a sanitized rate-limit error", async () => {
    vi.stubEnv("AI_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("secret provider body", { status: 429 })),
    );

    await expect(chatCompletion({ messages: [] })).rejects.toThrow(
      "AI rate limit reached — try again in a moment.",
    );
  });
});
