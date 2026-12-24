import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
const prefix = 'hardwood-gzip-v1:';
const threshold = 384 * 1024;
const maxBytes = 32 * 1024 * 1024;

export function compressText(json: string, limit: number, level?: 3 | 6) {
  const bytes = strToU8(json);
  if (bytes.length > limit) throw new Error('Payload exceeds the maximum size');
  const zipped = gzipSync(bytes, { level: level ?? (bytes.length > 4 * 1024 * 1024 ? 6 : 3), mtime: 0 });
  let binary = '';
  for (let i = 0; i < zipped.length; i += 16384) {
    binary += String.fromCharCode(...zipped.subarray(i, i + 16384));
  }
  return btoa(binary);
}

export function decompressText(encoded: string, limit: number) {
  if (encoded.length > limit * 2) throw new Error('Packed save too large');
  const input = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  if (input.length < 18) throw new Error('Invalid packed save');
  const size = new DataView(input.buffer).getUint32(input.length - 4, true);
  if (!size || size > limit) throw new Error('Packed save exceeds the maximum size');
  const bytes = gunzipSync(input, { out: new Uint8Array(size) });
  if (bytes.length !== size) throw new Error('Incomplete packed save');
  return strFromU8(bytes);
}

export function packBrowserSave(json: string) {
  if (json.length < threshold || json.startsWith(prefix)) return json;
  try {
    // A long league needs room for both the current save and its previous browser backup.
    const packed = prefix + compressText(json, maxBytes);
    return packed.length < json.length ? packed : json;
  } catch {
    return json;
  }
}

export function unpackBrowserSave(raw: string) {
  if (!raw.startsWith(prefix)) return raw;
  return decompressText(raw.slice(prefix.length), maxBytes);
}
