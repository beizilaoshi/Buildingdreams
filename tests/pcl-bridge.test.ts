import { test, expect } from "vitest";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { PclBridge, type PclRuntime } from "../src/main/services/pcl-bridge";
import { parsePclEvent } from "../src/main/services/pcl-protocol";
function fixture() {
  let now=0, session="", cleanup=0, closed=false, cleanedOwned=false;
  const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough(),kill:()=>{close(1);return true;}});
  const close=(code=0)=>{closed=true; child.emit("close",code);};
  const runtime: PclRuntime={prepare:async id=>{session=id;return {directory:"private",executable:"worker"};},spawn:()=>child as any,cleanup:async(_s,_d,owned)=>{expect(closed).toBe(true);cleanup++;cleanedOwned=owned;}};
  const bridge=new PclBridge(runtime,()=>now), attempt=bridge.begin();
  const emit=(kind:string, extra:object={})=>child.stdout.write(JSON.stringify({version:2,sessionId:session,kind,stage:"initializing",time:"2026-11-12T00:00:00Z",...extra})+"\n");
  const ready=()=>new Promise(resolve=>setImmediate(resolve));
  return {attempt,emit,close,ready,child,bridge,clock:(v:number)=>{now=v;},stats:()=>({cleanup,cleanedOwned}),owned:()=>emit("progress",{registryOwned:true,registryOwner:"zhumeng.pcl.auth.v2"})};
}
const credential={uuid:"a".repeat(32),name:"Steve",accessToken:"fixture-access",refreshToken:"fixture-refresh",expiresAt:"2026-11-13T00:00:00Z",profile:{id:"a".repeat(32),name:"Steve"}};
test("completion stays private until child exit and mandatory cleanup",async()=>{
  const f=fixture(); await f.ready(); f.owned(); f.emit("completed",credential); f.emit("cleanup",{code:"parent_required"});
  let settled=false; void f.attempt.result.then(()=>{settled=true;}); await f.ready(); expect(settled).toBe(false); expect(f.stats().cleanup).toBe(0);
  f.close(); expect((await f.attempt.result).name).toBe("Steve"); expect(f.stats()).toEqual({cleanup:1,cleanedOwned:true});
});
test("heartbeat uses receive time, stale remains pending and patient wait never succeeds",async()=>{
  const f=fixture();await f.ready();f.owned();f.clock(120001);f.emit("heartbeat");expect(f.attempt.poll()).toMatchObject({status:"pending",stage:"waiting"});f.clock(140001);expect(f.attempt.poll()).toMatchObject({status:"pending",stage:"reconnecting"});f.close(1);await expect(f.attempt.result).rejects.toThrow();
});
test.each(["wrong-session","unknown","oversize","missing-final","nonzero","no-ownership","post-final","stderr"])("fails closed: %s",async mode=>{
  const f=fixture();await f.ready(); if(mode!=="no-ownership")f.owned();
  if(mode==="wrong-session")f.emit("heartbeat",{sessionId:"different"});
  else if(mode==="unknown")f.emit("surprise");
  else if(mode==="oversize")f.child.stdout.write("x".repeat(65537));
  else if(mode==="stderr")f.child.stderr.write("x".repeat(65537));
  else if(mode!=="missing-final") {f.emit("completed",credential);if(mode==="post-final")f.emit("heartbeat");f.emit("cleanup",{code:"parent_required"});}
  f.close(mode==="nonzero"?32:0);await expect(f.attempt.result).rejects.toThrow();expect(f.stats().cleanedOwned).toBe(mode!=="no-ownership");
});
test("cancel invalidates a late completion and cleanup occurs after exit",async()=>{
  const f=fixture();await f.ready();f.owned();const cancelled=f.attempt.cancel();f.emit("completed",credential);f.emit("cleanup",{code:"parent_required"});expect(f.stats().cleanup).toBe(0);f.close();await cancelled;await expect(f.attempt.result).rejects.toThrow();expect(f.attempt.poll()).toEqual({status:"cancelled"});
});
test("protocol rejects duplicate top-level fields, nesting and arbitrary URLs",()=>{
  const base={version:2,sessionId:"session",kind:"heartbeat",stage:"initializing",time:"2026-11-12T00:00:00Z"};
  expect(()=>parsePclEvent(JSON.stringify(base).replace('{','{"version":2,'),"session")).toThrow();
  expect(()=>parsePclEvent(JSON.stringify({...base,kind:"device",userCode:"ABCD",verificationUri:"https://evil.invalid",expiresAt:base.time,interval:5}),"session")).toThrow();
  expect(()=>parsePclEvent(JSON.stringify({...base,kind:"completed",...credential}),"session")).not.toThrow();
});
