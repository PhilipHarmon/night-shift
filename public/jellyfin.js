'use strict';
(()=>{
const panel=document.createElement('section')
panel.id='jf'
panel.hidden=true
panel.innerHTML=`
<style>
#jf [hidden]{display:none!important}
#jf h2{margin:0}#jf p{max-width:72ch}
#jf .tag{color:#a5cdfd}#jf .row{flex-wrap:wrap}
#jf input,#jf select{max-width:100%;min-width:0}
#jf input{flex:1;min-width:min(160px,100%)}
#jf details{margin:15px 0}#jf form{margin:12px 0}
#jfCode{font:bold 28px monospace;letter-spacing:.2em;color:var(--lime)}
#jfRows{overflow:auto;max-height:460px}
#jfRows .row{flex-wrap:nowrap}
#jfRows img{width:42px;height:42px;object-fit:cover;background:#27282e;border-radius:5px}
#jfRows .title{flex:1;min-width:0}
#jfRows button{font-weight:700;min-width:36px}
#jfRows button:first-of-type{color:var(--a)}#jfRows button:last-child{color:var(--b)}
#jfMsg{color:#cff875;margin:12px 0}
#jfConnect{margin-top:14px}
#jfHelp{margin:0 0 12px}
@media(max-width:550px){#jfRows time{display:none}#jf .tools select{width:100%}}
</style>
<div class="row"><h2>Jellyfin</h2><span class="tag" id=jfName>On this Mac</span><button class="push tiny" id=jfClose>Back to mixer</button></div>
<div id=jfConnect>
<p>Use the Jellyfin server running on this Mac. If your browser asks for local network access, allow it to reach the server. Music and sign-in details stay on this device.</p>
<div class=row><select aria-label="Local server address" id=jfHost><option>http://127.0.0.1:8096</option><option>http://localhost:8096</option></select>
<button class=primary id=jfQuick>Quick Connect</button></div>
<div class=tip hidden id=jfWaiting>
<div id=jfCode></div>
Open <a id=jfLink target=_blank rel="noopener noreferrer">Jellyfin</a> in another tab. Sign in, select your profile → Quick Connect, and approve this code. Keep this tab open.
<button class=tiny id=jfCancel>Cancel</button></div>
<details id=jfDetails><summary>Use my Jellyfin password instead</summary>
<form class=row id=jfForm><input id=jfUser aria-label="Jellyfin username" placeholder="Username" autocomplete=username required><input id=jfPass type=password aria-label="Jellyfin password" placeholder="Jellyfin password" autocomplete=off><button>Sign in</button></form></details>
<small>Night Shift remembers the server address. Access lasts for this tab session. Disconnect before leaving to sign out of Jellyfin here.</small>
</div>
<div class=row id=jfControls hidden><button id=jfRefresh>Refresh library</button><button id=jfLogout>Disconnect</button></div>
<div role=status id=jfMsg></div>
<div id=jfLibrary hidden>
<div class="row tools"><input type=search aria-label="Search Jellyfin" id=jfSearch placeholder="Search songs, artists or albums"><select id=jfArtist aria-label=Artist></select><select id=jfAlbum aria-label=Album></select><button id=jfReset>Clear</button></div>
<p id=jfHelp>Choose A or B to load a song. Night Shift buffers the track on this device and estimates its BPM. Press Play on the deck when ready.</p>
<div id=jfRows></div><button id=jfMore hidden>Show more</button>
</div>`
$('#status').after(panel)
const q=id=>document.getElementById('jf'+id)
function open(){view('Jellyfin');panel.scrollIntoView({block:'nearest'})}
const nav=button('Jellyfin',open,$('nav'))
$('nav').insertBefore(nav,$('nav').children[2])
button('Connect to Jellyfin',open,$('#quickDrop').querySelector('.row'))
q('Close').onclick=()=>view('Mix')
const hosts=['http://127.0.0.1:8096','http://localhost:8096']
const previous=localStorage.getItem('ns.jf.host')
if(hosts.includes(previous))q('Host').value=previous
const device=localStorage.getItem('ns.jf.device')||crypto.randomUUID()
localStorage.setItem('ns.jf.device',device)
const deviceId=device.replace(/[^a-zA-Z0-9-]/g,'')
let session=null,epoch=0,library=[],limit=50,revision=0
const message=t=>q('Msg').textContent=t
const art=new Map()
const resetArt=()=>{observer.disconnect();for(const url of art.values())URL.revokeObjectURL(url);art.clear()}
const safeId=id=>typeof id==='string'&&/^[a-f0-9-]{32,36}$/i.test(id)
window.jellyTracks=()=>library.slice()
function host(){
 const s=q('Host').value
 if(!hosts.includes(s))throw Error('Choose a local Jellyfin server.')
 return s
}
function waiting(on){
 q('Host').disabled=q('Quick').disabled=on
 q('Details').hidden=on
 if(!on){q('Waiting').hidden=true;q('Code').textContent=''}
}
async function request(path,{method='GET',json,auth=session,timeout=18000}={}){
 const headers={Authorization:'MediaBrowser Client="Night Shift", Device="Web browser", DeviceId="'+deviceId+'", Version="1.0"'+(auth?', Token="'+auth.token+'"':'')}
 if(json)headers['Content-Type']='application/json'
 let res
 try{
 res=await fetch((auth?.server||host())+path,{headers,method,body:json?JSON.stringify(json):undefined,redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout)})
 }catch{throw Error('Cannot reach Jellyfin. Check that it is running on this Mac and allow local network access in your browser.')}
 if(res.status===401&&auth&&auth===session){clearSession();throw Error('Session expired. Reconnect to Jellyfin.')}
 if(!res.ok)throw Error(res.status===401?'Jellyfin rejected the sign-in. Check your credentials or request a new code.':res.status===403?'Jellyfin denied access. Check the user’s library and playback permissions.':'Jellyfin returned '+res.status+'. Try again or use local password sign-in.')
 return res
}
function clearSession(){
 ++epoch;++revision;session=null;library=[];window.dispatchEvent(new Event('catalog'));resetArt();q('Rows').replaceChildren()
 q('Library').hidden=q('Controls').hidden=true;q('Connect').hidden=false;q('Name').textContent='On this Mac'
 q('Form').reset();q('Search').value='';q('Artist').replaceChildren();q('Album').replaceChildren()
 waiting(false)
 for(const d of decks){
  ++d.seq
  if(!d.track?.jelly)continue
  d.audio.pause();unloop(d);d.audio.removeAttribute('src');d.audio.load()
  URL.revokeObjectURL(d.url);d.track=null;d.last=-1;d.q('h3').textContent='No track loaded';d.q('.cut').textContent='Choose a song below';refresh(d)
 }
 say('Jellyfin disconnected.');coach()
}
q('Logout').onclick=async()=>{
 const auth=session
 clearSession();message('Disconnected.')
 try{await request('/Sessions/Logout',{method:'POST',auth})}
 catch{if(!session)message('Local access cleared. Server sign-out could not be confirmed.')}
}
q('Cancel').onclick=()=>{++epoch;waiting(false);message('Connection cancelled.')}
async function login(password){
 const current=++epoch
 waiting(true);message('Connecting to Jellyfin…')
 try{
 const server=host()
 const info=await (await request('/System/Info/Public')).json()
 if(info.ProductName!=='Jellyfin Server')throw Error('This address did not identify itself as Jellyfin.')
 if(current!==epoch)return
 let data
 if(password){
 const json={Username:q('User').value.trim(),Pw:q('Pass').value}
 q('Pass').value=''
 data=await (await request('/Users/AuthenticateByName',{method:'POST',json})).json()
 }else{
 const init=await (await request('/QuickConnect/Initiate',{method:'POST'})).json()
 if(current!==epoch)return
 if(!init.Secret||!init.Code)throw Error('Quick Connect unavailable. Use local password sign-in.')
 q('Waiting').hidden=false;q('Code').textContent=init.Code;q('Link').href=server+'/'
 message('Waiting for approval…')
 for(let n=0;n<45;n++){
 await new Promise(resolve=>setTimeout(resolve,3000))
 if(current!==epoch)return
 const status=await (await request('/QuickConnect/Connect?Secret='+encodeURIComponent(init.Secret))).json()
 if(current!==epoch)return
 if(status.Authenticated){
 data=await (await request('/Users/AuthenticateWithQuickConnect',{method:'POST',json:{Secret:init.Secret}})).json()
 break
 }
 }
 }
 if(current!==epoch)return
 if(!data?.AccessToken||!safeId(data.User?.Id))throw Error('Sign-in expired. Please request a new code.')
 session={token:data.AccessToken,user:data.User.Id,server}
 localStorage.setItem('ns.jf.host',server)
 q('Name').textContent=info.ServerName+' · '+data.User.Name
 q('Connect').hidden=true;q('Controls').hidden=false
 waiting(false);await sync()
 }catch(e){if(current===epoch){waiting(false);message(e.message)}}
 finally{q('Pass').value=''}
}
q('Quick').onclick=()=>login(false)
q('Form').onsubmit=e=>{e.preventDefault();login(true)}
async function sync(){
 const auth=session,version=++revision
 q('Refresh').disabled=true;message('Reading your music library…')
 const found=[]
 try{
 do{
 const params=new URLSearchParams({UserId:auth.user,IncludeItemTypes:'Audio',Recursive:'true',SortBy:'SortName',SortOrder:'Ascending',EnableImages:'true',StartIndex:found.length,Limit:200})
 const page=await (await request('/Items?'+params,{auth})).json()
 if(version!==revision)return
 if(!page.Items?.length)break
 found.push(...page.Items)
 if(found.length>=page.TotalRecordCount||!page.TotalRecordCount)break
 }while(true)
 const old=new Map(library.map(t=>[t.id,t]))
 library=found.filter(x=>safeId(x.Id)).map(x=>{
 const id='jf-'+x.Id
 return Object.assign(old.get(id)||{},{
 id,jelly:true,title:x.Name||'Untitled',artist:x.Artists?.join(', ')||x.AlbumArtist||'Unknown artist',album:x.Album||'Unknown album',duration:(x.RunTimeTicks||0)/1e7,
 cover:safeId(x.AlbumId)?x.AlbumId:x.ImageTags?.Primary?x.Id:null,
 readAudio:()=>audioFile(x.Id,auth)
 })
 })
 window.dispatchEvent(new Event('catalog'))
 choices('Artist','All artists',library.map(t=>t.artist))
 choices('Album','All albums',library.map(t=>t.album))
 q('Library').hidden=false;resetArt();paint()
 }catch(e){if(version===revision)message(e.message)}
 finally{if(version===revision||!session)q('Refresh').disabled=false}
}
async function audioFile(id,auth){
 if(session!==auth)throw Error('Connect to Jellyfin first.')
 const response=await request('/Audio/'+id+'/stream?static=true',{auth,timeout:120000})
 const blob=await response.blob()
 if(!blob.size||auth!==session)throw Error('Jellyfin audio unavailable.')
 if(!await probe(blob))throw Error('Browser cannot play this file. Try an unprotected MP3 or M4A.')
 return blob
}
function choices(key,label,values){
 const select=q(key),old=select.value
 select.replaceChildren(new Option(label,''))
 for(const v of [...new Set(values)].sort((a,b)=>a.localeCompare(b)))select.add(new Option(v,v))
 select.value=values.includes(old)?old:''
}
const observer=new IntersectionObserver(entries=>{
 for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);showArt(entry.target)}
})
async function showArt(img){
 const id=img.dataset.cover,version=revision
 try{
 if(!art.has(id)){
 const body=await (await request('/Items/'+id+'/Images/Primary?maxWidth=96&maxHeight=96')).blob()
 if(version!==revision||!session||!img.isConnected)return
 if(!art.has(id))art.set(id,URL.createObjectURL(body))
 }
 img.src=art.get(id)
 }catch{img.hidden=true}
}
function paint(reset=true){
 if(reset)limit=50
 const term=q('Search').value.trim().toLowerCase()
 const items=library.filter(t=>(!q('Artist').value||q('Artist').value===t.artist)&&(!q('Album').value||q('Album').value===t.album)&&[t.title,t.artist,t.album].join(' ').toLowerCase().includes(term))
 message(items.length+' of '+library.length+' songs'+(!library.length?' · Check your Jellyfin Music library.':''))
 observer.disconnect();q('Rows').replaceChildren()
 for(const t of items.slice(0,limit)){
 const line=document.createElement('div');line.className='song row'
 if(t.cover){const img=document.createElement('img');img.alt='';img.dataset.cover=t.cover;line.append(img);observer.observe(img)}
 const title=document.createElement('div');title.className='title cut';title.textContent=t.title
 const detail=document.createElement('div');detail.className='muted cut';detail.textContent=t.artist+' · '+t.album;title.append(detail);line.append(title)
 const length=document.createElement('time');length.textContent=fmt(t.duration);line.append(length)
 for(const [i,key] of ['A','B'].entries()){
 const btn=button(key,async()=>{
 btn.disabled=true;btn.textContent='…';say('Loading '+t.title+' from Jellyfin…')
 try{await load(t,i)}finally{btn.disabled=false;btn.textContent=key}
 },line)
 btn.setAttribute('aria-label','Load '+t.title+' on Deck '+key)
 }
 q('Rows').append(line)
 }
 q('More').hidden=items.length<=limit
}
q('Refresh').onclick=sync
q('More').onclick=()=>{limit+=50;paint(false)}
for(const key of ['Artist','Album','Search'])q(key).oninput=()=>paint()
q('Reset').onclick=()=>{for(const key of ['Artist','Album','Search'])q(key).value='';paint()}
})()

