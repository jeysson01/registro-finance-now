import { NextResponse } from "next/server";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  analizarComprobanteConGemini,
  normalizeImageMimeType,
} from "@/lib/gemini-comprobantes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let buffer: Buffer;
    let mimeType: string;

    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { imagen?: string; mimeType?: string };
      if (!body.imagen) {
        return NextResponse.json(
          { error: "Falta el campo 'imagen' (base64)." },
          { status: 400 }
        );
      }
      const limpio = body.imagen.replace(/^data:image\/\w+;base64,/, "");
      buffer = Buffer.from(limpio, "base64");
      mimeType = normalizeImageMimeType(body.mimeType || "image/jpeg");
    } else {
      const form = await request.formData();
      const file = form.get("comprobante") ?? form.get("voucher");
      if (!(file instanceof File) || file.size === 0) {
        return NextResponse.json(
          { error: "Envía una imagen en el campo 'comprobante'." },
          { status: 400 }
        );
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { error: "La imagen supera el límite de 8 MB." },
          { status: 400 }
        );
      }
      mimeType = normalizeImageMimeType(file.type);
      buffer = Buffer.from(await file.arrayBuffer());
    }

    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        { error: "Formato no permitido. Usa JPG, PNG o WEBP." },
        { status: 400 }
      );
    }

    if (buffer.length > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "La imagen supera el límite de 8 MB." },
        { status: 400 }
      );
    }

    const data = await analizarComprobanteConGemini(buffer, mimeType);
    return NextResponse.json(data);
  } catch (err) {
    const error = err as Error & { status?: number };
    console.error("Error Gemini:", error?.message || err);
    const status = error?.status;
    let mensaje = error?.message?.includes("GEMINI_API_KEY")
      ? error.message
      : "No se pudo analizar el comprobante.";
    if (status === 429) {
      mensaje = "Límite gratuito alcanzado. Intenta en un minuto.";
    }
    if (status === 402) {
      mensaje =
        "El proyecto de la API key no tiene créditos. Usa una clave de un proyecto en nivel gratuito.";
    }
    return NextResponse.json(
      { error: mensaje },
      { status: status === 429 || status === 402 ? status : 500 }
    );
  }
}
