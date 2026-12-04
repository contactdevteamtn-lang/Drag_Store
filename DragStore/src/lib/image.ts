const ACCEPTED = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp"];
const MAX_INPUT_BYTES = 10 * 1024 * 1024;

/**
 * Re-encodes an uploaded picture to a small WebP data URL. Re-drawing through a canvas also strips
 * metadata (EXIF/GPS) and anything that is not pixels (e.g. scripts embedded in SVG — SVG is refused).
 */
export function imageFileToDataUrl(file: File, max = 320, quality = 0.85): Promise<string> {
  if (!ACCEPTED.includes(file.type))
    return Promise.reject(new Error("Format d'image non supporté (PNG, JPEG, WebP)"));
  if (file.size > MAX_INPUT_BYTES)
    return Promise.reject(new Error("Image trop lourde (10 Mo max)"));
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image illisible"));
    };
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas indisponible"));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/webp", quality));
    };
    img.src = url;
  });
}
