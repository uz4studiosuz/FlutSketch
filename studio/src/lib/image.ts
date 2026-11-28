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
