const {test}=require('node:test');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'PocketIsles.html'),'utf8');
const scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const {defaults,buildWorld,createRenderer,worldCode,parseCode,gifWriter}=
  Function('Blob',scripts[0]+';return {defaults,buildWorld,createRenderer,worldCode,parseCode,gifWriter}')(Blob);
function check(condition){if(!condition)throw Error('Assertion failed')}
test('codes round trip and invalid inputs are rejected',()=>{
  for(const code of ['0-2-0-0-0','999999-9-100-2-359',worldCode(defaults)])
    check(worldCode(parseCode(code))===code);
  for(const code of ['1-1-5-1-5','2-3-101-0-0','5-2-1-3-0','8-3-2-0-360','-5-3-1-1-1',''])
    check(parseCode(code)===null);
});
test('same code reproduces geometry, a different seed changes the shore',()=>{
  const a=buildWorld(defaults);
  check(JSON.stringify(a)===JSON.stringify(buildWorld({...defaults,mode:2})));
  check(JSON.stringify(a.coast)!==JSON.stringify(buildWorld({...defaults,seed:22}).coast));
});
test('forest density and positive box dimensions',()=>{
  for(const seed of [0,137,4817,999999]){
    const worlds=[0,50,100].map(forest=>buildWorld({...defaults,forest,seed}));
    check(worlds[0].trees===0 && worlds[1].trees>0 && worlds[2].trees>worlds[1].trees);
    for(const b of worlds[2].boxes)check(b.w>0&&b.h>0&&b.d>0&&b.y>=0);
  }
});
test('lighting and camera change the picture, repeated renders match',()=>{
  const {render}=createRenderer(),world=buildWorld(defaults);
  const first=render(world,0,0).slice();
  check(first.length===400*340&&new Set(first).size>250);
  for(const [angle,mode] of [[Math.PI,0],[0,1],[0,2]])
    check(render(world,angle,mode).some((p,i)=>p!==first[i]));
  check(render(world,0,0).every((p,i)=>p===first[i]));
});
test('GIF header, frame count and trailer',async()=>{
  const {render}=createRenderer(200,170),world=buildWorld(defaults);
  const samples=[0,1].map(a=>render(world,a,1).slice());
  const writer=gifWriter(200,170,samples);
  for(const frame of samples)writer.add(frame);
  const bytes=new Uint8Array(await writer.finish().arrayBuffer());
  check(String.fromCharCode(...bytes.slice(0,6))==='GIF89a');
  check(bytes[6]===200&&bytes[8]===170&&bytes.at(-1)===59);
  let p=800,n=0;
  while(bytes[p]===33){
    check(bytes[p+1]===249 && bytes[p+4]===8 && bytes[p+8]===44);
    p+=19;
    while(bytes[p])p+=bytes[p]+1;
    p++;n++;
  }
  check(n===2&&p===bytes.length-1);
});
test('simulated controls load, rotate, undo, reset and export',async()=>{
  const nodes=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],{setAttribute(){}}]));
  const modes=[0,1,2].map(mode=>({dataset:{mode},setAttribute(){}}));
  const queue=[],downloads=[];
  const flush=()=>{while(queue.length)queue.shift()()};
  const graphics={
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData(){},
    drawImage(canvas,x,y,w,h){check(w===1600&&h===1360)}
  };
  Object.assign(nodes.view,{width:400,height:340,getContext:()=>graphics});
  const document={
    getElementById:id=>nodes[id],querySelectorAll:()=>modes,body:{append(){}},
    createElement:tag=>tag==='canvas'
      ? {getContext:()=>graphics,toBlob:fn=>fn({})}
      : {click(){downloads.push(this.download)},remove(){}}
  };
  Function('document','requestAnimationFrame','setTimeout','URL','localStorage','Blob',scripts.join('\n'))(
    document,fn=>queue.push(fn),fn=>fn(),{createObjectURL(){},revokeObjectURL(){}},{},Blob
  );
  flush();
  check(nodes.code.value===worldCode(defaults));
  nodes.code.value='12-9-65-1-355';
  nodes.load.onsubmit({preventDefault(){}});flush();
  nodes.right.onclick();flush();
  check(nodes.code.value==='12-9-65-1-10');
  modes[2].onclick();flush();
  check(nodes.code.value==='12-9-65-2-10');
  nodes.undo.onclick();flush();
  check(nodes.code.value==='12-9-65-1-10');
  nodes.reset.onclick();flush();
  check(nodes.code.value===worldCode(defaults));
  nodes.png.onclick();
  await nodes.gif.onclick();
  check(downloads.join(',')==='Pocket-Isles-4817-6-58-0-327.png,Pocket-Isles-4817-6-58-0-327.gif');
});
