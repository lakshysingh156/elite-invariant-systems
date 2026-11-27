import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const MAX_BODY_BYTES = 256 * 1024;
const runtimeBatchSchema = z.object({
  samples: z
    .array(
      z.object({
        eventId: z.string().uuid(),
        timestamp: z
          .string()
          .datetime({ offset: true })
          .refine((value) => {
            const timestamp = Date.parse(value);
            return (
              timestamp >= Date.now() - 24 * 60 * 60_000 && timestamp <= Date.now() + 5 * 60_000
            );
          }, "Sample timestamps must be within the accepted 24-hour window"),
        method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]),
        path: z
          .string()
          .min(1)
          .max(500)
          .refine((value) => value.startsWith("/")),
        statusCode: z.number().int().min(100).max(599),
        latencyMs: z.number().int().min(0).max(300_000),
      }),
    )
    .min(1)
    .max(100)
    .refine(
      (samples) =>
        new Set(samples.map((sample) => sample.eventId.toLowerCase())).size === samples.length,
      { message: "Event IDs must be unique within a batch" },
    ),
});

async function readBoundedText(request: Request): Promise<string> {
  if (!request.body) throw new Error("Request body is required");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new Error("Request body is too large");
    }
    chunks.push(value);
  }
  const combined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

export const Route = createFileRoute("/api/public/hooks/runtime")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const declaredLength = Number(request.headers.get("content-length") ?? 0);
        if (declaredLength > MAX_BODY_BYTES) {
          return Response.json({ error: "Payload too large" }, { status: 413 });
        }

        let body: unknown;
        try {
          body = JSON.parse(await readBoundedText(request));
        } catch (error) {
          const tooLarge = error instanceof Error && error.message === "Request body is too large";
          return Response.json(
            { error: tooLarge ? "Payload too large" : "Invalid JSON payload" },
            { status: tooLarge ? 413 : 400 },
          );
        }

        const parsed = runtimeBatchSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ error: "Invalid runtime sample batch" }, { status: 400 });
        }

        const authorization = request.headers.get("authorization") ?? "";
        const match = /^Bearer\s+(.+)$/i.exec(authorization);
        if (!match || match[1].length > 200) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }

        try {
          const [{ hashRuntimeToken }, { supabaseAdmin }] = await Promise.all([
            import("@/lib/runtime-token.server"),
            import("@/integrations/supabase/client.server"),
          ]);
          const { data, error } = await supabaseAdmin
            .rpc("ingest_runtime_metrics", {
              _token_hash: hashRuntimeToken(match[1]),
              _samples: parsed.data.samples,
            })
            .single();
          if (error) {
            if (error.code === "28000") {
              return Response.json({ error: "Unauthorized" }, { status: 401 });
            }
            if (error.code === "54000") {
              return Response.json({ error: "Rate limit exceeded" }, { status: 429 });
            }
            console.error("[invariant] Runtime ingestion failed:", error);
            return Response.json({ error: "Unable to ingest telemetry" }, { status: 500 });
          }
          return Response.json({
            accepted: data.samples_written,
            duplicates: parsed.data.samples.length - data.samples_written,
            bucketsWritten: data.buckets_written,
          });
        } catch (error) {
          console.error("[invariant] Runtime ingestion failed:", error);
          return Response.json({ error: "Unable to ingest telemetry" }, { status: 500 });
        }
      },
    },
  },
});
