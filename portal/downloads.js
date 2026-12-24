export async function showDownloads(root,project,request){
  const token=location.hash.slice('#download='.length);
  history.replaceState(null,'',location.pathname);
  root.innerHTML='<span class="eyeline collection">Private download</span><h1>Your photos</h1><p role="status">Finding your photos…</p><div></div>';
  const status=root.querySelector('p'),buttons=root.querySelector('div');
  if(!/^[a-f0-9]{64}$/.test(token)){status.textContent='Invalid link. Scan the original QR code again.';return;}
  const load=async()=>{
    const {urls}=await request({action:'download',token});
    if(!Array.isArray(urls)||!urls.length||urls.length>2)throw Error();
    for(const url of urls){const u=new URL(url);if(u.origin!==project||!u.pathname.startsWith('/storage/v1/object/sign/')||!u.searchParams.has('token'))throw Error();}
    return urls;
  };
  async function save(indices){
    for(const b of buttons.children)b.disabled=true;
    status.textContent='Preparing your download…';
    try{
      const urls=await load();
      for(const i of indices){
        const res=await fetch(urls[i],{redirect:'error',credentials:'omit',cache:'no-store'});
        if(!res.ok||!res.headers.get('content-type')?.startsWith('image/jpeg'))throw Error();
        const a=document.createElement('a');a.href=URL.createObjectURL(await res.blob());a.download=`fir-flash-${i+1}.jpg`;
        document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),45000);
      }
      status.textContent=indices.length>1?'Check Downloads. Missing one? Save it separately.':'Check your Downloads folder.';
    }catch{status.textContent='Download unavailable. Check your connection or ask the photographer if the link expired.';}
    finally{for(const b of buttons.children)b.disabled=false;}
  }
  function add(name,action){const b=document.createElement('button');b.textContent=name;b.onclick=action;buttons.append(b);}
  async function start(){
    buttons.replaceChildren();
    try{
      const urls=await load();
      root.querySelector('.collection').textContent=urls.length===1?'1 photo':'2 photos';
      status.textContent='Keep this link private. Save your photos before it expires.';
      urls.forEach((_,i)=>add(`Download Photo ${i+1}`,()=>save([i])));
      if(urls.length>1){
        for(const b of buttons.children)b.className='secondary';
        add('Download All',()=>save([0,1]));
        buttons.prepend(buttons.lastElementChild);
      }
    }catch{status.textContent='The link may have expired, or your connection was interrupted.';add('Try Again',start);}
  }
  await start();
}
