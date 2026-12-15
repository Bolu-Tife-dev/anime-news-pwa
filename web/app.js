/* Anime News PWA - data from AniList GraphQL; dub news from ANN RSS via proxy */
const API = 'https://graphql.anilist.co';
const LS = 'animeNews.tracked.v1';
let tracked = load(LS, []);

function load(k, d){ try{ return JSON.parse(localStorage.getItem(k)) ?? d; }catch(e){ return d; } }
function save(k,v){ localStorage.setItem(k, JSON.stringify(v)); }
function esc(s){ return String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function title(m){ return m?.title?.english || m?.title?.romaji || m?.title?.native || 'Untitled'; }
function dateOf(m){ const d=m?.startDate; if(!d?.year) return 'TBA'; return `${String(d.month||1).padStart(2,'0')}/${String(d.day||1).padStart(2,'0')}/${d.year}`; }
function countdown(ts){
  if(!ts) return '';
  const diff=ts-Math.floor(Date.now()/1000);
  if(diff<=0) return 'Airing now / released';
  const d=Math.floor(diff/86400), h=Math.floor((diff%86400)/3600), m=Math.floor((diff%3600)/60);
  return d>0 ? `in ${d}d ${h}h` : `in ${h}h ${m}m`;
}

async function gql(q, vars={}){
  const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({query:q,variables:vars})});
  if(!r.ok) throw new Error('AniList '+r.status);
  const j=await r.json(); if(j.errors) throw new Error(j.errors[0].message); return j.data;
}

const META = `id title{romaji english native} coverImage{large} format status episodes seasonYear startDate{year month day} nextAiringEpisode{episode airingAt}`;

function mediaCard(m, extra=''){
  const st = m.status==='RELEASING'?'airing':(m.status==='NOT_YET_RELEASED'?'upcoming':'done');
  const label = m.status==='RELEASING'?'Airing now':(m.status==='NOT_YET_RELEASED'?'Upcoming':'Finished');
  return `<article class="card">
    <img class="cover" src="${esc(m.coverImage?.large)}" alt="" onerror="this.style.opacity=0">
    <div class="body"><h4>${esc(title(m))}</h4>
      <div class="meta">${esc(m.format||'')} ${m.seasonYear||''} · ${m.episodes?m.episodes+' episodes':'episodes TBA'}</div>
      <span class="badge ${st}">${label}</span>
      ${extra}
    </div></article>`;
}

async function loadAiring(){
  const box=document.getElementById('airing-list');
  const q=`query{Page(page:1,perPage:20){media(type:ANIME,status:RELEASING,sort:POPULARITY_DESC,isAdult:false){${META}}}}`;
  try{
    const list=(await gql(q)).Page.media;
    box.innerHTML=list.map(m=>mediaCard(m,
      m.nextAiringEpisode?`<div class="countdown">Ep ${m.nextAiringEpisode.episode-1} aired · Ep ${m.nextAiringEpisode.episode} ${countdown(m.nextAiringEpisode.airingAt)}</div>`:'')).join('')||emptyMsg();
    document.getElementById('airing-count').textContent=list.length+' shows';
  }catch(e){ box.innerHTML=errMsg(e); }
}

async function loadNext(){
  const box=document.getElementById('next-list');
  const now=Math.floor(Date.now()/1000), end=now+7*86400;
  const q=`query($now:Int!,$end:Int!){Page(page:1,perPage:30){airingSchedules(airingAt_greater:$now,airingAt_lesser:$end,sort:TIME){airingAt episode media{${META}}}}}`;
  try{
    const rows=(await gql(q,{now,end})).Page.airingSchedules;
    box.innerHTML=rows.map(a=>mediaCard(a.media,
      `<div class="countdown">Episode ${a.episode} · ${countdown(a.airingAt)}<br><span class="meta">${new Date(a.airingAt*1000).toLocaleString()}</span></div>`)).join('')||emptyMsg();
    document.getElementById('next-count').textContent=rows.length+' episodes in 7 days';
  }catch(e){ box.innerHTML=errMsg(e); }
}

async function loadUpcoming(){
  const box=document.getElementById('upcoming-list');
  const q=`query{Page(page:1,perPage:20){media(type:ANIME,status:NOT_YET_RELEASED,sort:POPULARITY_DESC,isAdult:false){${META}}}}`;
  try{
    const list=(await gql(q)).Page.media;
    list.sort((a,b)=>(dateNum(a.startDate)||9e15)-(dateNum(b.startDate)||9e15));
    box.innerHTML=list.map(m=>mediaCard(m,
      `<div class="countdown">Premieres: ${dateOf(m)} ${countdown(startTs(m.startDate))}</div>`)).join('')||emptyMsg();
    document.getElementById('upcoming-count').textContent=list.length+' announced';
  }catch(e){ box.innerHTML=errMsg(e); }
}

function dateNum(d){ return d?.year ? d.year*10000+(d.month||1)*100+(d.day||1) : 0; }
function startTs(d){ if(!d?.year) return 0; return Math.floor(Date.parse(`${d.year}-${String(d.month||1).padStart(2,'0')}-${String(d.day||1).padStart(2,'0')}T00:00:00Z`)/1000); }

async function loadSeasons(){
  const box=document.getElementById('seasons-list');
  const q=`query{Page(page:1,perPage:25){media(type:ANIME,status:RELEASING,sort:POPULARITY_DESC,isAdult:false){
    id title{romaji english} coverImage{large} format
    relations{edges{relationType node{${META}}}}
  }}}`;
  try{
    const list=(await gql(q)).Page.media;
    const seasons=[];
    for(const m of list){
      for(const e of m.relations?.edges||[]){
        if(e.relationType==='SEQUEL' && ['NOT_YET_RELEASED','RELEASING'].includes(e.node?.status) && e.node?.format==='TV'){
          seasons.push({base:title(m), node:e.node});
        }
      }
    }
    seasons.sort((a,b)=>(dateNum(a.node.startDate)||9e15)-(dateNum(b.node.startDate)||9e15));
    box.innerHTML=seasons.map(s=>`<article class="card">
      <img class="cover" src="${esc(s.node.coverImage?.large)}" alt="" onerror="this.style.opacity=0">
      <div class="body"><h4>${esc(title(s.node))}</h4>
        <div class="meta">Sequel to ${esc(s.base)}</div>
        <span class="badge ${s.node.status==='RELEASING'?'airing':'upcoming'}">${s.node.status==='RELEASING'?'Airing now':'Upcoming season'}</span>
        <div class="countdown">${s.node.status==='NOT_YET_RELEASED'?`Expected: ${dateOf(s.node)} ${countdown(startTs(s.node.startDate))}`:'Currently airing'}</div>
      </div></article>`).join('')||emptyMsg();
    document.getElementById('seasons-count').textContent=seasons.length+' sequels';
  }catch(e){ box.innerHTML=errMsg(e); }
}

async function loadDub(){
  const box=document.getElementById('dub-list');
  const target='https://www.animenewsnetwork.com/news/rss.xml';
  const proxies=[
    'https://api.allorigins.win/raw?url='+encodeURIComponent(target),
    'https://api.codetabs.com/v1/proxy?quest='+encodeURIComponent(target)
  ];
  for(const p of proxies){
    try{
      const r=await fetch(p,{signal:AbortSignal.timeout(8000)});
      if(!r.ok) continue;
      const text=await r.text();
      const doc=new DOMParser().parseFromString(text,'text/xml');
      const items=[...doc.querySelectorAll('item')].filter(i=>/dub|english cast|voice cast/i.test(i.querySelector('title')?.textContent||''));
      if(items.length){
        box.innerHTML=items.slice(0,12).map(i=>`<a class="news-card" href="${esc(i.querySelector('link')?.textContent)}" target="_blank" rel="noopener">
          <div class="date">${esc(i.querySelector('pubDate')?.textContent||'')}</div>
          <h4>${esc(i.querySelector('title')?.textContent||'')}</h4></a>`).join('');
        document.getElementById('dub-note').textContent='Headlines from Anime News Network (opens in a new tab).';
        return;
      }
    }catch(e){ /* try next proxy */ }
  }
  box.innerHTML='';
  document.getElementById('dub-note').textContent='Dub headlines could not be loaded in this browser. Use the "Open ANN news feed" button above for the latest dub announcements.';
}

function emptyMsg(){ return '<p class="hint" style="grid-column:1/-1">Nothing found right now.</p>'; }
function errMsg(e){ return `<p class="hint" style="grid-column:1/-1">Could not load: ${esc(e.message)}</p>`; }

function renderTracked(){
  const box=document.getElementById('tracked-list');
  if(!tracked.length){ box.innerHTML='<p class="hint">No anime tracked yet. Use the search above.</p>'; return; }
  box.innerHTML=tracked.map(m=>mediaCard(m,
    `<div class="meta">Tracked ${m.watchedEpisode?('· at episode '+m.watchedEpisode):''}</div>
     <div class="row-actions"><button class="btn small" data-ep="${m.id}" aria-label="Increase watched episode">+ Episode watched</button>
     <button class="btn small ghost" data-del="${m.id}">Remove</button></div>`)).join('');
}

async function searchAnime(){
  const s=document.getElementById('search').value.trim(); if(!s) return toast('Type an anime name');
  const box=document.getElementById('search-results');
  box.innerHTML='<p class="hint">Searching...</p>';
  try{
    const q=`query($s:String){Page(page:1,perPage:10){media(search:$s,type:ANIME,sort:SEARCH_MATCH){${META}}}}`;
    const list=(await gql(q,{s})).Page.media;
    box.innerHTML=list.map(m=>`<article class="card"><img class="cover" src="${esc(m.coverImage?.large)}" alt="">
      <div class="body"><h4>${esc(title(m))}</h4><div class="meta">${esc(m.format||'')} ${m.seasonYear||''} · ${m.episodes?m.episodes+' episodes':'TBA'}</div>
      <div class="row-actions"><button class="btn small primary" data-add="${m.id}">Track</button></div></div></article>`).join('')||'<p class="hint">No results.</p>';
  }catch(e){ box.innerHTML=errMsg(e); }
}

function exportList(){
  if(!tracked.length) return toast('Nothing to export');
  const blob=new Blob([JSON.stringify({app:'AnimeNews',version:1,exportedAt:new Date().toISOString(),anime:tracked},null,2)],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='animenews-watchlist.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  toast('Exported '+tracked.length+' anime');
}
async function importList(file){
  if(!file) return;
  try{
    const d=JSON.parse(await file.text()); const arr=Array.isArray(d)?d:(d.anime||[]);
    if(!Array.isArray(arr)) throw new Error('Invalid file');
    let n=0; for(const m of arr){ if(m?.id && !tracked.some(x=>x.id===m.id)){ tracked.push(m); n++; } }
    save(LS,tracked); renderTracked(); toast('Imported '+n+' anime');
  }catch(e){ toast('Import failed: '+e.message); }
}

function toast(msg){ const t=document.getElementById('toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(toast._t); toast._t=setTimeout(()=>t.classList.remove('show'),3000); }
function switchTab(name){
  document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));
  document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active',p.id==='tab-'+name));
}
function refreshAll(){ loadAiring(); loadNext(); loadUpcoming(); loadSeasons(); loadDub(); renderTracked(); }

document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab)));
document.getElementById('btn-refresh').addEventListener('click',()=>{ refreshAll(); toast('Refreshing news...'); });
document.getElementById('btn-search').addEventListener('click',searchAnime);
document.getElementById('search').addEventListener('keydown',e=>{ if(e.key==='Enter') searchAnime(); });
document.getElementById('btn-export').addEventListener('click',exportList);
document.getElementById('btn-import').addEventListener('click',()=>document.getElementById('file-import').click());
document.getElementById('file-import').addEventListener('change',e=>{ importList(e.target.files[0]); e.target.value=''; });
document.getElementById('search-results').addEventListener('click',e=>{
  const b=e.target.closest('button[data-add]'); if(!b) return;
  const id=Number(b.dataset.add);
  if(tracked.some(x=>x.id===id)) return toast('Already tracked');
  const btn=b.closest('.card'); const m={id, title:{english:btn.querySelector('h4').textContent}, coverImage:{large:btn.querySelector('img')?.src}};
  tracked.unshift(m); save(LS,tracked); renderTracked(); toast('Added to watchlist');
});
document.getElementById('tracked-list').addEventListener('click',e=>{
  const add=e.target.closest('button[data-ep]'), del=e.target.closest('button[data-del]');
  if(del){ tracked=tracked.filter(x=>x.id!==Number(del.dataset.del)); save(LS,tracked); renderTracked(); return; }
  if(add){ const m=tracked.find(x=>x.id===Number(add.dataset.ep)); if(m){ m.watchedEpisode=(m.watchedEpisode||0)+1; save(LS,tracked); renderTracked(); toast('Episode counted'); } }
});

let dp=null, ib=document.getElementById('btn-install');
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();dp=e;ib.classList.remove('hidden');});
ib.addEventListener('click',async()=>{ if(!dp)return; dp.prompt(); await dp.userChoice; dp=null; ib.classList.add('hidden'); });
window.addEventListener('appinstalled',()=>ib.classList.add('hidden'));
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});

refreshAll();
