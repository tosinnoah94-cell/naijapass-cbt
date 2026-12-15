export const MAX_STUDY_IMAGES = 3;

export interface CompressedStudyImage {
  id: string;
  fileName: string;
  mimeType: 'image/jpeg';
  base64Data: string;
  previewDataUrl: string;
  sizeBytes: number;
  originalSizeBytes: number;
  width: number;
  height: number;
}

const IMAGE_EXTENSION_RE = /\.(jpe?g|png|webp)$/i;
const DOC_EXTENSION_RE = /\.(pdf|txt|md)$/i;

export function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/png' ||
    mime === 'image/webp'
  ) {
    return true;
  }
  if (mime.startsWith('image/') && mime !== 'image/svg+xml' && mime !== 'image/gif') {
    return true;
  }
  return IMAGE_EXTENSION_RE.test(file.name || '');
}

export function isSupportedDocumentFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (
    mime === 'application/pdf' ||
    mime === 'text/plain' ||
    mime === 'text/markdown'
  ) {
    return true;
  }
  return DOC_EXTENSION_RE.test(file.name || '');
}

export function formatImageSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          'Could not read this image file. Please try a JPG, PNG, or WEBP photo.'
        )
      );
    img.src = objectUrl;
  });
}

export async function compressStudyImageFile(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<CompressedStudyImage> {
  if (!isSupportedImageFile(file)) {
    throw new Error(
      `"${file.name}" is not a supported image format. Use JPG, PNG, or WEBP.`
    );
  }

  const maxDimension = options?.maxDimension ?? 1600;
  const quality = options?.quality ?? 0.82;
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(objectUrl);
    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;

    if (!naturalWidth || !naturalHeight) {
      throw new Error(`Could not determine dimensions for "${file.name}".`);
    }

    const largestSide = Math.max(naturalWidth, naturalHeight);
    const scale = largestSide > maxDimension ? maxDimension / largestSide : 1;
    const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
    const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Your browser could not initialize image compression.');
    }

    // Fill white background so transparent PNG screenshots render crisply as JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    let base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
    let sizeBytes = Math.round((base64Data.length * 3) / 4);

    // If an ultra-dense screenshot is still > 950 KB, re-encode once at 0.72 quality
    if (sizeBytes > 950 * 1024 && quality > 0.72) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
      sizeBytes = Math.round((base64Data.length * 3) / 4);
    }

    return {
      id: `study-img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fileName: file.name || 'notebook-photo.jpg',
      mimeType: 'image/jpeg',
      base64Data,
      previewDataUrl: dataUrl,
      sizeBytes,
      originalSizeBytes: file.size || sizeBytes,
      width: targetWidth,
      height: targetHeight,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
