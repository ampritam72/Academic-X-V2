import { describe, expect, it, vi } from 'vitest';
import { validateGoogle, checkBackend, web, appId, requireOrigin } from '../scripts/config.mjs';

const hash='1f'.repeat(20);
function config() {
  return {project_info:{project_id:web.projectId,project_number:web.messagingSenderId},client:[
    {client_info:{android_client_info:{package_name:appId},mobilesdk_app_id:'1:'+web.messagingSenderId+':android:sample'},
      api_key:[{current_key:'test-example-key'}],
      oauth_client:[{client_type:3,client_id:'web.apps.googleusercontent.com'},
        {client_type:1,client_id:'android.apps.googleusercontent.com',android_info:{package_name:appId,certificate_hash:hash}}]}]};
}
const base='https://api.example.org';
describe('Firebase configuration and signing',()=>{
  it('accepts the correct project, Android package, web client and test fingerprint',()=>{
    expect(validateGoogle(JSON.stringify(config()),'1F:'.repeat(19)+'1F')).toEqual(config());
  });
  it('rejects stale signing details',()=>expect(()=>validateGoogle(JSON.stringify(config()),'af'.repeat(20))).toThrow(/SHA-1/));
  it('rejects a different project',()=>{
    const c=config(); c.project_info.project_id='another-project'; expect(()=>validateGoogle(JSON.stringify(c))).toThrow(/project/);
  });
  it('rejects a web app instead of an Android config',()=>expect(()=>validateGoogle(JSON.stringify(web))).toThrow());
  it('rejects missing or encoded JSON',()=>{
    for(const input of ['',null,'invalid','YXg=']) expect(()=>validateGoogle(input)).toThrow();
  });
  it('rejects another Android application',()=>{
    const c=config(); c.client[0].client_info.android_client_info.package_name='com.wrong'; expect(()=>validateGoogle(JSON.stringify(c))).toThrow(/Android/);
  });
  it.each([1,3])('requires OAuth type %i',(type)=>{
    const c=config(); c.client[0].oauth_client=c.client[0].oauth_client.filter(r=>r.client_type!==type);
    expect(()=>validateGoogle(JSON.stringify(c))).toThrow(/OAuth/);
  });
});
describe('Xyra Android route checks',()=>{
  it.each(['','http://api.example.org','https://localhost','https://127.0.0.1','https://ais-pre-preview.asia-east1.run.app','https://ais-dev-app.run.app','https://a:b@domain.tld','https://host.tld/api',base+'?a=1'])('rejects %s', v=>expect(()=>requireOrigin(v)).toThrow());
  it('normalizes a trailing slash',()=>expect(requireOrigin(base+'/')).toBe(base));
  const health=()=>Response.json({status:'ok',services:{aiConfigured:true}});
  const ok=()=>new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':'https://localhost','Access-Control-Allow-Methods':'GET,POST','Access-Control-Allow-Headers':'content-type, Authorization'}});
  it('handles the old cookie redirect without following it',async()=>{
    const fake=vi.fn().mockResolvedValue(new Response(null,{status:302,headers:{Location:'/__cookie_check.html'}}));
    await expect(checkBackend(base,fake)).rejects.toThrow(/302/);
    expect(fake).toHaveBeenCalledOnce(); expect(fake.mock.calls[0][1].redirect).toBe('manual');
  });
  it('rejects a static page',async()=>{await expect(checkBackend(base,async()=>new Response('<html>'))).rejects.toThrow(/JSON/)});
  it('rejects missing AI credentials',async()=>{await expect(checkBackend(base,async()=>Response.json({status:'ok',services:{aiConfigured:false}}))).rejects.toThrow(/API_KEY/)});
  it('rejects an unrelated Firebase project',async()=>{await expect(checkBackend(base,async()=>Response.json({status:'ok',services:{aiConfigured:true},firebaseProjectId:'other'}))).rejects.toThrow(/different/)});
  it('requires a successful stream preflight',async()=>{
    const fake=vi.fn().mockResolvedValueOnce(health()).mockResolvedValueOnce(ok()).mockResolvedValueOnce(new Response(null,{status:204}));
    await expect(checkBackend(base,fake)).rejects.toThrow(/stream/);
  });
  it('requires both preflights',async()=>{
    const fake=vi.fn().mockResolvedValueOnce(health()).mockResolvedValueOnce(ok()).mockResolvedValueOnce(ok());
    await expect(checkBackend(base,fake)).resolves.toBe(base);
    expect(fake.mock.calls.map(c=>c[0])).toEqual(['/api/health','/api/ai','/api/ai/stream'].map(p=>base+p));
  });
});
