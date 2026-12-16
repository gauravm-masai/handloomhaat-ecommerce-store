import "server-only";

/** Thrown for any failure of the AI service: no key, a timeout, an error reply or an unusable answer. */
export class AiUnavailable extends Error {}

export type Turn = { role: "user" | "model"; text: string; images?: ImageData[] };
export type Generate = (input: { system: string; turns: Turn[] }) => Promise<string>;

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const TIMEOUT_MS = 20_000;

/** The text of the model's answer inside an Interactions reply, or null if it has none. Pure, so it is tested alone. */
export function answerText(reply: unknown): string | null {
  const steps = (reply as { steps?: { type?: string; content?: { type?: string; text?: string }[] }[] } | null)?.steps;
  if (!Array.isArray(steps)) return null;
  const text = steps
    .filter((s) => s.type === "model_output")
    .flatMap((s) => s.content ?? [])
    .filter((c) => c.type === "text" && typeof c.text === "string")
    .map((c) => c.text)
    .join("")
    .trim();
  return text || null;
}

/**
 * The one door to Google Gemini. Every request says store: false, so Google does
 * not keep the conversation for later use. The key stays on the server. Any
 * failure is one error type, which the callers turn into "AI is not available
 * right now" and a returned allowance.
 */
export const generate: Generate = async ({ system, turns }) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiUnavailable("GEMINI_API_KEY is not set");
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GEMINI_MODEL || DEFAULT_MODEL,
        system_instruction: system,
        input: turns.map((t) => ({
          type: t.role === "user" ? "user_input" : "model_output",
          content: [{ type: "text", text: t.text }, ...(t.images ?? []).map((i) => ({ type: "image", mime_type: i.mimeType, data: i.data }))],
        })),
        store: false,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new AiUnavailable(`Gemini answered ${response.status}`);
    const text = answerText(await response.json());
    if (!text) throw new AiUnavailable("Gemini gave no text");
    return text;
  } catch (error) {
    throw error instanceof AiUnavailable ? error : new AiUnavailable(error instanceof Error ? error.message : "Gemini failed");
  }
};

export type ImageData = { mimeType: string; data: string };
export type GenerateImage = (input: { prompt: string; images: ImageData[] }) => Promise<ImageData>;

const DEFAULT_IMAGE_MODEL = "gemini-nano-banana-3";
const IMAGE_TIMEOUT_MS = 90_000;

/** The first picture in an Interactions reply, or null. Pure, so it is tested alone. */
export function answerImage(reply: unknown): ImageData | null {
  const steps = (reply as { steps?: { type?: string; content?: { type?: string; data?: string; mime_type?: string }[] }[] } | null)?.steps;
  if (!Array.isArray(steps)) return null;
  const part = steps
    .filter((s) => s.type === "model_output")
    .flatMap((s) => s.content ?? [])
    .find((c) => c.type === "image" && typeof c.data === "string");
  return part?.data ? { mimeType: part.mime_type ?? "image/jpeg", data: part.data } : null;
}

/**
 * A new picture from a prompt and input pictures, with store: false like every
 * request. Nothing sent or received is logged: the error carries a status only.
 */
export const generateImage: GenerateImage = async ({ prompt, images }) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiUnavailable("GEMINI_API_KEY is not set");
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json", "Api-Revision": "2026-05-20" },
      body: JSON.stringify({
        model: process.env.GEMINI_IMAGE_MODEL || DEFAULT_IMAGE_MODEL,
        store: false,
        input: [{ type: "text", text: prompt }, ...images.map((i) => ({ type: "image", mime_type: i.mimeType, data: i.data }))],
        response_format: { type: "image", mime_type: "image/jpeg", aspect_ratio: "3:4", image_size: "1K" },
      }),
      signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
    });
    if (!response.ok) throw new AiUnavailable(`Gemini answered ${response.status}`);
    const image = answerImage(await response.json());
    if (!image) throw new AiUnavailable("Gemini gave no picture");
    return image;
  } catch (error) {
    throw error instanceof AiUnavailable ? error : new AiUnavailable("Gemini failed");
  }
};
