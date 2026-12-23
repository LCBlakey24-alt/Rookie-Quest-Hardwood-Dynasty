// Models are one block of numbers and a small list of what is where in it. scripts/build_athlete.py writes both.

export type Arrays = Record<string, { at: number; count: number; type: 'int16' | 'int8' | 'uint16' | 'uint8'; scale?: number }>;
export const modelFolder = `${import.meta.env.BASE_URL}models/`;
const types = { int16: Int16Array, int8: Int8Array, uint16: Uint16Array, uint8: Uint8Array };

async function fetched(name: string) {
  const response = await fetch(modelFolder + name);
  if (!response.ok) throw Error(`${name}: ${response.status}`);
  return response;
}

export async function modelFile<Header extends { arrays: Arrays }>(name: string) {
  const [header, data] = await Promise.all([fetched(name + '.json').then(file => file.json() as Promise<Header>), fetched(name + '.bin').then(file => file.arrayBuffer())]);
  const raw = (part: string) => { const { at, count, type } = header.arrays[part]; return new types[type](data, at, count); };
  return { header, raw, scaled: (part: string) => { const { scale = 1 } = header.arrays[part]; return Float32Array.from(raw(part), n => n * scale); } };
}

/** Fetch once and share, but let a failed fetch be tried again. */
export function once<T>(load: () => Promise<T>) {
  let ready: Promise<T> | undefined;
  return () => ready ??= load().catch(error => { ready = undefined; throw error; });
}
