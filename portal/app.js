import {project as rawProject,publishableKey} from './config.js';
import {showDownloads} from './downloads.js';
import {watchBranding} from './branding.js';
const project=typeof rawProject==='string'?rawProject.replace(/\/+$/,''):'';
const root=document.querySelector('main');
const get=id=>document.getElementById(id);
const maxPhotoBytes=5*1024*1024;
function randomId(){
  if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();
  const b=new Uint8Array(16);crypto.getRandomValues(b);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
  const h=Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}
async function booth(data,token){
  const headers={apikey:publishableKey,'content-type':'application/json'};
  if(token)headers.authorization='Bearer '+token;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),30000);
  try{
    const response=await fetch(project+'/functions/v1/booth',{method:'POST',headers,redirect:'error',body:JSON.stringify(data),signal:controller.signal});
    if(!response.ok)throw Object.assign(Error('Request failed'),{status:response.status});
    return response.status===204?{}:response.json();
  }finally{clearTimeout(timer);}
}

const connected=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(project) && typeof publishableKey==='string' && publishableKey.startsWith('sb_publishable_');
if (connected) watchBranding(booth);
let mode='login';
if(!connected){
  root.textContent='This portal is not connected yet. Ask the event organizer to configure Supabase.';
}else if(location.hash.startsWith('#download=')){
  mode='download';
  await showDownloads(root,project,booth);
}else login();
window.addEventListener('pagehide',()=>{if(mode!=='download')root.replaceChildren();});
window.addEventListener('pageshow',e=>{if(e.persisted&&mode!=='download')location.reload();});
function login(resume){
  mode='login';
  root.replaceChildren(get('sign-in').content.cloneNode(true));
  const form=root.querySelector('form'),button=form.querySelector('button');
  const input=get('pin'),feedback=get('feedback');
  if(resume){
    get('hint').textContent='Your session expired or access was disabled. Enter the 4-digit PIN to retry your photo.';
    const discard=document.createElement('button');
    discard.className='secondary';discard.textContent='Discard Photo';
    discard.onclick=()=>login();root.append(discard);input.focus();
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    if(button.disabled)return;
    const request=booth({action:'login',pin:input.value});
    input.value='';input.disabled=button.disabled=true;
    feedback.textContent='Signing in…';
    try{
      const {token}=await request;
      if(typeof token!=='string'||!token)throw Error();
      if(form.isConnected)(resume||editor)(token);
    }catch(error){
      feedback.textContent=error.status===429?'Too many attempts. Wait 15 minutes before trying again.':
        error.status===401?'Incorrect PIN or access disabled. Check with your event organizer.':
        'Could not sign in. Check your connection and try again.';
      input.disabled=button.disabled=false;input.focus();
    }
  };
}
function editor(token){
  mode='editor';
  const panel=document.createElement('section');
  root.replaceChildren(panel);
  panel.innerHTML=`<h1>Submit a photo</h1><p>Share only with permission. Cloud copies expire after 60 days.</p>
  <label class="pick">Choose Photo<input id="file" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"></label>
  <fieldset id="tools" hidden><legend>Print preview</legend><canvas id="photo" aria-label="Framed photo preview"></canvas>
  <label>Image Sizing<select id="size"><option>Fit</option><option>Crop</option></select></label>
  <div id="move" hidden>
    <label>Zoom<input type="range" min="100" max="300" value="100" id="zoom"></label>
    <small id="cropHint"></small>
    <label>Horizontal position<input type="range" min="0" max="100" step="0.1" value="50" id="pos"></label>
    <label>Vertical position<input type="range" min="0" max="100" step="0.1" value="50" id="posY"></label>
  </div>
  <label for="frame">Frame</label><select id="frame"><option>No Frame</option><option>Classic</option><option>Snowy Carnival</option></select>
  <button id="send">Submit Photo</button></fieldset><p role="status" id="out"></p><button id="leave" class="secondary">Sign Out</button>`;
  const file=get('file'),tools=get('tools'),out=get('out'),size=get('size'),frame=get('frame'),pos=get('pos'),send=get('send');
  const snowyOption=Array.from(frame.options).find(o=>o.value==='Snowy Carnival');
  const canvas=get('photo'),ctx=canvas.getContext('2d');
  const zoom=get('zoom'),posY=get('posY');
  let photo,overlay,id,drag,overflowX,overflowY;
  function clear(){drag=null;photo?.close();photo=null;canvas.width=1;tools.hidden=true;file.value='';}
  get('leave').onclick=()=>{
    clear();login();get('pin').focus();
    const feedback=get('feedback');
    void booth({action:'logout'},token).catch(()=>{
      if(feedback.isConnected&&!feedback.textContent)feedback.textContent='Signed out here. Could not confirm sign-out with the server.';
    });
    token=null;
  };
  file.onchange=async()=>{
    const image=file.files[0];if(!image)return;
    clear();file.disabled=true;out.textContent='Opening photo…';
    try{
      const allowedMime=!image.type||/^image\/(jpe?g|png|webp|heic|heif)$/i.test(image.type);
      const allowedExt=!image.type?/\.(jpe?g|png|webp|heic|heif)$/i.test(image.name||''):true;
      if(!allowedMime||!allowedExt||image.size>25*1024*1024)throw Error();
      photo=await createImageBitmap(image);if(!file.isConnected){photo.close();return;}
      const wide=photo.width>photo.height;canvas.width=wide?1200:900;canvas.height=wide?900:1200;
      overlay=null;
      try{
        const art=new Image();art.src=wide?'snowy-frame.png':'snowy-portrait.png';
        await art.decode();overlay=art;
      }catch{/* Keep photo editable even if overlay artwork failed on slow 5G */}
      if(snowyOption)snowyOption.disabled=!overlay;
      size.value='Fit';frame.value=overlay?'Snowy Carnival':'Classic';zoom.value='100';pos.value=posY.value='50';tools.hidden=false;draw();
    }catch{clear();out.textContent='Choose a readable JPEG, PNG, WebP or HEIC photo under 25 MB.';}
    finally{file.disabled=false;}
  };
  function draw(){
    const {width:w,height:h}=canvas,crop=size.value==='Crop';
    const scale=crop?Math.max(w/photo.width,h/photo.height)*zoom.valueAsNumber/100:Math.min(w/photo.width,h/photo.height);
    const pw=photo.width*scale,ph=photo.height*scale;
    overflowX=Math.max(0,pw-w);overflowY=Math.max(0,ph-h);
    get('move').hidden=!crop;
    pos.parentElement.hidden=overflowX<1;
    posY.parentElement.hidden=overflowY<1;
    const movable=crop&&Math.max(overflowX,overflowY)>=1;
    canvas.classList.toggle('movable',movable);
    get('cropHint').textContent=movable?'Drag to reposition.':'Zoom in to reposition.';
    const x=crop?-overflowX*pos.valueAsNumber/100:(w-pw)/2;
    const y=crop?-overflowY*posY.valueAsNumber/100:(h-ph)/2;
    ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(photo,x,y,pw,ph);
    if(frame.value==='Classic'){ctx.strokeStyle='#fffaf1';ctx.lineWidth=64;ctx.strokeRect(0,0,w,h);}
    if(frame.value==='Snowy Carnival'&&overlay)ctx.drawImage(overlay,0,0,w,h);
    id=randomId();out.textContent='';
  }
  size.onchange=frame.onchange=zoom.oninput=pos.oninput=posY.oninput=draw;
  canvas.onpointerdown=e=>{
    if(tools.disabled||!e.isPrimary||e.button!==0||!canvas.classList.contains('movable'))return;
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:pos.valueAsNumber,top:posY.valueAsNumber};
  };
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId||tools.disabled)return;
    const rect=canvas.getBoundingClientRect();
    // Convert screen movement to print pixels, then to each slider's share of the excess image.
    if(overflowX>=1)pos.valueAsNumber=drag.left-100*(e.clientX-drag.x)*canvas.width/rect.width/overflowX;
    if(overflowY>=1)posY.valueAsNumber=drag.top-100*(e.clientY-drag.y)*canvas.height/rect.height/overflowY;
    draw();
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(drag?.id===e.pointerId)drag=null;
  };
  send.onclick=async()=>{
    tools.disabled=file.disabled=true;out.textContent='Submitting…';
    try{
      let encoded=canvas.toDataURL('image/jpeg',.94).split(',')[1];
      if(encoded.length>4*Math.ceil(maxPhotoBytes/3))encoded=canvas.toDataURL('image/jpeg',.82).split(',')[1];
      if(encoded.length>4*Math.ceil(maxPhotoBytes/3))throw Error();
      const result=await booth({action:'submit',id,photo:encoded},token);
      if(!result.ok)throw Error();clear();out.textContent='Photo submitted.';
    }catch(error){
      if(!panel.isConnected)return;
      if(error.status===401){
        token=null;
        login(newToken=>{
          token=newToken;mode='editor';root.replaceChildren(panel);
          out.textContent='Signed in. Submit your photo again.';send.focus();
        });
      }else out.textContent='Not confirmed. Retry without editing or ask the organizer to check your access.';
    }
    finally{tools.disabled=file.disabled=false;}
  };
}
