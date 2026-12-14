export interface ResizedScreenshotPayload {
  fileName: string;
  mimeType: 'image/jpeg';
  base64: string;
}

export interface ResizeScreenshotOptions {
  maxWidth?: number;
  quality?: number;
}

const DEFAULT_MAX_SCREENSHOT_WIDTH = 900;
const DEFAULT_JPEG_QUALITY = 0.8;

/**
 * Downscales an image File in-browser (default max width 900px, JPEG 0.8) and returns base64 data
 * without storing the image in localStorage or disk.
 */
export async function compressScreenshotForGemini(
  file: File,
  options: ResizeScreenshotOptions = {}
): Promise<ResizedScreenshotPayload> {
  const maxWidth = options.maxWidth ?? DEFAULT_MAX_SCREENSHOT_WIDTH;
  const quality = options.quality ?? DEFAULT_JPEG_QUALITY;
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Gagal membaca file gambar "${file.name}".`));
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width || maxWidth;
    const naturalH = img.naturalHeight || img.height || maxWidth;
    const scale = naturalW > maxWidth ? maxWidth / naturalW : 1;
    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung kanvas untuk mengecilkan gambar.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

    // Release canvas bitmap memory immediately
    canvas.width = 0;
    canvas.height = 0;

    return {
      fileName: file.name,
      mimeType: 'image/jpeg',
      base64,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
