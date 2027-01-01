import assert from 'node:assert/strict';
import test, {after, before} from 'node:test';
import {spawn} from 'node:child_process';
import net from 'node:net';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import {checkBackend} from './config.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';

let child, url, runDir;
const provider = process.env.AX_TEST_PROVIDER === 'gemini' ? 'gemini' : 'groq';
const origin='https://localhost';
const request = (path,init={}) => fetch(url+path,{...init,signal:AbortSignal.timeout(5000)});
before(async()=>{
  const sock=net.createServer().listen(0,'127.0.0.1');
  await once(sock,'listening');
  const port=sock.address().port;
  sock.close();await once(sock,'close');
  url='http://127.0.0.1:'+port;
  const env={PATH:process.env.PATH,PORT:String(port),NODE_ENV:'production',AX_API_ONLY:'true',
    GROQ_API_KEY:provider==='groq'?'fake-local-groq':' ',GEMINI_API_KEY:provider==='gemini'?'fake-local-gemini':' ',GEMINI_API_KEY_2:' ',GEMINI_API_KEY_X:' '};
  // Only in this child process, replace outbound providers. No switches to disable authentication in the app.
  const mock = `
  globalThis.fetch=async(url,init)=>{
    const u=new URL(url);
    if (u.hostname==='identitytoolkit.googleapis.com' && JSON.parse(init.body).idToken==='fake.test.user')
      return Response.json({users:[{localId:'test-user',emailVerified:true}]});
    if (u.hostname==='generativelanguage.googleapis.com' && u.pathname.endsWith('/interactions')) {
      if(JSON.parse(init.body).stream) return new Response('data: '+JSON.stringify({event_type:'step.delta',delta:{type:'text',text:'Hello from the stream'}})+'\\n\\n',{headers:{'Content-Type':'text/event-stream'}});
      return Response.json({steps:[{type:'model_output',content:[{type:'text',text:'Hello from JSON'}]}]});
    }
    if (u.hostname==='api.groq.com' && init.headers.Authorization==='Bearer fake-local-groq') {
      const payload=JSON.parse(init.body);
      if (!['openai/gpt-oss-20b','openai/gpt-oss-120b','qwen/qwen3.8-27b'].includes(payload.model) || !Number.isInteger(payload.max_tokens ?? payload.max_completion_tokens)) throw new Error('Unexpected Groq model or token limit');
      if(JSON.parse(init.body).stream) return new Response('data: '+JSON.stringify({choices:[{delta:{content:'Hello from the stream'}}]})+'\\n\\ndata: [DONE]\\n\\n',{headers:{'Content-Type':'text/event-stream'}});
      return Response.json({choices:[{message:{content:'Hello from JSON'}}]});
    }
    throw new Error('Unexpected provider request');
  };
  require(${JSON.stringify(resolve('server-build/server.cjs'))});`;
  runDir=mkdtempSync(join(tmpdir(),'academic-x-api-'));
  child=spawn(process.execPath,['-e',mock],{cwd:runDir,env,stdio:['ignore','ignore','inherit']});
  for (let n=0;n<120;n++) {
    if (child.exitCode!==null) throw new Error('Backend exited unexpectedly');
    try{ if ((await request('/api/health')).ok) return; }catch{}
    await wait(60);
  }
  throw new Error('Server did not start');
});
after(()=>{ if(child?.exitCode===null) child.kill(); if(runDir) rmSync(runDir,{recursive:true,force:true}); });

test('health and both real preflights pass Android build checks', async()=>{
  await checkBackend('https://api.example.org',(u,i)=>request(new URL(u).pathname,i));
});
test('no CORS grant for an unrelated site',async()=>{
  const r=await request('/api/ai/stream',{method:'OPTIONS',headers:{Origin:'https://another.example'}});
  assert.equal(r.headers.get('access-control-allow-origin'),null);
});
for (const path of ['/api/ai','/api/ai/stream']) {
  test(path+' rejects a request without a Firebase token',async()=>{
    const r=await request(path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    assert.equal(r.status,401);assert.equal((await r.json()).code,'UNAUTHORIZED');
  });
  test(path+' serves a signed-in client with mocked upstreams',async()=>{
    const r=await request(path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer fake.test.user'},
      body:JSON.stringify({prompt:'Check this test '+path,mode:'general'})});
    assert.equal(r.status,200);
    assert.equal(r.headers.get('access-control-allow-origin'),origin);
    if (path.endsWith('/stream')) {
      assert.match(r.headers.get('content-type'),/text\/event-stream/);
      const events=(await r.text()).split('\n').filter(s=>s.startsWith('data: ')).map(s=>JSON.parse(s.slice(6)));
      assert.equal(events.map(i=>i.delta || '').join(''),'Hello from the stream');
      assert.equal(events.at(-1).done,true);
    } else assert.equal((await r.json()).text,'Hello from JSON');
  });
}
test('API-only deployment never serves the server bundle or frontend', async()=>{
  // The existing Express catch-all may return 500 for a missing dist/index.html.
  // Reject any successful response and ensure no source code is returned.
  for (const path of ['/server.cjs','/server.cjs.map','/server-build/server.cjs','/','/api/missing']) {
    const r=await request(path);
    assert.ok(r.status>=400,'Unexpected success: '+path);
    assert.doesNotMatch(await r.text(), /require\(['"]express['"]\)|<div id="root"|sourceMappingURL/);
  }
});
