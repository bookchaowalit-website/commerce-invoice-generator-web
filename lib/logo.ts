/** The logo is shrunk to fit this box (2x its size on the invoice), so it fits in localStorage beside the draft. */
const MAX_WIDTH = 480;
const MAX_HEIGHT = 240;
/** Raster only: an SVG can carry scripts and links. */
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** Reads the stored logo: a base64 PNG made by `readLogo`, or null for anything else. */
export function parseLogo(raw: string | null): string | null {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    return typeof value === "string" && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

/** Turns a picked file into a small PNG data URL inside the browser (no upload); null when it is not a readable image. */
export async function readLogo(file: File): Promise<string | null> {
  if (!LOGO_TYPES.includes(file.type)) return null;
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, MAX_WIDTH / image.width, MAX_HEIGHT / image.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    return parseLogo(JSON.stringify(canvas.toDataURL("image/png")));
  } catch {
    return null;
  }
}
