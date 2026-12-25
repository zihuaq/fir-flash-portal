export async function showDownloads(root,project,request){
  const token=location.hash.slice('#download='.length);
  // The view changes labels only. Only the QR token grants access to files.
  const view=new URLSearchParams(location.search).get('view');
  const originals=view==='originals';
  history.replaceState(null,'',location.pathname+location.search);
  root.innerHTML='<span class="eyeline collection">Private download</span><h1>Your photos</h1><p role="status">Finding your photos…</p><div class="previews"></div><div class="actions"></div>';
  const status=root.querySelector('p'),previews=root.querySelector('.previews'),buttons=root.querySelector('.actions');
  if(originals)root.querySelector('h1').textContent='Unframed originals';
  if(!/^[a-f0-9]{64}$/.test(token)){status.textContent='Invalid link. Scan the original QR code again.';return;}
  const previewUrls=[];
  let runSeq=0;
  const clearPreviews=()=>{while(previewUrls.length)URL.revokeObjectURL(previewUrls.pop());previews.replaceChildren();};
  const load=async()=>{
    const {urls}=await request({action:'download',token});
    if(!Array.isArray(urls)||!urls.length||urls.length>2)throw Error();
    for(const url of urls){const u=new URL(url);if(u.origin!==project||!u.pathname.startsWith('/storage/v1/object/sign/')||!u.searchParams.has('token'))throw Error();}
    return urls;
  };
  async function fetchPhoto(url){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),30000);
    try{
      const res=await fetch(url,{redirect:'error',credentials:'omit',cache:'no-store',signal:controller.signal});
      if(!res.ok)throw Error();
      const mime=(res.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
      const blob=await res.blob();
      if(blob.size>5*1024*1024)throw Error();
      if(mime==='image/jpeg')return blob;
      if(mime==='application/octet-stream'||!mime){
        const bytes=new Uint8Array(await blob.arrayBuffer());
        if(bytes.length>=4&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff&&bytes[bytes.length-2]===0xff&&bytes[bytes.length-1]===0xd9){
          return new Blob([bytes],{type:'image/jpeg'});
        }
      }
      throw Error();
    }finally{clearTimeout(timer);}
  }
  let cachedBlobs=[];
  async function save(indices){
    for(const b of buttons.children)b.disabled=true;
    status.textContent='Preparing your download…';
    try{
      const needFetch=indices.some(i=>!cachedBlobs[i]);
      let urls;
      if(needFetch)urls=await load();
      for(const [step,i] of indices.entries()){
        let blob=cachedBlobs[i];
        if(!blob){
          blob=await fetchPhoto(urls[i]);
          cachedBlobs[i]=blob;
        }
        if(step>0)await new Promise(r=>setTimeout(r,200));
        const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`fir-flash-${originals?'original-':''}${i+1}.jpg`;
        document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),45000);
      }
      status.textContent=indices.length>1?'Check Downloads. On iPhone, press and hold a photo to save it.':'Check Downloads or press and hold the photo to save it.';
    }catch{
      cachedBlobs=[];
      status.textContent='Download unavailable. Check your connection or ask the photographer if the link expired.';
    }
    finally{for(const b of buttons.children)b.disabled=false;}
  }
  function add(name,action){const b=document.createElement('button');b.textContent=name;b.onclick=action;buttons.append(b);}
  async function start(){
    const seq=++runSeq;
    buttons.replaceChildren();clearPreviews();cachedBlobs=[];
    try{
      const urls=await load();
      if(seq!==runSeq)return;
      root.querySelector('.collection').textContent=urls.length===1?'1 photo':'2 photos';
      status.textContent='Keep this link private. Download before it expires.';
      urls.forEach((_,i)=>add(`Download ${originals?'Original':'Photo'} ${i+1}`,()=>save([i])));
      if(view==='finished' && !root.querySelector('details')){
        const info=document.createElement('details');
        info.innerHTML='<summary>Unframed originals</summary><p>Before tapping Done, select <strong>Get Original QR</strong> on the booth and scan the new code. Uncropped photos may show bystanders.</p>';
        root.append(info);
      }
      if(urls.length>1){
        for(const b of buttons.children)b.className='secondary';
        add('Download All',()=>save([0,1]));
        buttons.prepend(buttons.lastElementChild);
      }
      void Promise.all(urls.map(fetchPhoto)).then(blobs=>{
        if(seq!==runSeq||!previews.isConnected)return;
        cachedBlobs=blobs;
        blobs.forEach((blob,i)=>{
          const u=URL.createObjectURL(blob);previewUrls.push(u);
          const img=document.createElement('img');img.src=u;img.alt=`${originals?'Unframed original':'Photo'} ${i+1}`;previews.append(img);
        });
      }).catch(()=>{});
    }catch{if(seq===runSeq){status.textContent='The link may have expired, or your connection was interrupted.';add('Try Again',start);}}
  }
  await start();
}
