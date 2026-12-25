import { createHmac } from 'node:crypto';
const maxBytes = 2_500_000;
const maxBody = 3_400_000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const mediaTypes = new Set(['video/webm','video/mp4','image/png','image/jpeg','image/webp']);
function text(value, max) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max; }
function matchesMedia(type, bytes) {
  if (type === 'video/webm') return bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  if (type === 'video/mp4') return bytes.subarray(4,8).toString('ascii') === 'ftyp';
  if (type === 'image/png') return bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return bytes.subarray(0,4).toString('ascii') === 'RIFF' && bytes.subarray(8,12).toString('ascii') === 'WEBP';
}
export function validateReport(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { id, version, build, screen, device, viewport, description, attachments } = raw;
  if (typeof id !== 'string' || !uuid.test(id) || !text(version,30) || !text(build,40) || !text(screen,80) ||
      !['Desktop','Browser'].includes(device) || typeof viewport !== 'string' || !/^\d{1,5}x\d{1,5}$/.test(viewport) ||
      !text(description,2000) || !Array.isArray(attachments) || attachments.length > 3) return null;
  let size = 0, duration = 0;
  const clean = [];
  for (const item of attachments) {
    if (!item || !mediaTypes.has(item.type) || typeof item.data !== 'string' || item.data.length > maxBody ||
      (item.data.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(item.data))) return null;
    const bytes = Buffer.from(item.data, 'base64');
    size += bytes.length;
    if (bytes.toString('base64') !== item.data || !bytes.length || size > maxBytes || !matchesMedia(item.type, bytes)) return null;
    if (item.durationMs !== undefined) {
      if (!item.type.startsWith('video/') || !Number.isFinite(item.durationMs) || item.durationMs < 1 || item.durationMs > 6000) return null;
      duration += item.durationMs; if (duration > 15000) return null;
    }
    clean.push({ type:item.type, data:bytes.toString('base64'), ...(item.durationMs === undefined ? {} : { durationMs:item.durationMs }) });
  }
  return {id, version, build, screen, device, viewport, description:description.trim(), attachments:clean};
}
export async function handleBugReport({ method, headers, body }, deps) {
  if (method === 'GET') return {status:200,body:{available:Boolean(deps.enabled)}};
  if (method !== 'POST') return {status:405, body:{error:'Method not allowed'}};
  if (!deps.enabled) return {status:503, body:{error:'Report inbox not enabled'}};
  const origin = headers.origin;
  if (!deps.origins.includes(origin)) return {status:403, body:{error:'Origin not allowed'}};
  if (typeof headers['content-type'] !== 'string' || !headers['content-type'].startsWith('application/json')) return {status:415,body:{error:'JSON required'}};
  const ip = headers['x-vercel-forwarded-for'];
  if (typeof ip !== 'string' || !ip || ip.length > 100 || !deps.hashKey) return {status:503, body:{error:'Report service unavailable'}};
  if (typeof body === 'string') { if (Buffer.byteLength(body) > maxBody) return {status:413,body:{error:'Report too large'}}; try { body = JSON.parse(body); } catch { return {status:400,body:{error:'Invalid JSON'}}; } }
  if (Buffer.byteLength(JSON.stringify(body ?? null)) > maxBody) return {status:413,body:{error:'Report too large'}};
  const report = validateReport(body);
  if (!report) return {status:400,body:{error:'Invalid report'}};
  // No raw IP is stored. Daily changing keyed hashes only limit identical sources.
  const day = new Date().toISOString().slice(0,10);
  const rateKey = createHmac('sha256',deps.hashKey).update(day + ':' + ip).digest('hex');
  try {
    const outcome = await deps.store(report,rateKey);
    if (outcome === 'accepted') return {status:201,body:{receipt:report.id}};
    if (outcome === 'limited') return {status:429,body:{error:'Report limit reached'}};
    if (outcome === 'duplicate') return {status:409,body:{error:'Report ID conflict'}};
  } catch { /* Never log user descriptions, media or database errors. */ }
  return {status:503,body:{error:'Report service unavailable'}};
}
