/**
 * Downscales an image File so its longest edge is at most `maxEdgePx` (default 1600 px)
 * before uploading to `/api/extract-chart`. Returns the original file unchanged if
 * already within bounds or if decoding fails (so broken-file checks still run).
 */
export async function downscaleImageIfNeeded(
  file: File,
  maxEdgePx = 1600,
): Promise<File> {
  if (
    typeof createImageBitmap !== "function" ||
    typeof document === "undefined" ||
    file.size === 0
  ) {
    return file;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const maxDim = Math.max(bitmap.width, bitmap.height);
    if (maxDim <= maxEdgePx || maxDim === 0) {
      return file;
    }

    const scale = maxEdgePx / maxDim;
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    const outType =
      file.type === "image/jpeg" || file.type === "image/webp" ? file.type : "image/png";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outType, outType === "image/png" ? undefined : 0.9),
    );
    if (!blob) {
      return file;
    }
    return new File([blob], file.name, { type: outType });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}
