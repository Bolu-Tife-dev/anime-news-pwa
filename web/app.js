/* Anime News PWA - AniList + Kitsu + ANN (via Vercel function) */
const API='/api/anilist';
const KITSU='/api/kitsu';
const LS='animeNews.tracked.v1';
let tracked=load(LS,[]);
const DATA={airing:[],next:[],upcoming:[],seasons:[],dub:[]};

function load(k,d){try{return JSON.parse(localStorage.getItem(k))??d;}catch(e){return d;}}
function save(k,v){localStorage.setItem(k,JSON.stringify(v));}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function title(m){return m?.title?.english||m?.title?.romaji||m?.title?.native||m?.canonicalTitle||'Untitled';}
function norm(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');}
function dateOf(m){const d=m?.startDate;if(!d?.year)return 'TBA';return `${String(d.month||1).padStart(2,'0')}/${String(d.day||1).padStart(2,'0')}/${d.year}`;}
function countdown(ts){if(!ts)return '';const diff=ts-Math.floor(Date.now()/1000);if(diff<=0)return 'Airing now / released';const d=Math.floor(diff/86400),h=Math.floor((diff%86400)/3600),m=Math.floor((diff%3600)/60);return d>0?`in ${d}d ${h}h`:`in ${h}h ${m}m`;}
function dateNum(d){return d?.year?d.year*10000+(d.month||1)*100+(d.day||1):0;}
function startTs(d){if(!d?.year)return 0;return Math.floor(Date.parse(`${d.year}-${String(d.month||1).padStart(2,'0')}-${String(d.day||1).padStart(2,'0')}T00:00:00Z`)/1000);}

async function gql(q,vars={}){
  let lastErr;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({query:q,variables:vars})});
      if(!r.ok){lastErr=new Error('AniList '+r.status);continue;}
      const j=await r.json();if(j.errors){lastErr=new Error(j.errors[0].message);continue;}
      return j.data;
    }catch(e){lastErr=e;}
  }
  throw lastErr||new Error('Failed to fetch AniList data');
}
async function gqlPages(q,vars,pages){
  let all=[];
  for(let p=1;p<=pages;p++){
    try{
      const d=await gql(q,{...vars,page:p});
      const arr=d.Page.media||d.Page.airingSchedules||[];
      all=all.concat(arr);
      if(arr.length<50)break;
    }catch(e){if(p===1)throw e;break;}
  }
  return all;
}
function dedupe(arr,keyFn){
  const seen=new Set();
  return arr.filter(x=>{const k=keyFn(x);if(!k||seen.has(k))return false;seen.add(k);return true;});
}
function mergeSources(anilist,kitsu){
  const seen=new Set();
  const out=[];
  for(const m of anilist){const k=norm(title(m));if(seen.has(k))continue;seen.add(k);out.push(m);}
  for(const k of kitsu){const key=norm(title(k));if(seen.has(key))continue;seen.add(key);out.push(k);}
  return out;
}
async function kitsuFetch(status){
  try{
    const u=`${KITSU}?status=${status}`;
    const r=await fetch(u,{headers:{Accept:'application/vnd.api+json'}});
    if(!r.ok)return [];
    const d=await r.json();
    return (d.data||[]).map(x=>{
      const a=x.attributes||{};
      const t=a.titles||{};
      return {id:'kitsu-'+x.id,title:{english:t.en||a.canonicalTitle,romaji:t.en_jp||a.canonicalTitle},
        coverImage:{large:a.posterImage?.large||a.posterImage?.medium||''},format:a.subtype,
        status:status==='current'?'RELEASING':'NOT_YET_RELEASED',episodes:a.episodeCount,
        startDate:parseKitsuDate(a.startDate),kitsu:true};
    });
  }catch(e){return [];}
}
function parseKitsuDate(s){
  if(!s)return {year:null,month:null,day:null};
  const [y,m,d]=s.split('-').map(Number);
  return {year:y,month:m,day:d};
}

const META='id title{romaji english native} coverImage{large} format status episodes seasonYear startDate{year month day} nextAiringEpisode{episode airingAt}';

function mediaCard(m,extra=''){
  const st=m.status==='RELEASING'?'airing':(m.status==='NOT_YET_RELEASED'?'upcoming':'done');
  const label=m.status==='RELEASING'?'Airing now':(m.status==='NOT_YET_RELEASED'?'Upcoming':'Finished');
  return `<article class="card">
    <img class="cover" src="${esc(m.coverImage?.large)}" alt="" onerror="this.style.opacity=0">
    <div class="body"><h4>${esc(title(m))}</h4>
      <div class="meta">${esc(m.format||'')} ${m.seasonYear||''} · ${m.episodes?m.episodes+' episodes':'episodes TBA'}</div>
      <span class="badge ${st}">${label}</span>${extra}
    </div></article>`;
}
function emptyMsg(t){return `<p class="hint" style="grid-column:1/-1">${t||'Nothing found.'}</p>`;}
function errMsg(e){return `<p class="hint" style="grid-column:1/-1">Could not load: ${esc(e.message)}</p>`;}

function render(section){
  const box=document.getElementById(section+'-list');
  if(!box)return;
  const q=(document.querySelector(`[data-filter="${section}"]`)?.value||'').toLowerCase().trim();
  let items=DATA[section];
  if(section==='dub') items=items.filter(i=>!q||i.title.toLowerCase().includes(q)||i.desc?.toLowerCase().includes(q));
  else items=items.filter(m=>!q||norm(title(m)).includes(norm(q)));
  if(section==='airing') box.innerHTML=items.map(m=>mediaCard(m,
    m.nextAiringEpisode?`<div class="countdown">Ep ${m.nextAiringEpisode.episode-1} aired · Ep ${m.nextAiringEpisode.episode} ${countdown(m.nextAiringEpisode.airingAt)}</div>`:'')).join('')||emptyMsg('No airing anime match your search.');
  else if(section==='next') box.innerHTML=items.map(a=>mediaCard(a.media,
    `<div class="countdown">Episode ${a.episode} · ${countdown(a.airingAt)}<br><span class="meta">${new Date(a.airingAt*1000).toLocaleString()}</span></div>`)).join('')||emptyMsg('No upcoming episodes match your search.');
  else if(section==='upcoming') box.innerHTML=items.map(m=>mediaCard(m,
    `<div class="countdown">Premieres: ${dateOf(m.startDate)} ${countdown(startTs(m.startDate))}</div>`)).join('')||emptyMsg('No upcoming anime match your search.');
  else if(section==='seasons') box.innerHTML=items.map(s=>`<article class="card">
      <img class="cover" src="${esc(s.node.coverImage?.large)}" alt="" onerror="this.style.opacity=0">
      <div class="body"><h4>${esc(title(s.node))}</h4>
        <div class="meta">Sequel to ${esc(s.base)}</div>
        <span class="badge ${s.node.status==='RELEASING'?'airing':'upcoming'}">${s.node.status==='RELEASING'?'Airing now':'Upcoming season'}</span>
        <div class="countdown">${s.node.status==='NOT_YET_RELEASED'?`Expected: ${dateOf(s.node.startDate)} ${countdown(startTs(s.node.startDate))}`:'Currently airing'}</div>
      </div></article>`).join('')||emptyMsg('No new seasons match your search.');
  else if(section==='dub') box.innerHTML=items.map(i=>`<a class="news-card" href="${esc(i.link)}" target="_blank" rel="noopener">
      <div class="date">${esc(i.date||'')}</div><h4>${esc(i.title)}</h4>
      ${i.desc?`<div class="meta">${esc(i.desc.slice(0,150))}</div>`:''}</a>`).join('')||emptyMsg('No dub headlines match your search.');
}

async function loadAiring(){
  const q=`query($page:Int!){Page(page:$page,perPage:50){media(type:ANIME,status:RELEASING,sort:POPULARITY_DESC,isAdult:false){${META}}}}`;
  try{
    const a=await gqlPages(q,{},3);
    const k=await kitsuFetch('current');
    DATA.airing=mergeSources(a,k);
    document.getElementById('airing-count').textContent=DATA.airing.length+' shows';
    render('airing');
  }catch(e){document.getElementById('airing-list').innerHTML=errMsg(e);}
}
async function loadUpcoming(){
  const q=`query($page:Int!){Page(page:$page,perPage:50){media(type:ANIME,status:NOT_YET_RELEASED,sort:POPULARITY_DESC,isAdult:false){${META}}}}`;
  try{
    const a=await gqlPages(q,{},3);
    const k=await kitsuFetch('upcoming');
    DATA.upcoming=mergeSources(a,k);
    DATA.upcoming.sort((x,y)=>(dateNum(x.startDate)||9e15)-(dateNum(y.startDate)||9e15));
    document.getElementById('upcoming-count').textContent=DATA.upcoming.length+' announced';
    render('upcoming');
  }catch(e){document.getElementById('upcoming-list').innerHTML=errMsg(e);}
}
async function loadNext(){
  const now=Math.floor(Date.now()/1000),end=now+7*86400;
  const q=`query($now:Int!,$end:Int!,$page:Int!){Page(page:$page,perPage:50){airingSchedules(airingAt_greater:$now,airingAt_lesser:$end,sort:TIME){airingAt episode media{${META}}}}}`;
  try{
    const rows=await gqlPages(q,{now,end},3);
    DATA.next=dedupe(rows,r=>String(r.media?.id||title(r.media)));
    document.getElementById('next-count').textContent=DATA.next.length+' episodes in 7 days';
    render('next');
  }catch(e){document.getElementById('next-list').innerHTML=errMsg(e);}
}
async function loadSeasons(){
  const q=`query($page:Int!){Page(page:$page,perPage:50){media(type:ANIME,status:RELEASING,sort:POPULARITY_DESC,isAdult:false){
    id title{romaji english} coverImage{large} format relations{edges{relationType node{${META}}}}}}}`;
  try{
    const list=await gqlPages(q,{},2);
    const seasons=[];
    for(const m of list)for(const e of m.relations?.edges||[]){
      if(e.relationType==='SEQUEL'&&['NOT_YET_RELEASED','RELEASING'].includes(e.node?.status)&&e.node?.format==='TV')
        seasons.push({base:title(m),node:e.node});
    }
    DATA.seasons=dedupe(seasons,s=>String(s.node.id));
    DATA.seasons.sort((a,b)=>(dateNum(a.node.startDate)||9e15)-(dateNum(b.node.startDate)||9e15));
    document.getElementById('seasons-count').textContent=DATA.seasons.length+' sequels';
    render('seasons');
  }catch(e){document.getElementById('seasons-list').innerHTML=errMsg(e);}
}
async function loadDub(){
  try{
    const r=await fetch('/api/dub-news',{cache:'no-store'});
    if(!r.ok)throw new Error('server '+r.status);
    const d=await r.json();
    DATA.dub=d.items||[];
    render('dub');
  }catch(e){
    document.getElementById('dub-list').innerHTML=`<p class="hint">Dub headlines could not load: ${esc(e.message)}. The server function only works on the hosted Vercel site — use the ANN button above locally.</p>`;
  }
}

function renderTracked(){
  const box=document.getElementById('tracked-list');
  if(!tracked.length){box.innerHTML='<p class="hint">No anime tracked yet. Use the search above.</p>';return;}
  box.innerHTML=tracked.map(m=>mediaCard(m,
    `<div class="meta">Tracked ${m.watchedEpisode?'· at episode '+m.watchedEpisode:''}</div>
     <div class="row-actions"><button class="btn small" data-ep="${m.id}">+ Episode watched</button>
     <button class="btn small ghost" data-del="${m.id}">Remove</button></div>`)).join('');
}
async function searchAnime(){
  const s=document.getElementById('search').value.trim();if(!s)return toast('Type an anime name');
  const box=document.getElementById('search-results');box.innerHTML='<p class="hint">Searching...</p>';
  try{
    const q=`query($s:String){Page(page:1,perPage:10){media(search:$s,type:ANIME,sort:SEARCH_MATCH){${META}}}}`;
    const list=(await gql(q,{s})).Page.media;
    box.innerHTML=list.map(m=>`<article class="card"><img class="cover" src="${esc(m.coverImage?.large)}" alt="">
      <div class="body"><h4>${esc(title(m))}</h4><div class="meta">${esc(m.format||'')} ${m.seasonYear||''} · ${m.episodes?m.episodes+' episodes':'TBA'}</div>
      <div class="row-actions"><button class="btn small primary" data-add="${m.id}">Track</button></div></div></article>`).join('')||'<p class="hint">No results.</p>';
  }catch(e){box.innerHTML=errMsg(e);}
}
function exportList(){
  if(!tracked.length)return toast('Nothing to export');
  const blob=new Blob([JSON.stringify({app:'AnimeNews',version:1,exportedAt:new Date().toISOString(),anime:tracked},null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='animenews-watchlist.json';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Exported '+tracked.length+' anime');
}
async function importList(file){
  if(!file)return;
  try{const d=JSON.parse(await file.text());const arr=Array.isArray(d)?d:(d.anime||[]);if(!Array.isArray(arr))throw new Error('Invalid file');
    let n=0;for(const m of arr){if(m?.id&&!tracked.some(x=>x.id===m.id)){tracked.push(m);n++;}}
    save(LS,tracked);renderTracked();toast('Imported '+n+' anime');
  }catch(e){toast('Import failed: '+e.message);}
}
function toast(msg){const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.remove('show'),3000);}
function switchTab(name){
  document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));
  document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active',p.id==='tab-'+name));
}
function refreshAll(){loadAiring();loadNext();loadUpcoming();loadSeasons();loadDub();renderTracked();}

document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab)));
document.querySelectorAll('[data-filter]').forEach(i=>i.addEventListener('input',()=>render(i.dataset.filter)));
document.getElementById('btn-refresh').addEventListener('click',()=>{refreshAll();toast('Refreshing news...');});
document.getElementById('btn-search').addEventListener('click',searchAnime);
document.getElementById('search').addEventListener('keydown',e=>{if(e.key==='Enter')searchAnime();});
document.getElementById('btn-export').addEventListener('click',exportList);
document.getElementById('btn-import').addEventListener('click',()=>document.getElementById('file-import').click());
document.getElementById('file-import').addEventListener('change',e=>{importList(e.target.files[0]);e.target.value='';});
document.getElementById('search-results').addEventListener('click',e=>{
  const b=e.target.closest('button[data-add]');if(!b)return;const id=Number(b.dataset.add);
  if(tracked.some(x=>x.id===id))return toast('Already tracked');
  const btn=b.closest('.card');const m={id,title:{english:btn.querySelector('h4').textContent},coverImage:{large:btn.querySelector('img')?.src}};
  tracked.unshift(m);save(LS,tracked);renderTracked();toast('Added to watchlist');
});
document.getElementById('tracked-list').addEventListener('click',e=>{
  const add=e.target.closest('button[data-ep]'),del=e.target.closest('button[data-del]');
  if(del){tracked=tracked.filter(x=>x.id!==Number(del.dataset.del));save(LS,tracked);renderTracked();return;}
  if(add){const m=tracked.find(x=>x.id===Number(add.dataset.ep));if(m){m.watchedEpisode=(m.watchedEpisode||0)+1;save(LS,tracked);renderTracked();toast('Episode counted');}}
});
let dp=null,ib=document.getElementById('btn-install');
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();dp=e;ib.classList.remove('hidden');});
ib.addEventListener('click',async()=>{if(!dp)return;dp.prompt();await dp.userChoice;dp=null;ib.classList.add('hidden');});
window.addEventListener('appinstalled',()=>ib.classList.add('hidden'));
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

refreshAll();
