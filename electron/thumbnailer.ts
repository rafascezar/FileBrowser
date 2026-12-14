import fs from 'node:fs';
import path from 'node:path';
import { clipboard, nativeImage } from 'electron';

const MAX_THUMB_DIM = 900;

function normalizeAndSavePng(img: Electron.NativeImage, destPath: string): boolean {
  if (img.isEmpty()) return false;
  const { width, height } = img.getSize();
  if (width <= 0 || height <= 0) return false;

  let out = img;
  if (width > MAX_THUMB_DIM || height > MAX_THUMB_DIM) {
    if (width >= height) {
      out = img.resize({ width: MAX_THUMB_DIM, quality: 'good' });
    } else {
      out = img.resize({ height: MAX_THUMB_DIM, quality: 'good' });
    }
  }

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const tmp = `${destPath}.tmp`;
  fs.writeFileSync(tmp, out.toPNG());
  fs.renameSync(tmp, destPath);
  return true;
}

/**
 * Extracts Windows shell thumbnail for a .c4d file via IShellItemImageFactory.
 * Cinema 4D registers a shell handler that reads the embedded document preview bitmap
 * even when Cinema 4D itself is closed.
 */
export async function extractC4dShellThumbnail(
  c4dFilePath: string,
  destPngPath: string,
): Promise<boolean> {
  try {
    const thumb = await nativeImage.createThumbnailFromPath(c4dFilePath, {
      width: 512,
      height: 512,
    });
    return normalizeAndSavePng(thumb, destPngPath);
  } catch {
    return false;
  }
}

export function saveCustomThumbnailFromFile(sourceImagePath: string, destPngPath: string): boolean {
  if (!fs.existsSync(sourceImagePath)) return false;
  const img = nativeImage.createFromPath(sourceImagePath);
  return normalizeAndSavePng(img, destPngPath);
}

export function saveCustomThumbnailFromBuffer(buffer: Buffer, destPngPath: string): boolean {
  const img = nativeImage.createFromBuffer(buffer);
  return normalizeAndSavePng(img, destPngPath);
}

export function saveCustomThumbnailFromClipboard(destPngPath: string): boolean {
  const img = clipboard.readImage();
  if (!img || img.isEmpty()) return false;
  return normalizeAndSavePng(img, destPngPath);
}

export function createDragIcon(thumbPath: string | null): Electron.NativeImage {
  if (thumbPath && fs.existsSync(thumbPath)) {
    const img = nativeImage.createFromPath(thumbPath);
    if (!img.isEmpty()) {
      return img.resize({ width: 96, height: 96, quality: 'good' });
    }
  }
  // Minimal 1x1 fallback transparent PNG if no thumbnail exists
  return nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAACXBIWXMAAAsTAAALEwEAmpwYAAAAI0lEQVRYw+3BMQEAAADCoPVPbQ0PoAAAAAAAAAAAAAAAAPgNMkAAARw9qBAAAAAASUVORK5CYII=',
  );
}
