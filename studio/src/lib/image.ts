import { t } from "@/lib/i18n";
// Rasmni brauzerda kichraytirib JPEG data URL ga aylantirish.
export function imageToDataUrl(file: Blob, max = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => reject(new Error(t("Could not read the image")));
    img.src = URL.createObjectURL(file);
  });
}

/** data:image/jpeg;base64,... → [mime, base64] */
export function splitDataUrl(url: string): [string, string] {
  const m = /^data:([^;]+);base64,(.*)$/.exec(url);
  return m ? [m[1], m[2]] : ["image/jpeg", ""];
}

function loadImage(src: Blob | string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = typeof src === "string" ? src : URL.createObjectURL(src);
    img.onload = () => {
      if (typeof src !== "string") URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => reject(new Error(t("Could not read the image")));
    img.src = url;
  });
}

/** Approximate bytes of a base64 data URL. */
export const dataUrlBytes = (url: string) => Math.round(((url.length - url.indexOf(",") - 1) * 3) / 4);

/**
 * Smaller image for the app: at most `max` px, WebP when the image has transparency
 * (keeps it), else the smaller of JPEG / WebP. Returns the original when that is not smaller.
 */
export async function optimizeImage(src: Blob | string, max = 1600, quality = 0.82): Promise<string> {
  const original = typeof src === "string" ? src : await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(src);
  });
  if (/^data:image\/(svg|gif)/.test(original)) return original;
  const img = await loadImage(original);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  // Any transparent pixel (sampled) → keep the alpha channel.
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  let alpha = false;
  const step = Math.max(4, Math.floor(px.length / 4 / 40000) * 4);
  for (let i = 3; i < px.length; i += step) {
    if (px[i] < 250) {
      alpha = true;
      break;
    }
  }
  const webp = c.toDataURL("image/webp", quality);
  const candidates = [webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/png")];
  if (!alpha) {
    const flat = document.createElement("canvas");
    flat.width = c.width;
    flat.height = c.height;
    const f = flat.getContext("2d")!;
    f.fillStyle = "#fff";
    f.fillRect(0, 0, c.width, c.height);
    f.drawImage(c, 0, 0);
    candidates.push(flat.toDataURL("image/jpeg", quality));
  }
  const best = candidates.reduce((a, b) => (dataUrlBytes(b) < dataUrlBytes(a) ? b : a));
  return dataUrlBytes(best) < dataUrlBytes(original) * 0.95 ? best : original;
}

/** Square app icon (PNG, 512×512) from any image: centered, cover-cropped. */
export async function squareIcon(src: string, size = 512): Promise<string> {
  const img = await loadImage(src);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const s = Math.min(img.width, img.height);
  c.getContext("2d")!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL("image/png");
}
