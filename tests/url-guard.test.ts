import { describe, expect, it } from "vitest";
import { assertPublicSpecUrl, isPublicIp, isPublicSpecUrl } from "@/lib/url-guard.server";

describe("public spec URL guard", () => {
  it("accepts public HTTPS hosts and IP literals", () => {
    expect(assertPublicSpecUrl("https://api.example.com/openapi.json").hostname).toBe(
      "api.example.com",
    );
    expect(assertPublicSpecUrl("https://8.8.8.8/openapi.json").hostname).toBe("8.8.8.8");
    expect(assertPublicSpecUrl("https://[2606:4700:4700::1111]/openapi.json").hostname).toBe(
      "[2606:4700:4700::1111]",
    );
  });

  it.each([
    "http://example.com/openapi.json",
    "https://user:pass@example.com/openapi.json",
    "https://example.com:8443/openapi.json",
    "https://localhost/openapi.json",
    "https://api.internal/openapi.json",
    "https://service.local/openapi.json",
    "https://127.0.0.1/openapi.json",
    "https://[::1]/openapi.json",
    "https://2130706433/openapi.json",
    "https://0x7f000001/openapi.json",
  ])("rejects unsafe URL %s", (url) => {
    expect(isPublicSpecUrl(url)).toBe(false);
  });

  it.each([
    "0.0.0.0",
    "10.0.0.1",
    "100.64.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.0.0.1",
    "192.168.1.1",
    "198.18.0.1",
    "224.0.0.1",
    "240.0.0.1",
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "fc00::1",
    "fd00::1",
    "fe80::1",
    "64:ff9b::7f00:1",
  ])("rejects private or reserved IP %s", (ip) => {
    expect(isPublicIp(ip)).toBe(false);
  });

  it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111", "2001:4860:4860::8888"])(
    "accepts public IP %s",
    (ip) => {
      expect(isPublicIp(ip)).toBe(true);
    },
  );
});
