import * as disk from 'node:fs/promises';
import express from 'express';
import { createHash } from 'node:crypto';
import { gunzipSync, brotliDecompressSync } from 'node:zlib';
import { InputFile, InlineKeyboard } from 'grammy';

const digest = '3cb02a54e9d30c7e3f4c147249a848134636b86394b0ca84c6dc094298e5fef2';
const target = '@ReadingCD';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const group = ['Passage 1', 'Passage 2', 'Passage 3', 'Full Reading','Listening','IELTS Mock'];
export function decodePack(bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw Error('wrong package');
  let pos = 4 + bytes.readUInt32BE(0);
  const [rows, sizes] = JSON.parse(bytes.subarray(4,pos).toString());
  const parts = sizes.map(size => { const data=bytes.subarray(pos,pos+size); pos+=size; return data; });
  if(pos!==bytes.length || rows.length!==266)throw Error('Invalid pack');
  let last=-1, docs;
  function file(row,raw=false) {
    if(last!==row.g) {
      docs=JSON.parse(brotliDecompressSync(parts[row.g],{maxOutputLength:64000000}).toString());
      last=row.g;
    }
    const page=clean(docs[row.idx]);return raw?page:new InputFile(Buffer.from(page),row.name);
  }
  return {rows:rows.map(brand),file};
}
export function installReadingZone(bot,pool,admin,token,app,requireUser) {
  let cache, busy=false, lastError='';
  const ready=pool.query('CREATE TABLE IF NOT EXISTS rz_library (batch text PRIMARY KEY, payload bytea NOT NULL, running boolean DEFAULT false, next_at timestamptz DEFAULT now())')
    .then(()=>pool.query('CREATE TABLE IF NOT EXISTS rz_deliveries (batch text, item int, message_id bigint, file_id text, PRIMARY KEY(batch,item))')).then(()=>true).catch(()=>{console.error('RZ schema unavailable');return false});
  async function pack(){
    if(cache)return cache;
    if(!await ready)return;
    const {rows:[row]}=await pool.query('SELECT payload FROM rz_library WHERE batch=$1',[digest]);
    if(row)cache=decodePack(row.payload);
    return cache;
  }
  const hashes={"155": "7d63a05c10ffd02d050fcd8bda1aed52116aa471dd0221a0df2b5b8ea5edb47f", "25": "426b4c9a8ed2fb2f017bbce3b255ed74bba0d9b798515f34932c30ef943205f3", "164": "725e506c464d648f6c5196d7e4749154ab35dd8194b20576ffaab1d806f55bc2", "169": "47b79a1bc6c52cef3e311a55ff104e19ea6e5e2b3f82fbbf7863c019da4176b4", "180": "7c9e9e36cadecb1377774cb06c955485582531c7153c8fcee71685f4a558de79", "193": "0587792e62e500759776f1be9f5214c647966b0d51f2d2d987106816b23fc831", "165": "0dec3b22690fe869b5258c6d80fab0851fb3f063991444c2dc4be545f2adf487", "182": "1af208a86bc7f28a87f34954c47e6b8acfb7f6f2bb023f999059f60f6056fd1e", "200": "aa14497c73db0b658cc578193a88a9dbf0927e430890c02dfed21d65d652cb00", "239": "0a3f3cc53086b5cc867b65217a1a9313661828890547e81455307938faa26846", "240": "e169655f08152172b94c806661424274ad2187ca477b3b2845e398449c1e4638", "174": "5db27acb81fa9a96a8fa6c932000af33f3f36e41e217bb8afdbdbeabc795edd4", "241": "3e22dda2ffdf9c2ed352219f10d32b0f60548d91529dcdcc106c73b3fd3ff5a8", "222": "a6c9eb4ab1768e7984e9d0659bdf8120612ee235456954ef7fc269c1a810a36f", "189": "a2422fabc7fd132034ae39373d34bbbd712fec2b32f1ae29fed02b9df04ffb30", "176": "fabd6ba7c520ab80abd8eb3203d252ef51531c6a5ce070325e3c76af21eaf536", "208": "9512346dad3f2e45d4dcf4f24868c420adb02d9d63a839cc6177c654bdce179f", "178": "16c6f0bc342ca54c6d9a6deafe002c8a835e2d8fb9b3512d844bcf17125afe50", "202": "08ea1316dd08791dfd29478fdb68d639b9f65f6aebf864558bd057fd9a176287", "175": "5798897ae675aec055904c3b5f883619d98deda8670b0b1d8ac44f8d42ae6083", "212": "9b850e2c29f6202e273b8ae3e3f511e1d8ce42624fe1988af229e4f4c8389f39", "231": "407973cd71bac394f81ea853c5d6748c12ff8f51b43952cd4cfa44d1b7662e8a", "230": "8b52b2b9d4be101dc256525b4fd66b071e23e6f4887b5d5e2a4b1078ab3235b0", "226": "9fc8a5520a4037fb51282d4ca2c6a9b174bb4cd381ee30eb92098cf01e31ad89", "24": "2de1cd925fb507f42572f438f91ca5cdec7bc1f6013b689139729714ec6b5715", "233": "8b451d59aab661b764bc409255dd2fac8b9df4bf62562687f63bed32eeba0b6d", "227": "3c2deb85ebf76a03d5c3a836afbaeb869b76d9ac6e4402aa29b457878d2c2de0", "224": "971c7dce772ef359bb9d36e6e3efb5160579c2e061984a4aec2c34e92341977f", "33": "804efa6502c1ac8c127acb76410cf9bf0fe921cedb61a8a840625297e2b5bf03", "217": "914db6103962e15e4c95459de7eb6a83ec90845f403a1ad61c22c5e1fc5054b1", "228": "c8eb583a48a907d725818ffe761aa300cace876f67b34bf6f0e59d3af2872552", "232": "73fb588023634e50f89ced88e3a83825147147ead0b3c41f7d6fa6b38bf060f6", "220": "2f447e305727ceb85595f958ed9b68adcef673c047af478b2d0c73c9c4b2325d", "30": "fc77941450be736dc955acdc10b5aaeab6add2a22e03b9bcd50d1ad8d121a0d8", "143": "5dcc29e777abed78b41026663310338ac683bfb9ac1312526030478c0309c6d3", "77": "e3ef5f5b212e75eb376f679d83c1818a6b2ad35a98a1f446a6bf00ed3f46c5a2", "56": "a4fe270dc8daaba858909b7dbb700e29bba609bbaf5e0a04d3dd44a3795f42e3", "54": "fd3fa6a949da0bb6df6b57fe33ed14cecc582fbbba9da7178a5bd39437dfa824", "51": "37fbdea13fd2ad7a20a9494b564f0176e2a6505152fcc64248b6c1ab13369c6f", "38": "2ae3135c91c86f9c20a747632166e43f8e87cc4f5fa74b64c40bf24bb0b031b3", "47": "ae690e5000e679b9e3942c3027dd06a6904909b78fcc1145991b179951865669", "67": "04abfb104583245b1587760fe620c6990b27c06baae1531f3ee0ac5089784e15", "243": "818d00a2b9bc8d800ff34fa48e4810cccf23e54d47da9a0a4862d113d73553e4", "91": "459e383f890c0399fe46737623ecbd011dd4d711186c1f482dabb511349c94ad", "103": "9370152aa6a95131940ce9e9fdf97da759f8e107d146958eb286a3f050b79081", "97": "c760afb45977eda1ce727c4d044f9fe7f808e27ae6b8602cfb80bfe7901b2bf8", "110": "5d101ebb507a6dcee3ba3027c6a444dca9f945ce01a1a594985232f71efa2459", "92": "f437249f566a2b3c15a32e17beb3901dca1e304a9961d1e64841ec37b430b014", "124": "ff56e5ddd5319a9fd4c08ce2a12f1dfa8d123662e048987ad2a4de46c5c8f24d", "95": "9f4a91319fdcd480c964333f6af0a18c5fc3621e45b7724c05cc8d8708de974c", "125": "fe8b63c1e98183b7cf47a228ff286cefdc9424e1c71d861ec2e0a0082cca10df", "60": "9275b2d3392951bd1902aef728c069d9af7a58579eba9a683a9ca45a0eacfa31", "171": "525545b7b2572249e0b52a3d0ff4c2140881f3d2dfbd607b7228d618d4d8f691", "177": "52422d62fb03680d0851160bb062cf92f584b4f9bcd9c73e2891c5b98cf16c4f", "172": "00db14ade60e09c009ef2ddd99f3ddab9ae7fd287e88170e6d0b8557f243cfeb", "41": "03d97de894e22e0f2e3d686bac9a0bc8288682220a06b264f401e6f38ea9428d", "55": "5466c0f531143e812f9eda5a9a88360e919ea94d4bd57038daa0a951134bbfdc", "229": "0e3aa5bd7f80492aa0ccb0024a1eb3a70e7f018e078b92cd2219820eeb96f02c", "45": "003b7711b7c0c470628d00bf84c5777fa452af277b1314bd7351c224a76c900f", "39": "83fa9b24e8e9b4e49b732e6320507c7e69cc51fc2f7478803a5b229fa04fce50", "173": "bf9f542a4673cb867cbfecd7d9465662bd5075739de076796940081f9b877704", "249": "f89551cbe9423c8b5b52e90a9786d45b55854f4f15d872fe45de0d6154502a31", "272": "880d9bbda7ad249e2dc7d17d223b005978861b427df9618242de6cffab4c3113", "254": "3158ee2072e345b345f5d72a4e981e671851afb7ef169e0bbb55d89092d08e78", "267": "9696dc8f55f62cb6d11c75dde1a272cb334cbebb2133d4b11769a8e834f44dda", "256": "27d8c8e5a3f6646248e28e4739c601f4b8cee55070e767fe69e22f217bdfbab1", "295": "4530ede6c62feb7fe5ac3e24a257fc73b19f74e21bc9e5b20d3c9349d902e09a", "315": "18a9f030315e143414b7d1cdabd85b659174cb24a56d0660c9eb44ffbd77070d", "327": "92ba7a4c56773674f3b590c1d1292fcfd9c719bbc0d1d8fde97c8bcdc2e8e76f", "344": "68fb4f8cd327311f2d60de97b58aed16ecb3e9088afcbcc62acdf19f8a9bd507", "314": "456fc4f087145f75de6211b00e202f9252d28b919679c002fb2ef701fb9af6bc", "325": "fe08451dfaa7e5742b82eae8b547a42c131bb1c88255e0da2ad4d9340af6be33", "306": "e431d7b5488964dcf572d435f652805ae2d3e8a6041f51de0da8c76fb2bd4846", "266": "c81a0fca2a590a092aa963171d7d9e7db8b7ddebd40dca11d6356437169fa661", "247": "add977d01899e5a6a227fbfe96490091434ace5c6a5fc91af5283ae06637573f", "261": "fc489ebb041043e421a29a392080535b3d896ee9ae401e6b5b36ef899c9445c1", "300": "4525f3bf841f514a7fdacab524721da365b4ee552f90426ebaacbfed3f4733e2", "282": "f4a855a9ebb0277121d8441adae14edee6e6b273ef3c3321b9a37f00f14ee335", "286": "a0dbb100bf49efb54ba078b3a91b118a03a23365054cc58942ce03a4f0f975d1", "246": "a9bfbc9fa2d0b921f65a2663b1b938086b3e7ddac25e486767313edc6b9efef8", "278": "ccebf4eeb74197a437413d6a8409a7b79c09c548b399aefb23b1381f797ff02d", "405": "6b1f5f643f5e6e4399e73984e5a1e367b68464ce3b3ce001ca5f566a92c0a68e", "265": "e0d47103217fbbec61e1c26888927e87751ed8009f12faf1adaf2aa08ccb2ab9", "298": "1730e983158221262d05e3a41af906feb1c6833aa90b276d836140e877205bfc", "366": "112aa7ec08321bbb4acc083d260f022c7e122a58a122b95faf124a115466ecba", "287": "0a61bbe8b7c7a05a2a912a0522a1f364b0b5f547ad9729bb83de3e423d659749", "333": "3dc5e5beb7b8c0af59be7d0b8053032da083ab133b8121c775455abd15b04aab", "352": "f1035cbba43f8d0ed0acb093dd249fc28662ce39c00916d63a4d1180c85bc812", "403": "17df6e52aef85198afd487eccfd3d5c4990ed89b6ccee4c9b5b2dcd6c59e41eb", "413": "2f9fd3a36dcb3b90c99b661b9f79946a1b24130af0d014267222fb246a966150", "375": "19e4bd12de501e32ba9fa2b1abde956a5d496ba23e2f94a9edb46e3a42ce545d", "391": "d79674b01212c3f46ff6cd25a53bb01fdd4de54bcda84533e6c465a85520fcf5", "58": "decbe91744c66af3c21e4b27e0cea915dfb81802acd1d8b5d496f3cd8cebb38d", "264": "fd7959631dbfb60891c23dfefbee93a7425e7dd1e99f70e2c108897a135e9640", "280": "f6385a618cad750df524bd6df2af81af91a5f3d613e46a08e80b73a962b0cd03", "205": "a2719c506c586ed481f405b77809c41269efdb688d3dc2494903886883412231", "197": "90aa06d385184af106f14f4a4d83dbf162603274b756408deb0eb86a0120262b", "235": "c6149936adee733526982ab7dd475782e51fdd01926deb4cab4b64e161d29de3", "258": "bfa328c0ae6fb49941380e9e6daf6af02b90bf4cb75b268787374e4237a53930", "225": "a479108e7142a2202a2452dcf3786886e482df0d2dbdeaba2196d44081cb6ce4", "186": "18903f643bd7f84bb53eb7b4fa67fe810c7140c89bfa036d5258874901b1368c", "59": "0347d06411acd3ecbdf9c4967a8cbb915d86bc4e6bf0e48dcb76a34d128be5e8", "373": "34f0986f1f9eaad15f539d971b674d6cb82fef0d83bf5d6ef1d6a95a91246760", "262": "fa3c1db05a65e3c4d6a47e732c696d153b2cd34ecd5cb60fd039e687c04cf089", "131": "2d354c010fd7b5d0bfab9e289e1b32a7cd460b12c0e937748e7ff7d130b06b45", "88": "8132aebf3b19612a65947f2318a299ca73ddadadab215e7a2a5e9fe81ab77e9e", "135": "48a35a70c083a1fa9d37167d006497c28da043eecfb40574bcb80d10b9fdd0a3", "76": "ff962c588995178fd8ea4f8be9998db6647af778c1df60356f0c905e16fe2d2c", "62": "c7dfe89c2bab06a774903418649525dd91580d68e7b3f8fe5efc013e7c23ec0e", "81": "240310b30c7d1deb10d0fd88b3a5757bd30f646a286dd2f91efe1bfc1a29e355", "86": "717ecc38fe03d9a4f641ed6d9a489e086f1ba1d87c8b7070949283d98379ad18", "83": "671eac901dd5c97deb6ed97172103aac6477f511108e607c31c36e9502d83745", "85": "43ac47487f5fec2fb671e51c2139828bda03232cfd84999dbb395742751e2f1d", "84": "184bef1001700b9fdd84d6ca578302657d1b8abdb5ddf671c4eba22fe1f44441", "145": "34d72142b01bfdcf7b4054a091b38695be0011fd9aacd43abbaa2e8f58a5e7f6", "71": "d914bb85fce020cc35d7296671c4078505a45287239c0799827cc3685101d501", "386": "793c17d46b2a990d60c78601648a732eec2d0df247656688797b39b3adfcb30f", "154": "cf18dd97534bf1527c1168db2a91fac49cd1c3b1ec36d1cb5667bd03a6c946fb", "22": "1f45d5cf368fa729da8097a1b4798924a2c4b7d208839f5dcee1f888bd1c2dfa", "87": "6ab0938a89fb359cc5935287041d25b1b83d3a92488b95b5836d4e31fcfa0595", "20": "b2af2d7a81fe6c2c64604634e05d6abbf7463a7ef495323c8aa22b38490fda4e", "153": "2ffba0cc820a908ab4695ee332429e6a787548e0383d1eba1cc644455121b468", "351": "925a5db3a5613bb112da0f8e6563d809e0d8af0d324417310674151f74d405c2", "150": "e5fbcd7d3557aeea2debb14081212006590f2f5c9efdcedf9db3b320bcb13c40", "342": "df743c97687682776c0bec8714f159505ca6fea7afb42ff5d13c925ef5f31d66", "285": "41dbdb5010b001229ee975d365fca0cb819fec9e8db77cc283e4767062e69f88", "152": "409cf0772e84ca73b122d5f2a195d81b1ee278e36bb2033e2dd807639f207dbf", "19": "7cf256e3ffb1da1ee5691b2d3d09c78475051985901eb20cbc7c699b6d8f9c10", "304": "4a30d5e2a9588cff8ca5416117749a833029a81262b391d70851eac4515bdd4f", "80": "42730d67a11f914a22674d6b0e1d8578aab68e1f95eaee9c2fb5424215cb6f46", "331": "8828ebbd4ab2e115e13a889d1139aa86a829957b1e81e0971a0430665cda6f3a", "64": "e5f5a35b3fca9b0c0014c87ee50baf77eb22f7f306ec033ecdad0c7cc08d7c0c", "29": "9b4a130b1ab1fb4c6a9ae9c892eb11a44ff8549ef1e48d0d1a3a47492a51398d", "72": "dceaaefab308aa5f5f99921e608dbb65a13bd160fe04d5849d944756e6decd47", "301": "57ad79a82c0baa1540d64279be4eca7b65345fadb0e6402706cddb6dd2a02cc2", "82": "6557ce34d5a527f2f253536b0d737b13271ce9af201c78c5884b0c7ba7adef10", "79": "462903c72bc949732e61182cda82f59a5dd5669ca868423bf6eaae43ab12ff84", "151": "a0197ea0c5e6367a640b522cf864d8b98b9bde9e82c7b58411de6510a1f905d7", "78": "23b3af09c88a3ae6f4dde1afaa056e36f9eae240d4597bb3b8836c5c31dbcc6d", "322": "aef3addfa22c542f4e4ffea3c24a8c154b1303ed07ad1642ff264618f617d7e3", "170": "18599152f4387895f54d4dd166945bec61fb32efccd6f5cfa8e61dbb2b359cd8", "26": "d91e849aa21d3f8241256a82dfa4dd92476e88f6cbb3e80609bf219c1b957517"};
  const pin='62d9a978291db6d607bbe801020244f2b45254599461568082606d6c4af63f27';
  const dbReady=ready.then(async ok=>{
    if(!ok)return false;
    await pool.query('CREATE TABLE IF NOT EXISTS rz_extras(item integer PRIMARY KEY, meta jsonb NOT NULL, body bytea)');
    return true;
  }).catch(()=>false);
  const staged=new Map(), pathFor=id=>'/tmp/rz-'+hashes[id];
  const extraRows=async()=>[...(await pool.query('SELECT meta FROM rz_extras ORDER BY item')).rows.map(r=>brand(r.meta))];
  async function catalog(){
    const base=await pack();
    if(!base||!await dbReady)return null;
    const extras=await extraRows();
    return {rows:[...base.rows,...extras],file:async (r,raw=false)=>{
      if(r.g!==undefined)return base.file(r,raw);
      let bytes;
      if(staged.has(r.id))bytes=await disk.readFile(pathFor(r.id));
      else {
        const chunks=[];
        for(let start=1;start<45000000;start+=524288){
          const b=(await pool.query('SELECT substring(body from $2::int for 524288) AS b FROM rz_extras WHERE item=$1',[r.id,start])).rows[0]?.b;
          if(!b)throw Error('No file');
          chunks.push(b);if(b.length<524288)break;
        }
        bytes=Buffer.concat(chunks);
      }
      const result={rows:[{body:bytes}]};
      if(!result.rows[0]?.body)throw Error('Missing attachment');
      const buf=gunzipSync(result.rows[0].body,{maxOutputLength:56000000});const page=cleanBytes(buf);return raw?page.toString():new InputFile(page,r.name);
    }};
  }
  const section={'Passage 1':'p1','Passage 2':'p2','Passage 3':'p3','Full Reading':'mock','Listening':'listening','IELTS Mock':'mock'};
  async function list(){
    const data=await catalog();if(!data)return [];
    return data.rows.map(r=>({id:'rz-'+r.id,rz:r.id,title:r.title,subject:'IELTS',coin_price:0,unlocked:true,ielts_section:section[r.part],ielts_kind:r.part==='Listening'?'listening':r.part==='IELTS Mock'?'mixed':'reading',duration_seconds:r.part.startsWith('Passage')?1200:r.part==='Full Reading'?3600:0}));
  }
  app.get('/api/rz/test/:item',requireUser,async(req,res)=>{
    const data=await catalog(),r=data?.rows.find(r=>r.id===Number(req.params.item));
    if(!r)return res.sendStatus(404);
    const found=await pool.query('SELECT message_id FROM rz_deliveries WHERE batch=$1 AND item=$2',[digest,r.id]);
    const mid=found.rows[0]?.message_id;
    if(r.g===undefined&&mid){
      const small=await pool.query('SELECT body IS NOT NULL AS available FROM rz_extras WHERE item=$1',[r.id]);
      if(!small.rows[0]?.available)return res.json({url:'https://t.me/ReadingCD/'+mid});
    }
    res.json({html:await data.file(r,true)});
  });
  app.get('/rz-batch',(_,res)=>res.type('html').send("<!doctype html><meta charset=utf-8><meta name=viewport content=\"width=device-width, initial-scale=1\"><title>KAISER · IELTS import</title>\n<style>body{font:17px/1.6 system-ui;background:#eef3fb;color:#112649;max-width:750px;margin:7vh auto;padding:20px}section{background:white;padding:25px;border-radius:20px}input,button{display:block;margin:18px 0;max-width:100%}button{padding:12px;border:0;background:#122954;color:white;border-radius:10px}pre{white-space:pre-wrap}</style>\n<section><b>KAISER / READING ZONE</b><h1>IELTS testlari</h1>@ReadingCD · Mavjud postlar va HTML fayllarini yangilash.\n<input type=file multiple id=files><button id=check>Holatni tekshirish</button><button id=send>Postlarni yangilash</button><pre id=progress></pre><pre id=state></pre></section>\n<script>\nlet key;\nasync function post(path,data){\n const res=await fetch('/rz-batch/'+path,{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Import':key},body:data});\n if(!res.ok)throw Error(path+' HTTP '+res.status+' '+(await res.text()).slice(0,100));\n return res.json()\n}\nasync function status(){let r=await post('status');state.textContent=r.updated+' / 408 · navbatda '+r.waiting;return r}\nasync function auth(){\n const f=[...files.files].find(f=>f.name.endsWith('.auth'));\n if(!f)throw Error('Import kalitini tanlang');\n key=Array.from(new Uint8Array(await f.arrayBuffer()),n=>n.toString(16).padStart(2,'0')).join('');\n return status()\n}\ncheck.onclick=()=>auth().catch(e=>state.textContent=e.message);\nsend.onclick=async()=>{\n send.disabled=true;\n try{\n const st=await auth();let loaded=new Set(st.loaded);\n for(const f of [...files.files].sort((a,b)=>a.name.localeCompare(b.name))){\n if(f.name.endsWith('.rz')&&!st.reading){progress.textContent='Reading yuklanmoqda';await post('reading',f);await status()}\n if(!f.name.endsWith('.pack'))continue;\n let p=0;\n while(p<f.size){\n let size=new DataView(await f.slice(p,p+4).arrayBuffer()).getUint32(0);p+=4;\n const data=f.slice(p,p+size);p+=size;\n const len=new DataView(await data.slice(0,4).arrayBuffer()).getUint32(0);\n let meta=JSON.parse(await data.slice(4,len+4).text());\n if(loaded.has(meta.id))continue;\n let r;do{\n progress.textContent=f.name+' · '+meta.title;\n while((await status()).waiting>=4)await new Promise(done=>setTimeout(done,4000));\n r=await post('extra/'+meta.id,data);\n if(r.wait){await new Promise(done=>setTimeout(done,7000));await status()}\n }while(r.wait)\n loaded.add(meta.id);if(loaded.size%8===0)await status()\n }\n }\n progress.textContent='Fayllar qabul qilindi';await status()\n }catch(e){progress.textContent=e.message}finally{send.disabled=false}\n};\nsetInterval(()=>{if(key)status().catch(()=>{})},15000)\n</script>\n"));
  app.use('/rz-batch/',async(req,res,next)=>{
    if(createHash('sha256').update(Buffer.from((req.get('X-Import')||'').slice(0,64),'hex')).digest('hex')!==pin)return res.sendStatus(403);
    if(!await dbReady)return res.sendStatus(503);
    next();
  });
  let editing=false;
  const edits= dbReady.then(async ok=>{
    if(!ok) return false;
    await pool.query('ALTER TABLE rz_deliveries ADD COLUMN IF NOT EXISTS branded boolean DEFAULT false');
    return true;
  });
  async function revise(){
    if(editing||!await edits)return;
    editing=true;
    try{
      const data=await catalog();if(!data)return;
      const chat=await bot.api.getChat(target);
      if(chat.username?.toLowerCase()!=='readingcd'||(await bot.api.getMe()).username.toLowerCase()!=='kaiserr_app')return;
      while(true){
        const todo=(await pool.query('SELECT d.item,d.message_id, e.item IS NOT NULL AND e.body IS NULL AS need FROM rz_deliveries d LEFT JOIN rz_extras e ON d.item=e.item WHERE d.batch=$1 AND NOT branded AND message_id IS NOT NULL ORDER BY d.message_id',[digest])).rows;
        const rec=todo.find(x=>staged.has(x.item))||todo.find(x=>!x.need);
        if(!rec){console.log('RZ remaining',todo.length);return}
        const row=data.rows.find(x=>x.id===rec.item);
        const doc=await data.file(row);
        try{
          const msg=await bot.api.editMessageMedia(chat.id,Number(rec.message_id),{type:'document',media:doc,caption:row.caption});
          if(!msg.document||String(msg.message_id)!==rec.message_id.toString())throw Error('unexpected');
          await pool.query('UPDATE rz_deliveries SET file_id=$3,branded=true WHERE batch=$1 AND item=$2',[digest,row.id,msg.document.file_id]);
          if(staged.delete(row.id))await disk.unlink(pathFor(row.id)).catch(()=>{});
          console.log('RZ updated',rec.message_id,todo.length-1);
        }catch(err){
          console.log('RZ edit issue',row.id,err.error_code,err.description?.slice(0,90)||err.name);
          if(err.error_code===429){await delay(1000*(3+Number(err.parameters?.retry_after||45)));continue}
          return
        }
        await delay(3150);
      }
    }catch(e){console.error('RZ revise error',e.name,e.code)}finally{editing=false}
  }
  edits.then(()=>revise());setInterval(()=>{if(cache)void revise()},60000).unref();
  app.post('/rz-batch/status',async(req,res)=>{
    await edits;
    const rows=(await pool.query('SELECT item,branded FROM rz_deliveries WHERE batch=$1',[digest])).rows;
    res.json({updated:rows.filter(r=>r.branded).length,waiting:staged.size,loaded:rows.filter(r=>r.branded||staged.has(r.item)).map(r=>r.item)});
  });
  app.post('/rz-batch/extra/:id',express.raw({limit:'42mb'}),async(req,res)=>{
    const id=Number(req.params.id);
    if(!Buffer.isBuffer(req.body)||createHash('sha256').update(req.body).digest('hex')!==hashes[id])return res.sendStatus(400);
    if(staged.has(id)||(await pool.query('SELECT branded FROM rz_deliveries WHERE batch=$1 AND item=$2',[digest,id])).rows[0]?.branded)return res.json({ok:true});
    if(staged.size>=4)return res.json({wait:true});
    await disk.writeFile(pathFor(id),req.body.subarray(4+req.body.readUInt32BE(0)),{mode:0o600});
    staged.set(id,true);void revise();res.json({ok:true});
  });
  async function menu(ctx,g=-1,page=0) {
    const data=await catalog();
    if(!data)return ctx.reply('Reading Zone • Testlar hali yuklanmagan.');
    const kb=new InlineKeyboard();
    let caption='📖 READING ZONE · Reading mashqlari';
    if(g<0){
      group.forEach((name,i)=>kb.text(name+' · '+data.rows.filter(r=>r.part===name).length,'rz:g:'+i+':0').row());
    }else{
      const list=data.rows.filter(r=>r.part===group[g]);
      const pages=Math.ceil(list.length/8);
      caption+='\n'+group[g]+' · '+(page+1)+'/'+pages;
      list.slice(page*8,page*8+8).forEach(r=>kb.text(r.title.replace(r.part+': ','').slice(0,59),'rz:t:'+r.id).row());
      if(page)kb.text('←','rz:g:'+g+':'+(page-1));
      kb.text('Bo‘limlar','rz:home');
      if(page+1<pages)kb.text('→','rz:g:'+g+':'+(page+1));
    }
    const opts={reply_markup:kb};
    if(ctx.callbackQuery)return ctx.editMessageText(caption,opts).catch(()=>ctx.reply(caption,opts));
    return ctx.reply(caption,opts);
  }
  bot.command('reading',ctx=>ctx.chat.type==='private'?menu(ctx):undefined);
  bot.callbackQuery(/^rz:(home|g:[0-5]:\d{1,2}|t:\d{1,4})$/,async ctx=>{
    await ctx.answerCallbackQuery();
    if(ctx.chat?.type!=='private')return;
    const [,kind,a,b]=ctx.callbackQuery.data.split(':');
    if(kind==='home')return menu(ctx);
    if(kind==='g')return menu(ctx,+a,+b);
    const data=await catalog(), row=data?.rows.find(t=>t.id===+a);
    if(!row)return;
    const {rows:[sent]}=await pool.query('SELECT file_id FROM rz_deliveries WHERE batch=$1 AND item=$2',[digest,row.id]);
    return ctx.replyWithDocument(sent?.file_id||await data.file(row),{caption:row.caption});
  });
  async function pause(why){
    lastError=why;
    await pool.query('UPDATE rz_library SET running=false WHERE batch=$1',[digest]);
    console.log('Reading Zone paused',why);
  }
  async function run(){
    if(busy||!await ready)return;
    busy=true;
    try{
      const data=await catalog();
      if(!data)return;
      let chat;
      for(;;){
        const turn=await pool.query("UPDATE rz_library SET next_at=now()+interval '4 seconds' WHERE batch=$1 AND running AND next_at<=now() RETURNING batch",[digest]);
        if(!turn.rowCount)return;
        if(!chat){
          chat=await bot.api.getChat(target);
          if(chat.type!=='channel'||chat.username?.toLowerCase()!=='readingcd')return await pause('Kanal manzili mos emas');
          const me=await bot.api.getMe();
          if(me.username.toLowerCase()!=='kaiserr_app')return await pause('Bot nomi mos emas');
          const member=await bot.api.getChatMember(chat.id,me.id);
          if(!member.can_post_messages)return await pause('Botga Post Messages huquqi kerak');
        }
        const {rows}=await pool.query('SELECT item,message_id FROM rz_deliveries WHERE batch=$1',[digest]);
        if(rows.some(x=>!x.message_id&&x.item!==135))return await pause('Yetkazilishi noaniq post bor. /rzstatus');
        const sent=new Set(rows.map(r=>r.item));
        const extras=await extraRows();
        const row=extras.find(r=>!sent.has(r.id))||data.rows.find(r=>!sent.has(r.id));
        if(!row){await pause('Yakunlandi');if((await extraRows()).some(r=>!sent.has(r.id)))await pool.query('UPDATE rz_library SET running=true WHERE batch=$1',[digest]);return}
        const attachment=await data.file(row);
        const claim=await pool.query('INSERT INTO rz_deliveries(batch,item) SELECT batch,$2 FROM rz_library WHERE batch=$1 AND running ON CONFLICT DO NOTHING',[digest,row.id]);
        if(!claim.rowCount)return;
        let msg;
        try {
          msg=await bot.api.sendDocument(chat.id,attachment,{caption:row.caption,disable_notification:true});
        } catch(err){
          if(err.error_code===429||err.error_code===403||err.error_code===400){
            await pool.query('DELETE FROM rz_deliveries WHERE batch=$1 AND item=$2 AND message_id IS NULL',[digest,row.id]);
            if(err.error_code===429){
              await pool.query("UPDATE rz_library SET next_at=now()+($2 * interval '1 second') WHERE batch=$1",[digest,Number(err.parameters?.retry_after||60)+3]);
              return;
            }
          }
          return await pause('Telegram '+(err.error_code||'javobi noma’lum')+' · '+row.title);
        }
        console.log('RZ sent',row.id,msg.message_id);
        for(let i=0;;i++)try{
        if(staged.has(row.id))await pool.query('INSERT INTO rz_extras(item,meta) VALUES($1,$2) ON CONFLICT DO NOTHING',[row.id,row]);
        await pool.query('UPDATE rz_deliveries SET message_id=$3,file_id=$4 WHERE batch=$1 AND item=$2',[digest,row.id,msg.message_id,msg.document.file_id]);
        break;
        }catch(e){if(i>20)throw e;await delay(3000)}
        if(staged.delete(row.id))await disk.unlink(pathFor(row.id)).catch(()=>{});
        if(msg.message_id===56&&row.id!==135)await pool.query('DELETE FROM rz_deliveries WHERE batch=$1 AND item=135 AND message_id IS NULL',[digest]);
        await pool.query('UPDATE rz_extras SET body=NULL WHERE item=$1 AND octet_length(body)>1500000',[row.id]);
        await delay(4250);
      }
    }catch(e){console.error('RZ worker error',e.code||e.name)}finally{busy=false}
  }
  bot.on('message:document',async(ctx,next)=>{
    const doc=ctx.msg.document;
    if(!admin(ctx)||!doc.file_name?.toLowerCase().endsWith('.rz'))return next();
    if(!await ready)return ctx.reply('Baza tayyor emas.');
    if(doc.file_size>19000000)return ctx.reply('Paket hajmi mos emas.');
    const f=await ctx.api.getFile(doc.file_id);
    const response=await fetch('https://api.telegram.org/file/bot'+token+'/'+f.file_path,{signal:AbortSignal.timeout(30000)});
    if(!response.ok)return ctx.reply('Paket yuklanmadi.');
    const bytes=Buffer.from(await response.arrayBuffer());
    let data;
    try{data=decodePack(bytes)}catch{return ctx.reply('Fayl mos emas. Reading_Zone_266.rz ni yuboring.')}
    const saved=await pool.query('INSERT INTO rz_library(batch,payload,running) VALUES($1,$2,true) ON CONFLICT DO NOTHING',[digest,bytes]);
    cache=data;
    if(!saved.rowCount)return ctx.reply('Paket avval yuklangan. /rzstatus');
    void run();
    return ctx.reply('266 ta test /reading bo‘limiga qo‘shildi. @ReadingCD uchun navbat yaratildi. /rzstatus · /rzpause · /rzresume');
  });
  bot.command(['rzstatus','rzpause','rzresume'],async ctx=>{
    if(!admin(ctx)||!await ready)return;
    const data=await catalog();
    if(!data)return ctx.reply('Reading_Zone_266.rz faylini yuboring.');
    const cmd=ctx.msg.text.split(/[@ ]/)[0];
    if(cmd!=='/rzstatus'){
      await pool.query('UPDATE rz_library SET running=$2 WHERE batch=$1',[digest,cmd==='/rzresume']);
      if(cmd==='/rzresume'){lastError='';void run()}
    }
    const {rows:[st]}=await pool.query('SELECT running,(SELECT count(message_id) FROM rz_deliveries WHERE batch=$1) AS n,(SELECT item FROM rz_deliveries WHERE batch=$1 AND message_id IS NULL LIMIT 1) AS pending FROM rz_library WHERE batch=$1',[digest]);
    const pending=data.rows.find(x=>x.id===st.pending);
    return ctx.reply('Bot: '+data.rows.length+' · @ReadingCD: '+st.n+'/'+data.rows.length+'\n'+(st.running?'Faol':lastError||'To‘xtagan')+(pending?'\nTekshirilmoqda: '+pending.title:''));
  });
  dbReady.then(async ok=>{if(ok){const p=await pack();console.log('RZ import status',p?266:0,(await extraRows()).length,(await pool.query('SELECT count(message_id) AS sent FROM rz_deliveries WHERE batch=$1',[digest])).rows[0].sent);if(p){await pool.query('UPDATE rz_library SET running=true WHERE batch=$1 AND EXISTS(SELECT 1 FROM rz_deliveries WHERE batch=$1 AND item=135 AND message_id IS NULL)',[digest]);void run();}}}).catch(()=>console.error('RZ boot pending'));
  setInterval(()=>{if(cache)void run()},30000).unref();
  return Object.assign(()=>Boolean(cache),{list});
}

function clean(s){return s.replaceAll('Source material · @READING_CDI &nbsp; / &nbsp; Edition · ','').replaceAll('Kanal ma’lumoti · @READING_CDI','').replaceAll(' · Manba @READING_CDI','').replaceAll(' · @READING_CDI','').replace(/reading_cdi/gi,'ReadingCD')}
function brand(r){return {...r,caption:clean(r.caption).replace(/\n{3,}/g,'\n\n')}}

function cleanBytes(buf){
 const split=buf.indexOf('</main>');
 if(split<0)return Buffer.from(clean(buf.toString()));
 const intro=Buffer.from(clean(buf.subarray(0,split).toString()));
 intro.copy(buf);
 let dest=intro.length, pos=split;
 for(;;){
  const idx=buf.indexOf('reading_cdi',pos);
  if(idx<0)break;
  dest+=buf.copy(buf,dest,pos,idx);
  dest+=buf.write('ReadingCD',dest);
  pos=idx+11;
 }
 dest+=buf.copy(buf,dest,pos);
 return buf.subarray(0,dest)
}
