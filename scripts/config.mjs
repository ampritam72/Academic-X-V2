import fs from 'node:fs';
import { productionOrigin, isRenderUrl, waitForRenderHealth } from '../src/utils/apiOrigin.mjs';

export const appId = 'com.academicx.vucse';
export const web = JSON.parse(fs.readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'));
export const sha = value => String(value ?? '').replaceAll(':', '').trim().toLowerCase();
export function validateGoogle(json, fingerprint) {
  if (!json) throw new Error('Provide the Android google-services.json file or the raw GOOGLE_SERVICES_JSON secret.');
  let config;
  try { config = JSON.parse(json.replace(/^\uFEFF/, '')); }
  catch { throw new Error('Expected raw google-services.json contents. Check the file type and JSON syntax.'); }
  const info = config?.project_info;
  if (!info || info.project_id !== web.projectId || String(info.project_number) !== web.messagingSenderId)
    throw new Error('Android and web must use Firebase project ' + web.projectId + '.');
  const entry = config.client?.find(c => c?.client_info?.android_client_info?.package_name === appId);
  if (!entry?.client_info?.mobilesdk_app_id?.startsWith('1:' + web.messagingSenderId + ':android:') ||
      !entry.api_key?.some(k => k.current_key?.length > 10))
    throw new Error('Missing Firebase Android client or API key for ' + appId + '.');
  const oauth = entry.oauth_client || [];
  const webOAuth = oauth.find(o => o.client_type === 3 && o.client_id?.endsWith('.apps.googleusercontent.com'));
  if (!webOAuth) throw new Error('Enable Google sign-in in Firebase Authentication and download the updated Android JSON with its Web OAuth client.');
  const certs = oauth.filter(o => o.client_type === 1 && o.android_info?.package_name === appId && o.client_id)
    .map(o => sha(o.android_info.certificate_hash)).filter(x => /^[0-9a-f]{40}$/.test(x));
  if (!certs.length) throw new Error('Add the Android signing SHA-1 in Firebase and refresh google-services.json. No Android OAuth client is present.');
  if (fingerprint !== undefined && !certs.includes(sha(fingerprint)))
    throw new Error('The APK signer SHA-1 is missing from the Android OAuth clients. Add this SHA-1 in Firebase, then refresh the JSON: ' + fingerprint);
  return config;
}

export function requireOrigin(value) {
  const base = productionOrigin(value);
  if (!base) throw new Error('Set VITE_API_BASE_URL to the deployed HTTPS origin. Exclude /api, credentials, local addresses and AI Studio preview links.');
  return base;
}

export async function checkBackend(value, request = fetch) {
  const base = requireOrigin(value);
  const origin = 'https://localhost';
  const get = async (path, init = {}) => {
    let result;
    try {
      result = await request(base + path, {redirect:'manual',signal:AbortSignal.timeout(45000), ...init});
    } catch { throw new Error('Cannot connect to the deployed HTTPS service at ' + path); }
    if (!result.ok) throw new Error(path + ' returned HTTP ' + result.status + '. The APK needs the direct API with no preview or login redirect.');
    return result;
  };
  const health = isRenderUrl(base)
    ? await waitForRenderHealth(base, request, undefined, {Origin:origin})
    : await get('/api/health',{headers: {Origin:origin}});
  if (!health.headers.get('content-type')?.includes('application/json'))
    throw new Error('Expected JSON from /api/health. Check that Express is deployed, not just static files.');
  const data = await health.json();
  if (data.status !== 'ok' || data.services?.aiConfigured !== true)
    throw new Error('Set GEMINI_API_KEY or GROQ_API_KEY on the backend. AI credentials are missing.');
  if (data.firebaseProjectId && data.firebaseProjectId !== web.projectId)
    throw new Error('The deployed service belongs to a different Firebase project.');
  for (const path of ['/api/ai','/api/ai/stream']) {
    const r = await get(path,{method:'OPTIONS',headers:{
      Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type'
    }});
    const permits = (h,v) => (r.headers.get('access-control-allow-'+h)||'').toLowerCase().split(',').map(s=>s.trim()).includes(v);
    if (r.headers.get('access-control-allow-origin') !== origin || !permits('methods','post') ||
        !permits('headers','authorization') || !permits('headers','content-type'))
      throw new Error('Android CORS check failed for ' + path + '. Allow https://localhost and the POST request headers.');
  }
  return base;
}
