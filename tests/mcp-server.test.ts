import {expect,it,vi} from 'vitest';
import {McpServer} from '../src/main/services/mcp-server';
import {request} from 'node:http';

it('requires local authorized MCP requests and exposes only scoped tools',async()=>{
  const token='a'.repeat(64);
  const call=vi.fn(async()=>({ok:true}));
  const server=new McpServer('test',call);
  const url=await server.start(token,0);
  const post=(body:unknown,headers:Record<string,string>={})=>fetch(url,{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},
    body:typeof body==='string'?body:JSON.stringify(body)
  });
  const rpc=async(method:string,params={})=>await (await post({jsonrpc:'2.0',id:5,method,params})).json();
  try{
    expect((await post({}, {Authorization:''})).status).toBe(401);
    expect((await post({}, {Origin:'https://example.com'})).status).toBe(403);
    expect(await new Promise(resolve=>{
      request(url,{method:'POST',headers:{Host:'example.com',Authorization:'Bearer '+token}},res=>{
        res.resume();resolve(res.statusCode);
      }).end();
    })).toBe(403);
    expect((await post('{')).status).toBe(400);
    expect((await rpc('initialize',{protocolVersion:'2025-06-18'})).result.protocolVersion).toBe('2025-06-18');
    expect((await post({jsonrpc:'2.0',method:'notifications/initialized'})).status).toBe(202);
    expect((await rpc('ping')).result).toEqual({});
    expect((await rpc('tools/list')).result.tools).toHaveLength(6);
    const [guide]=(await rpc('resources/list')).result.resources;
    expect((await rpc('resources/read',{uri:guide.uri})).result.contents[0].text).toContain('list_instances');
    expect((await rpc('launch.start')).error.code).toBe(-32601);
    for(const arg of [{name:'accounts.list'},{name:'open_page',arguments:{page:'constructor'}},{name:'diagnose',arguments:{path:'secret'}}]){
      expect((await rpc('tools/call',arg)).error.code).toBe(-32602);
    }
    expect(call).not.toHaveBeenCalled();
    await rpc('tools/call',{name:'list_instances'});
    expect(call).toHaveBeenCalledWith('list_instances',{});
  }finally{await server.stop();}
  await expect(post({})).rejects.toThrow();
});
