'use client';
/** Shrinks a picture on the phone before sending it, so uploads are quick on mobile data. */
async function shrink(file: File, max: number, type: 'image/jpeg' | 'image/png'): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d')!;
    if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
    x.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('type'))), type, 0.86));
  } finally { URL.revokeObjectURL(url); }
}
export async function uploadImage(file: File, kind: 'logo' | 'shot'): Promise<string> {
  let body: Blob;
  try { body = await shrink(file, kind === 'logo' ? 512 : 1800, kind === 'logo' ? 'image/png' : 'image/jpeg'); } catch { throw new Error('type'); }
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 45_000);
  try {
    const r = await fetch(`/api/upload?kind=${kind}`, { method: 'POST', body, headers: { 'Content-Type': body.type }, signal: stop.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error === 'type' ? 'type' : j.error === 'limit' ? 'limit' : j.error === 'login' ? 'login' : 'net');
    return j.path;
  } catch (e) { throw e instanceof Error && ['type', 'limit', 'login'].includes(e.message) ? e : new Error('net'); } finally { clearTimeout(timer); }
}
