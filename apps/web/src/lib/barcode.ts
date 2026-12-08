import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from "@zxing/library";

/**
 * Decodes barcodes from video frames with zxing (iOS Safari has no BarcodeDetector).
 * Frames are sampled ~6/s on a downscaled canvas to keep the phone cool.
 */
export function createBarcodeScanner() {
  const hints = new Map<DecodeHintType, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.QR_CODE]],
    [DecodeHintType.TRY_HARDER, true],
  ]);
  const reader = new MultiFormatReader();
  reader.setHints(hints);
  const canvas = document.createElement("canvas");

  function decodeFrame(video: HTMLVideoElement): string | null {
    if (!video.videoWidth) return null;
    const scale = Math.min(1, 800 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const lum = new Uint8ClampedArray(width * height);
    for (let i = 0, j = 0; i < data.length; i += 4, j++) lum[j] = (data[i] * 306 + data[i + 1] * 601 + data[i + 2] * 117) >> 10;
    try {
      return reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(lum, width, height)))).getText();
    } catch {
      return null; // NotFoundException on most frames
    }
  }

  /** Starts polling; returns a stop function. */
  function start(video: HTMLVideoElement, onFound: (code: string) => void): () => void {
    const id = window.setInterval(() => {
      const code = decodeFrame(video);
      if (code) onFound(code);
    }, 160);
    return () => window.clearInterval(id);
  }

  return { start, decodeFrame };
}
