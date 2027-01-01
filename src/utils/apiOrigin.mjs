/** Single source of truth for Android builds, runtime and cloud setup. */
export function isAiStudioProxyUrl(value) {
  try {
    const u = new URL(String(value).trim());
    return /^ais-(pre|dev)-.*\.run\.app\.?$/i.test(u.hostname);
  } catch {
    return false;
  }
}

export function productionOrigin(value) {
  const input = String(value ?? '').trim().replace(/\/+$/, '');
  let u;
  try { u = new URL(input); } catch { return ''; }
  if (u.protocol !== 'https:' || u.origin !== input || isAiStudioProxyUrl(input)) return '';
  if (!u.hostname.includes('.') || u.hostname.endsWith('.') || /(^|\.)(localhost|local|internal)$/.test(u.hostname)) return '';
  if (/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) return '';
  return u.origin;
}

/** Free Render instances sleep when idle. Warm only when someone initiates a request. */
export function isRenderUrl(value) {
  try { return new URL(String(value)).hostname.endsWith('.onrender.com'); }
  catch { return false; }
}

export async function waitForRenderHealth(base, request = fetch, signal, headers) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once:true });
  const timeout = setTimeout(abort, 120000);
  try {
    while (!controller.signal.aborted) {
      let r;
      try {
        r = await request(new URL('/api/health', base).href, {
          redirect: 'manual', signal: controller.signal, headers, cache: 'no-store'
        });
      } catch {
        // The edge can temporarily refuse a cross-origin request while the server wakes.
      }
      if (r?.ok && r.headers.get('content-type')?.includes('application/json')) return r;
      if (r && !r.ok && ![502,503,504].includes(r.status))
        throw new Error('Xyra health check returned HTTP ' + r.status + '.');
      if (r?.ok && !r.headers.get('content-type')?.includes('text/html'))
        throw new Error('Xyra health check did not return JSON.');
      if (!controller.signal.aborted) await new Promise(resolve => {
        const stop = () => {clearTimeout(timer);controller.signal.removeEventListener('abort',stop);resolve();};
        const timer=setTimeout(stop,3000);
        controller.signal.addEventListener('abort',stop,{once:true});
        if (controller.signal.aborted) stop();
      });
    }
    throw new Error('Xyra free server is still waking up. Please wait a moment and retry.');
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}
