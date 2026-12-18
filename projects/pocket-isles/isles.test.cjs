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
// The harness only implements DOM operations used by the editor. Invoke the
// same handlers as a tap, including gallery reopen and the storage fallback.
function editor(localStorage={}){
  function element(){
    return {
      dataset:{},children:[],attributes:{},
      setAttribute(k,v){this.attributes[k]=String(v)},
      append(...children){this.children.push(...children)},
      replaceChildren(...children){this.children=children},
      showModal(){this.open=true},
      close(){this.open=false;this.onclose?.()},
      focus(){},remove(){}
    };
  }
  const nodes=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],element()]));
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
    getElementById:id=>nodes[id],querySelectorAll:()=>modes,body:element(),
    createElement:tag=>Object.assign(element(),tag==='canvas'
      ? {getContext:()=>graphics,toBlob:fn=>fn({})}
      : {click(){downloads.push(this.download)}})
  };
  Function('document','requestAnimationFrame','setTimeout','URL','localStorage','Blob',scripts.join('\n'))(
    document,fn=>queue.push(fn),fn=>fn(),{createObjectURL(){},revokeObjectURL(){}},localStorage,Blob
  );
  flush();
  return {nodes,modes,downloads,flush};
}
test('simulated controls load, rotate, undo, reset and export',async()=>{
  const {nodes,modes,flush,downloads}=editor();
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
function store(items=[]){
  const db=new Map([['malz.isles.gallery.v1',JSON.stringify(items)]]);
  return {getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
}
test('bookmarks survive reopening and reject duplicates',()=>{
  const storage=store();
  const {nodes,flush}=editor(storage);
  nodes.bookmark.onclick();
  check(nodes.gallery.open && nodes.saved.children.length===1);
  nodes.closeGallery.onclick();
  nodes.bookmark.onclick();
  check(nodes.saved.children.length===1);
  nodes.examples.children[2].children[0].onclick();
  flush();
  check(nodes.code.value==='321-8-95-2-22' && !nodes.gallery.open);
  nodes.bookmark.onclick();
  const next=editor(storage);
  next.nodes.library.onclick();
  check(next.nodes.saved.children.length===2);
  next.nodes.saved.children[1].children[0].onclick();
  next.flush();
  check(next.nodes.code.value===worldCode(defaults));
});
test('a full gallery keeps all 12 codes and supports undo removal',()=>{
  const codes=Array.from({length:12},(_,k)=>k+'-4-7-0-75');
  const storage=store(codes);
  const {nodes}=editor(storage);
  nodes.bookmark.onclick();
  check(nodes.libraryStatus.textContent.includes('Remove a view'));
  check(nodes.saved.children.length===12);
  nodes.saved.children[4].children[1].onclick();
  check(nodes.saved.children.length===11 && !nodes.restore.hidden);
  nodes.restore.onclick();
  check(nodes.saved.children.length===12 && nodes.restore.hidden);
  check(storage.getItem('malz.isles.gallery.v1')===JSON.stringify(codes));
});
test('storage failures preserve views in memory and explain the limitation',()=>{
  const denied=()=>{throw Error('Storage denied')};
  const {nodes}=editor({getItem:denied,setItem:denied});
  nodes.bookmark.onclick();
  check(nodes.libraryStatus.textContent.includes('Storage unavailable'));
  nodes.closeGallery.onclick();
  nodes.library.onclick();
  check(nodes.saved.children.length===1 && nodes.examples.children.length===3);
});
test('malformed bookmarks are discarded and equivalent codes merge',()=>{
  const {nodes}=editor(store([null,'ab',45,'02-4-7-0-75','2-4-7-0-75','3-4-999-1-2']));
  nodes.library.onclick();
  check(nodes.saved.children.length===1);
  check(nodes.saved.children[0].children[0].title==='2-4-7-0-75');
});
