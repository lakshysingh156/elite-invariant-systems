import { createHash, randomBytes } from "node:crypto";

export function generateRuntimeToken(): string {
  return `inv_${randomBytes(32).toString("base64url")}`;
}

export function hashRuntimeToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function runtimeTokenLast4(token: string): string {
  return token.slice(-4);
}
