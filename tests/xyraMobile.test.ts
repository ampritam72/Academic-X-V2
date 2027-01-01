import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatAuthErrorMessage } from '../src/utils/authErrors';

const ctx=vi.hoisted(()=>({native:true, token:vi.fn(), signedIn:true}));
vi.mock('@capacitor/core',()=>({Capacitor:{isNativePlatform:()=>ctx.native}}));
vi.mock('../src/lib/firebase',()=>({auth:{get currentUser(){return ctx.signedIn?{getIdToken:ctx.token}:null;}}}));
const base='https://api.example.org';
async function load(origin=base){
  vi.resetModules();vi.stubEnv('VITE_API_BASE_URL',origin);
  ctx.token.mockResolvedValue('sample-token');
  const http=vi.fn();vi.stubGlobal('fetch',http);
  const ai=await import('../src/services/geminiService');
  return {http,chat:()=>ai.streamAiContent({prompt:'Hi',onDelta:()=>{}}),json:()=>ai.generateContent('Hi')};
}
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();ctx.native=true;ctx.signedIn=true;ctx.token.mockReset();});
describe('Capacitor Google and Xyra',()=>{
  it('shows a helpful message when the native bridge cannot initialize',()=>{
    expect(formatAuthErrorMessage({code:'UNIMPLEMENTED'},'google')).toMatch(/email/);
  });
  it('does not send anything to a preview domain',async()=>{
    const client=await load('https://ais-pre-invalid.us-central1.run.app');
    await expect(client.chat()).rejects.toThrow(/valid Xyra/);
    await expect(client.json()).rejects.toThrow(/valid Xyra/);
    expect(ctx.token).not.toHaveBeenCalled();expect(client.http).not.toHaveBeenCalled();
  });
  it('blocks anonymous users',async()=>{
    ctx.signedIn=false;const client=await load();
    await expect(client.chat()).rejects.toThrow(/sign in/);expect(client.http).not.toHaveBeenCalled();
  });
  it('distinguishes a Firebase refresh failure from a connection failure',async()=>{
    const client=await load();ctx.token.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(client.chat()).rejects.toThrow(/Firebase/);expect(client.http).not.toHaveBeenCalled();
    client.http.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(client.chat()).rejects.toThrow(/Xyra API/);
  });
  it('sends the ID token to the configured JSON API and refuses redirects',async()=>{
    const client=await load();client.http.mockResolvedValueOnce(Response.json({text:'Ready'}));
    await expect(client.json()).resolves.toBe('Ready');
    const [url,init]=client.http.mock.calls[0];expect(url).toBe(base+'/api/ai');
    expect(init.headers.Authorization).toBe('Bearer sample-token');expect(init.redirect).toBe('manual');
    client.http.mockResolvedValueOnce(new Response(null,{status:302}));
    await expect(client.chat()).rejects.toThrow(/sign-in page/);
  });
  it('retains same origin on web with a streamed Bengali response',async()=>{
    ctx.native=false;const client=await load('');
    const parts=new TextEncoder().encode('data: {"delta":"হ্যালো"}\n\ndata: {"delta":" বন্ধু"}');
    const body=new ReadableStream({start(c){c.enqueue(parts.slice(0,18));c.enqueue(parts.slice(18));c.close()}});
    client.http.mockResolvedValueOnce(new Response(body,{headers:{'Content-Type':'text/event-stream'}}));
    await expect(client.chat()).resolves.toEqual({text:'হ্যালো বন্ধু',aborted:false});
    expect(client.http.mock.calls[0][0]).toBe('/api/ai/stream');
  });
  it('shows a backend authentication error',async()=>{
    const client=await load();client.http.mockResolvedValueOnce(Response.json({error:'Sign in again'},{status:401}));
    await expect(client.chat()).rejects.toThrow(/Sign in again/);
  });
});
