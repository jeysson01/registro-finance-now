import { afterEach, describe, expect, it } from "vitest";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  BANCOS_SOPORTADOS,
  analizarComprobanteConGemini,
  normalizeImageMimeType,
} from "@/lib/gemini-comprobantes";

describe("gemini-comprobantes helpers", () => {
  const originalKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });

  it("normaliza image/jpg a image/jpeg y respeta formatos soportados", () => {
    expect(normalizeImageMimeType("IMAGE/JPG")).toBe("image/jpeg");
    expect(normalizeImageMimeType("image/png")).toBe("image/png");
    expect(ALLOWED_IMAGE_MIME_TYPES.has(normalizeImageMimeType("image/jpg"))).toBe(true);
    expect(ALLOWED_IMAGE_MIME_TYPES.has("image/webp")).toBe(true);
    expect(ALLOWED_IMAGE_MIME_TYPES.has("application/pdf")).toBe(false);
  });

  it("incluye los bancos y billeteras peruanas esperados", () => {
    expect(BANCOS_SOPORTADOS).toContain("Yape");
    expect(BANCOS_SOPORTADOS).toContain("Plin");
    expect(BANCOS_SOPORTADOS).toContain("BBVA");
    expect(BANCOS_SOPORTADOS).toContain("Interbank");
    expect(BANCOS_SOPORTADOS).toContain("BCP");
  });

  it("falla con mensaje claro si falta GEMINI_API_KEY", async () => {
    delete process.env.GEMINI_API_KEY;
    await expect(
      analizarComprobanteConGemini(Buffer.from("fake"), "image/jpeg")
    ).rejects.toThrow("GEMINI_API_KEY");
  });
});
