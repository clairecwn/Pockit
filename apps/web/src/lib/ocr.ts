/** Reads text from a photo with tesseract.js (Japanese + English). Loaded lazily; the engine and language data download on first use, then are cached by the service worker. */
export async function recognizeText(image: Blob, onProgress?: (p: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("jpn+eng", 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") onProgress?.(m.progress);
    },
  });
  try {
    const { data } = await worker.recognize(image);
    return cleanOcr(data.text);
  } finally {
    await worker.terminate();
  }
}

/** Japanese text has no spaces; OCR often inserts them between CJK characters. */
export function cleanOcr(raw: string): string {
  return raw
    .replace(/([　-ヿ一-鿿＀-￯])[ \t]+(?=[　-ヿ一-鿿＀-￯])/g, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
