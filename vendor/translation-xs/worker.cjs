const {parentPort,workerData}=require('node:worker_threads');
const fs=require('node:fs'),path=require('node:path');
const ort=require(workerData.ort),{Tokenizer}=require(workerData.tokenizers);
ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=require('node:url').pathToFileURL(workerData.root+path.sep).href;
ort.env.wasm.wasmBinary=fs.readFileSync(path.join(workerData.root,'ort-wasm-simd-threaded.wasm'));
let session,tokenizer;
async function translate(text){
 if(!session){session=await ort.InferenceSession.create(fs.readFileSync(path.join(workerData.root,'model.onnx')),{executionProviders:['wasm']});tokenizer=new Tokenizer(JSON.parse(fs.readFileSync(path.join(workerData.root,'tokenizer.json'))),JSON.parse(fs.readFileSync(path.join(workerData.root,'tokenizer_config.json'))));}
 const ids=tokenizer.encode('<|im_start|>'+text+'<|endoftext|>',{add_special_tokens:false}).ids;
 if(ids.length>900)throw Error('段落过长，请分段翻译');
 let current=ids,past=0,generated=[],kv={};for(let i=0;i<12;i++)for(const kind of ['key','value'])kv[`past_key_values.${i}.${kind}`]=new ort.Tensor('float32',new Float32Array(0),[1,4,0,8]);
 for(let step=0;step<256;step++){
  const feeds={input_ids:new ort.Tensor('int64',BigInt64Array.from(current,BigInt),[1,current.length]),attention_mask:new ort.Tensor('int64',new BigInt64Array(past+current.length).fill(1n),[1,past+current.length]),position_ids:new ort.Tensor('int64',BigInt64Array.from(current,(_,i)=>BigInt(past+i)),[1,current.length]),...kv};
  const out=await session.run(feeds),data=out.logits.data;let next=0,offset=data.length-2000;for(let i=1;i<2000;i++)if(data[offset+i]>data[offset+next])next=i;
  for(const value of Object.values(feeds))value.dispose();out.logits.dispose();
  past+=current.length;kv={};for(let i=0;i<12;i++)for(const kind of ['key','value'])kv[`past_key_values.${i}.${kind}`]=out[`present.${i}.${kind}`];
  if(next===2){for(const v of Object.values(kv))v.dispose();return tokenizer.decode(generated,{skip_special_tokens:true});}
  generated.push(next);current=[next];
 }
 for(const v of Object.values(kv))v.dispose();throw Error('该段翻译过长，请分段后重试');
}
parentPort.on('message',async text=>{try{parentPort.postMessage({text:await translate(text)})}catch(error){parentPort.postMessage({error:error.message})}});
