export const MAX_REVIEW_PHOTOS = 4;
export const MAX_REVIEW_PHOTO_DATA_URL_LENGTH = 180000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_INPUT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB pre-compression safety cap

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Selected file is not a valid image.'));
    img.src = src;
  });
}

/**
 * Compresses a user-selected image file in the browser into a compact JPEG/WebP
 * base64 data URL strictly bounded under MAX_REVIEW_PHOTO_DATA_URL_LENGTH so it
 * can be stored safely in the /reviews/{reviewId}/photos subcollection.
 */
export async function compressReviewPhoto(file: File): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Only JPG, PNG, or WebP photos are supported.');
  }
  if (file.size > MAX_INPUT_FILE_BYTES) {
    throw new Error('Please choose a photo smaller than 15 MB.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not supported in this browser.');
  }

  // Try progressively smaller dimensions & qualities until comfortably under limit
  const maxDimensions = [900, 720, 560, 420];
  const qualities = [0.76, 0.64, 0.52, 0.42];

  for (const maxDim of maxDimensions) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    canvas.width = width;
    canvas.height = height;

    // White background so transparent PNGs convert cleanly to JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of qualities) {
      const candidate = canvas.toDataURL('image/jpeg', quality);
      if (candidate.length <= MAX_REVIEW_PHOTO_DATA_URL_LENGTH) {
        return candidate;
      }
    }
  }

  throw new Error('Photo could not be compressed enough to upload. Try a smaller image.');
}

export function isValidReviewPhotoUrl(url: string): boolean {
  if (typeof url !== 'string') return false;
  if (url.length < 10 || url.length > MAX_REVIEW_PHOTO_DATA_URL_LENGTH) return false;
  return (
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url) ||
    /^https:\/\/.+$/.test(url)
  );
}
