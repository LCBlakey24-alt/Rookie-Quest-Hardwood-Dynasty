// Small SVG/bitmap crests stay in their original format. Oversized originals
// are resized for the game before they ever enter the career save.
const MAX_STORED_CHARACTERS = 160_000;
export const MAX_LOGO_UPLOAD_BYTES = 2 * 1024 * 1024;

export async function prepareClubCrest(file: File): Promise<string> {
  if (file.size > MAX_LOGO_UPLOAD_BYTES) throw new Error('Logo upload must be 2 MB or smaller.');
  if (!file.type.startsWith('image/')) throw new Error('Please upload an image file.');
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Invalid image dimensions.');
    if (file.size * 4 / 3 + 100 <= MAX_STORED_CHARACTERS) {
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Unreadable image.'));
        reader.onerror = () => reject(new Error('Unreadable image.'));
        reader.readAsDataURL(file);
      });
    }

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image resizing is unavailable.');
    for (const maxSide of [512, 384, 256, 192, 128, 96]) {
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const crest = canvas.toDataURL('image/webp', 0.86);
      if (crest.startsWith('data:image/') && crest.length <= MAX_STORED_CHARACTERS) return crest;
    }
    throw new Error('Could not resize this image.');
  } catch {
    throw new Error('Could not prepare this logo. Try a different PNG, JPEG, WebP or SVG.');
  } finally {
    URL.revokeObjectURL(source);
  }
}
