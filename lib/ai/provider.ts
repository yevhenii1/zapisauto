// Єдине місце, яке знає про конкретний сервіс ШІ.
// Якщо колись зміниться модель чи сервіс — правимо лише цей файл.

const MODEL = process.env.AI_IMAGE_MODEL || 'gemini-nano-banana-2.1';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1/models/${MODEL}:generateContent`;

// Орієнтовна ціна однієї картинки 1K у доларах (для статистики витрат)
export const AI_IMAGE_COST_USD = 0.0336;

export interface InputImage { mime: string; base64: string }
export interface OutputImage { mime: string; bytes: Buffer }

export class AiError extends Error {
  constructor(message: string, public status?: number) { super(message); }
}

export async function generateImage(opts: {
  prompt: string;
  image?: InputImage;      // для «Покращити моє фото»
  aspect?: '16:9' | '1:1';
}): Promise<OutputImage> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError('GEMINI_API_KEY is not set');

  const parts: unknown[] = [{ text: opts.prompt }];
  if (opts.image) parts.push({ inline_data: { mime_type: opts.image.mime, data: opts.image.base64 } });

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: { aspectRatio: opts.aspect ?? '16:9', imageSize: '1K' },
      },
    }),
    signal: AbortSignal.timeout(90_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new AiError(`Gemini ${res.status}: ${text.slice(0, 300)}`, res.status);
  }

  type Part = { inlineData?: { mimeType: string; data: string }; inline_data?: { mime_type: string; data: string } };
  const json = await res.json() as { candidates?: { content?: { parts?: Part[] } }[] };
  for (const p of json.candidates?.[0]?.content?.parts ?? []) {
    const d = p.inlineData ?? (p.inline_data && { mimeType: p.inline_data.mime_type, data: p.inline_data.data });
    if (d?.data) return { mime: d.mimeType || 'image/png', bytes: Buffer.from(d.data, 'base64') };
  }
  throw new AiError('No image in response (maybe blocked by safety filters)');
}