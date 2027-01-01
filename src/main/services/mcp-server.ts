import {createServer,type Server,type IncomingMessage,type ServerResponse} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {pages,guide} from '../../shared/mcp';

const resource={uri:'zhumeng://guide/launcher',name:'筑梦启动器操作指南',mimeType:'text/plain'};
const versions=['2025-11-25','2025-06-18','2025-03-26'];
const tools=[
  ['launcher_guide','查看启动器操作说明和可访问的页面',''],
  ['list_instances','列出游戏实例、版本、加载器和可用状态',''],
  ['list_tasks','查询任务状态与下载进度',''],
  ['game_status','查看指定实例的游戏运行状态','instanceId'],
  ['diagnose','分析指定实例的错误，只返回原因与建议','instanceId'],
  ['open_page','请求在启动器打开一个页面，等待用户在本机确认','page']
].map(([name,description,key])=>({
  name,description,annotations:{readOnlyHint:name!=='open_page',destructiveHint:false,openWorldHint:false},
  inputSchema:{type:'object',additionalProperties:false,required:key?[key]:[],
    properties:key?{[key]:key==='page'?{type:'string',enum:Object.keys(pages)}:{type:'string',minLength:1,maxLength:200}}:{}}
}));

// Stateless Streamable HTTP. JSON responses only; no server-initiated SSE.
export class McpServer{
  private server?:Server;
  private running=0;
  constructor(private version:string,private call:(name:string,args:Record<string,string>)=>Promise<unknown>){}
  async start(token:string,port:number){
    if(this.server||token.length<32)throw Error('无效 MCP 配置');
    const auth=Buffer.from('Bearer '+token);
    let host='';
    const server=createServer({requestTimeout:10000,headersTimeout:5000},(req,res)=>{
      const provided=Buffer.from(req.headers.authorization||'');
      res.setHeader('Cache-Control','no-store');
      if(req.headers.host!==host||req.headers.origin!==undefined){res.writeHead(403).end();return;}
      if(req.url!=='/mcp'){res.writeHead(404).end();return;}
      if(provided.length!==auth.length||!timingSafeEqual(provided,auth)){res.writeHead(401,{'WWW-Authenticate':'Bearer'}).end();return;}
      if(req.method!=='POST'){res.writeHead(405,{Allow:'POST'}).end();return;}
      if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')){res.writeHead(415).end();return;}
      const protocol=req.headers['mcp-protocol-version'];
      if(protocol&&!versions.includes(String(protocol))){res.writeHead(400).end();return;}
      if(this.running>=6){res.writeHead(429).end();return;}
      this.running++;
      void this.handle(req,res).catch(()=>res.destroy()).finally(()=>this.running--);
    });
    server.maxConnections=16;
    this.server=server;
    await new Promise<void>((ok,fail)=>{
      server.once('error',fail);
      server.listen(port,'127.0.0.1',()=>{server.off('error',fail);ok();});
    }).catch(e=>{this.server=undefined;throw e;});
    const addr=server.address();
    if(!addr||typeof addr==='string')throw Error('无法启动 MCP');
    host='127.0.0.1:'+addr.port;
    return 'http://'+host+'/mcp';
  }
  async stop(){
    const server=this.server;
    this.server=undefined;
    if(server)await new Promise<void>(done=>{server.close(()=>done());server.closeAllConnections();});
  }
  private async handle(req:IncomingMessage,res:ServerResponse){
    let id:string|number|null=null;
    function send(body:object,status=200){
      res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id,...body}));
    }
    const fail=(code:number,message:string,status=200)=>send({error:{code,message}},status);
    const ok=(result:unknown)=>send({result});
    const parts:Buffer[]=[];let size=0;
    for await(const chunk of req){
      size+=chunk.length;if(size>65536){res.writeHead(413).end();return;}
      parts.push(chunk);
    }
    let message;
    try{message=JSON.parse(Buffer.concat(parts).toString());}catch{return fail(-32700,'Parse error',400);}
    if(message?.jsonrpc!=='2.0'||typeof message.method!=='string')return fail(-32600,'Invalid Request',400);
    if(message.id===undefined){res.writeHead(202).end();return;}
    if(!['string','number'].includes(typeof message.id))return fail(-32600,'Invalid ID',400);
    id=message.id;
    const p=message.params??{};
    switch(message.method){
      case 'initialize':return ok({protocolVersion:versions.includes(p.protocolVersion)?p.protocolVersion:versions[0],
        serverInfo:{name:'zhumeng-launcher',version:this.version},capabilities:{tools:{},resources:{}},instructions:guide});
      case 'ping':return ok({});
      case 'resources/list':return ok({resources:[resource]});
      case 'resources/templates/list':return ok({resourceTemplates:[]});
      case 'resources/read':return p.uri===resource.uri?ok({contents:[{...resource,text:guide}]}):fail(-32002,'Unknown resource');
      case 'tools/list':return ok({tools});
      case 'tools/call':{
        const tool=tools.find(x=>x.name===p.name);
        if(!tool)return fail(-32602,'Unknown tool');
        const args=p.arguments??{},key=tool.inputSchema.required[0];
        if(typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>k!==key)||
          key&&(typeof args[key]!=='string'||!args[key].trim()||args[key].length>200)||
          key==='page'&&!Object.hasOwn(pages,args.page))return fail(-32602,'Invalid arguments');
        try{
          const value=await this.call(tool.name,args);
          return ok({content:[{type:'text',text:JSON.stringify(value)}]});
        }catch{return ok({isError:true,content:[{type:'text',text:'操作未完成，请检查实例或在启动器内查看状态。'}]});}
      }
      default:return fail(-32601,'Method not found');
    }
  }
}
