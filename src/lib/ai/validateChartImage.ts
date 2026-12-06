const imageSignatures = {
  "image/png": (header: string) => header.startsWith("\x89PNG\r\n\x1a\n"),
  "image/jpeg": (header: string) => header.startsWith("\xff\xd8\xff"),
  "image/webp": (header: string) => header.startsWith("RIFF") && header.slice(8, 12) === "WEBP",
};

export async function validateChartImage(image: File): Promise<{ status: 400 | 413; error: string } | null> {
  if (image.size > 4 * 1024 * 1024) {
    return { status: 413, error: "The image must be at most 4 MB (4,194,304 bytes)." };
  }

  if (image.size === 0) {
    return { status: 400, error: "The image must be non-empty." };
  }

  if (!Object.hasOwn(imageSignatures, image.type)) {
    return { status: 400, error: "Only PNG, JPEG, and WebP images are supported." };
  }

  const header = Buffer.from(await image.slice(0, 12).arrayBuffer()).toString("latin1");
  const matchesFormat = imageSignatures[image.type as keyof typeof imageSignatures];
  return matchesFormat(header) ? null : { status: 400, error: "The file does not match its declared image format." };
}
