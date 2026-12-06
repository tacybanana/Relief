const imageSignatures = {
  "image/png": (header: string) => header.startsWith("\x89PNG\r\n\x1a\n"),
  "image/jpeg": (header: string) => header.startsWith("\xff\xd8\xff"),
  "image/webp": (header: string) => header.startsWith("RIFF") && header.slice(8, 12) === "WEBP",
};

export async function validateChartImage(image: File): Promise<string | null> {
  if (image.size === 0 || image.size > 5 * 1024 * 1024) {
    return "The image must be non-empty and at most 5 MB.";
  }

  if (!Object.hasOwn(imageSignatures, image.type)) {
    return "Only PNG, JPEG, and WebP images are supported.";
  }

  const header = Buffer.from(await image.slice(0, 12).arrayBuffer()).toString("latin1");
  const matchesFormat = imageSignatures[image.type as keyof typeof imageSignatures];
  return matchesFormat(header) ? null : "The file does not match its declared image format.";
}
