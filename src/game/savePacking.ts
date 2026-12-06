import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
const prefix = 'hardwood-gzip-v1:';
const threshold = 384 * 1024;
const maxBytes = 32 * 1024 * 1024;

export function packBrowserSave(json: string) {
  if (json.length < threshold || json.startsWith(prefix)) return json;
  try {
    const bytes = strToU8(json);
    if (bytes.length > maxBytes) return json;
    // A long league needs room for both the current save and its previous browser backup.
    const zipped = gzipSync(bytes, { level: bytes.length > 4 * 1024 * 1024 ? 6 : 3, mtime: 0 });
    let binary = '';
    for (let i = 0; i < zipped.length; i += 16384) {
      binary += String.fromCharCode(...zipped.subarray(i, i + 16384));
    }
    const packed = prefix + btoa(binary);
    return packed.length < json.length ? packed : json;
  } catch {
    return json;
  }
}

export function unpackBrowserSave(raw: string) {
  if (!raw.startsWith(prefix)) return raw;
  if (raw.length > maxBytes * 2) throw new Error('Packed save too large');
  const input = Uint8Array.from(atob(raw.slice(prefix.length)), (char) => char.charCodeAt(0));
  if (input.length < 18) throw new Error('Invalid packed save');
  const size = new DataView(input.buffer).getUint32(input.length - 4, true);
  if (!size || size > maxBytes) throw new Error('Packed save exceeds the maximum size');
  return strFromU8(gunzipSync(input, { out: new Uint8Array(size) }));
}
