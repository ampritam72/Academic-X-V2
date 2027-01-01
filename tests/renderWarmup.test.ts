import { afterEach, describe, expect, it, vi } from 'vitest';
import { isRenderUrl, waitForRenderHealth } from '../src/utils/apiOrigin.mjs';

afterEach(()=>vi.useRealTimers());
describe('Render free hosting',()=>{
  it('matches actual Render HTTPS hostname only',()=>{
    expect(isRenderUrl('https://example.onrender.com/api/ai')).toBe(true);
    expect(isRenderUrl('https://onrender.com.attacker.example')).toBe(false);
  });
  it('waits out the cold start with a safe health request',async()=>{
    vi.useFakeTimers();
    const request=vi.fn().mockResolvedValueOnce(new Response('<html>starting</html>',{headers:{'Content-Type':'text/html'}}))
      .mockRejectedValueOnce(new TypeError('Network'))
      .mockResolvedValueOnce(Response.json({status:'ok'}));
    const task=waitForRenderHealth('https://example.onrender.com/api/ai',request);
    await vi.advanceTimersByTimeAsync(6001);
    expect(await (await task).json()).toEqual({status:'ok'});
    expect(request.mock.calls.map(r=>r[0])).toEqual(Array(3).fill('https://example.onrender.com/api/health'));
    expect(request.mock.calls.every(r=>r[1].redirect==='manual' && !r[1].body)).toBe(true);
  });
  it('does not follow a redirect or retry an authorization failure',async()=>{
    const request=vi.fn().mockResolvedValue(new Response(null,{status:403}));
    await expect(waitForRenderHealth('https://example.onrender.com',request)).rejects.toThrow(/403/);
    expect(request).toHaveBeenCalledOnce();
  });
  it('stops promptly when the user cancels',async()=>{
    const request=vi.fn().mockResolvedValue(new Response(null,{status:503}));
    const ctl=new AbortController();
    const task=waitForRenderHealth('https://example.onrender.com',request,ctl.signal);
    ctl.abort();
    await expect(task).rejects.toThrow(/waking up/);
    expect(request).toHaveBeenCalledOnce();
  });
});
