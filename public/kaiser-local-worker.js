// Local English assistant. The model runs inside this worker.
let engine;
self.onmessage=async({data})=>{
  try{
    if(!engine){
      const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js');
      env.allowLocalModels=false;
      env.backends.onnx.wasm.numThreads=1;
      engine=await pipeline('text-generation','HuggingFaceTB/SmolLM2-135M-Instruct',{device:'wasm',dtype:'q8',progress_callback:p=>{
        if(p.status==='progress'&&p.file?.endsWith('.onnx'))postMessage({progress:Math.round(p.progress||0)});
      }});
    }
    postMessage({running:true});
    const messages=[{role:'system',content:'You are an English study tutor. Use short clear English. Never claim to assign official scores. Give one example.'},{role:'user',content:data.prompt}];
    const out=await engine(messages,{max_new_tokens:144,do_sample:false,repetition_penalty:1.12});
    const value=out[0]?.generated_text;
    const answer=(Array.isArray(value)?value.at(-1)?.content:value)?.trim();
    if(!answer)throw Error();
    postMessage({answer});
  }catch{engine=null;postMessage({error:true});}
};