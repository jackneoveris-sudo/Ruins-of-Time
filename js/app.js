(function(){
'use strict';
var E=[],BY={},CATS=[],CATBY={},AL=new Map(),RX=null,cur=null,st=null;
var main=document.getElementById('main'),rail=document.getElementById('rail'),q=document.getElementById('q');
var START=['tellus-arcane','the-before-world','britain','artifice-engraving','the-hierarchy-of-sins','the-high-ace','the-spire-system','prime-historical-time-line'];

function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function rxEsc(s){return s.replace(/[.*+?^${}()|[\]\\\/-]/g,'\\$&')}
function link(id,label,cls){return '<a href="#'+id+'" data-go="'+id+'"'+(cls?' class="'+cls+'"':'')+'>'+label+'</a>'}

/* ---------- data ---------- */
function init(data){
  CATS=data[0].cats;E=data.slice(1);
  CATS.forEach(function(c){c.items=[];CATBY[c.id]=c});
  E.forEach(function(e){BY[e.id]=e;CATBY[e.c].items.push(e)});
  var alts=[];
  E.forEach(function(e){(e.al||[]).forEach(function(a){
    var cs=a.charAt(0)==='=',t=cs?a.slice(1):a,k=t.toLowerCase(),o=AL.get(k);
    if(!o){o={id:e.id,cs:cs?[t]:null};AL.set(k,o);alts.push(t)}
    else if(o.id===e.id){if(!cs)o.cs=null;else if(o.cs)o.cs.push(t)}
  })});
  alts.sort(function(a,b){return b.length-a.length});
  RX=new RegExp('(^|[^A-Za-z0-9])('+alts.map(rxEsc).join('|')+')(s|\'s|’s)?(?![A-Za-z0-9])','gi');
  buildRail();route();
}
function csOk(o,w){if(!o.cs)return true;for(var i=0;i<o.cs.length;i++){var a=o.cs[i];if(w===a||(a.indexOf('The ')===0&&w==='the '+a.slice(4)))return true}return false}

/* ---------- text rendering ---------- */
function linkify(t,ctx){
  if(!ctx||!RX)return esc(t);
  var out='',last=0,m;RX.lastIndex=0;
  while((m=RX.exec(t))){
    var st=m.index+m[1].length,w=m[2],suf=m[3]||'',o=AL.get(w.toLowerCase());
    if(!o||!csOk(o,w)){RX.lastIndex=st+1;continue}
    if(o.id===ctx.id||ctx.seen[o.id]){RX.lastIndex=st+w.length;continue}
    ctx.seen[o.id]=1;
    out+=esc(t.slice(last,st))+'<a class="wl" href="#'+o.id+'" data-go="'+o.id+'" title="'+esc(BY[o.id].t)+'">'+esc(w+suf)+'</a>';
    last=st+w.length+suf.length;RX.lastIndex=last;
  }
  return out+esc(t.slice(last));
}
function inline(t,ctx,lead){
  var html='';
  if(lead&&t.indexOf('**')!==0){
    var m=/^([A-Z0-9][^:.!?*]{1,52}):\s+(?=\S)/.exec(t);
    if(m&&m[1].split(' ').length<=8){html='<strong>'+linkify(m[1],ctx)+':</strong> ';t=t.slice(m[0].length)}
  }
  var parts=t.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/);
  for(var i=0;i<parts.length;i++){
    var p=parts[i];if(!p)continue;
    if(p.length>4&&p.slice(0,2)==='**'&&p.slice(-2)==='**')html+='<strong>'+linkify(p.slice(2,-2),ctx)+'</strong>';
    else if(p.length>2&&p.charAt(0)==='*'&&p.slice(-1)==='*'&&p.charAt(1)!=='*')html+='<em>'+linkify(p.slice(1,-1),ctx)+'</em>';
    else html+=linkify(p.replace(/\*\*/g,''),ctx);
  }
  return html;
}
function blocksHtml(e){
  var ctx={id:e.id,seen:{}},h='',heads=[];
  e.b.forEach(function(b){
    var k=b[0],i;
    if(k==='p')h+='<p>'+inline(b[1],ctx,true)+'</p>';
    else if(k==='h'){
      if(b[1]<=3){ctx.seen={};heads.push(b[2]);h+='<h2 id="sec'+heads.length+'">'+esc(b[2])+'</h2>'}
      else h+='<h3>'+esc(b[2])+'</h3>';
    }
    else if(k==='ul'||k==='ol'){
      h+='<'+k+'>';
      b[1].forEach(function(it){var s=typeof it==='string';h+='<li'+(s?'':' class="sub"')+'>'+inline(s?it:it[0],ctx,true)+'</li>'});
      h+='</'+k+'>';
    }
    else if(k==='kv'){
      h+='<div class="kv">';
      b[1].forEach(function(l){
        if(!l){h+='<div class="gap"></div>';return}
        var m=/^(\*\*)?([^:*]{1,40}):(\*\*)?\s*(.*)$/.exec(l);
        h+=m&&m[4]?'<div><b>'+esc(m[2])+':</b> '+inline(m[4],ctx)+'</div>':'<div>'+inline(l,ctx)+'</div>';
      });
      h+='</div>';
    }
    else if(k==='sub'){
      h+='<div class="subs">';
      b[1].forEach(function(g){
        h+='<section>'+(g[0]?'<h4>'+linkify(g[0],{id:e.id,seen:{}})+'</h4>':'')+'<ul>';
        g[1].forEach(function(s){var m=/^(.*?)\s*\((\w\w)\)$/.exec(s);h+='<li>'+(m?esc(m[1])+' <i>'+m[2]+'</i>':esc(s))+'</li>'});
        h+='</ul></section>';
      });
      h+='</div>';
    }
    else if(k==='tb'){
      h+='<div class="tbl"><table>'+(b[2]?'<caption>'+esc(b[2])+'</caption>':'');
      b[1].forEach(function(r,ri){h+='<tr>';r.forEach(function(c){var th=b[3]&&ri===0;h+=(th?'<th>':'<td>')+inline(c||'',th?null:ctx)+(th?'</th>':'</td>')});h+='</tr>'});
      h+='</table></div>';
    }
    else if(k==='co'){
      h+='<aside class="co '+b[1]+'"><div class="ct">'+esc(b[2])+'</div>';
      b[3].forEach(function(p){h+='<p>'+inline(p,ctx,true)+'</p>'});
      h+='</aside>';
    }
  });
  return {html:h,heads:heads};
}
function fig(im,title,cls){return '<figure'+(cls?' class="'+cls+'"':'')+'><img src="i/'+im[0]+'.jpg" width="'+im[1]+'" height="'+im[2]+'" loading="lazy" alt="Illustration: '+esc(title)+'"></figure>'}

/* ---------- views ---------- */
function setMain(html,wide,isHome){document.body.classList.toggle('is-home',!!isHome);main.innerHTML=isHome?html:'<div class="'+(wide?'wide':'col')+'">'+html+'</div>';window.scrollTo(0,0);var h=main.querySelector('h1');if(h&&document.activeElement!==q){h.setAttribute('tabindex','-1');try{h.focus({preventScroll:true})}catch(x){}}}
function rowsHtml(list,snips){
  return '<ul class="rows">'+list.map(function(e,i){
    return '<li><a href="#'+e.id+'" data-go="'+e.id+'"><b>'+esc(e.t)+'</b><em>'+esc(CATBY[e.c].name)+'</em><span>'+(snips&&snips[i]?snips[i]:esc(e.s||''))+'</span></a></li>'}).join('')+'</ul>';
}
function recent(){try{return JSON.parse(localStorage.getItem('rot-recent')||'[]').filter(function(i){return BY[i]})}catch(x){return[]}}
function remember(id){try{var r=recent().filter(function(i){return i!==id});r.unshift(id);localStorage.setItem('rot-recent',JSON.stringify(r.slice(0,8)))}catch(x){}}
/* Cover art for each category card on the landing page (image numbers in i/). */
var CAT_ART={world:'141',races:'001',cosmology:'035',history:'049',religion:'055',virtue:'065',sin:'075',artifice:'101',spire:'138',nukarii:'151',bestiary:'182',characters:'206',afterworld:'225',celestia:'145'};
var HERO_ART='030';
function imgCount(){var s={};E.forEach(function(e){(e.im||[]).forEach(function(x){s[x[0]]=1})});return Object.keys(s).length}
function home(){
  var h='<section class="hero"><img class="hero-bg" src="i/'+HERO_ART+'.jpg" alt="" fetchpriority="high"><div class="hero-in">';
  h+='<p class="eyebrow">The Tellus Arcane setting</p><h1>Ruins of Time</h1>';
  h+='<p class="tag">A world of sky-ships and dragon shards, warring spirits of Virtue and Lords of Sin, and a castle waiting at the end of time. Every page is cross-linked: follow the highlighted words wherever they lead.</p>';
  h+='<div class="cta">'+(BY['tellus-arcane']?'<a class="primary" href="#tellus-arcane" data-go="tellus-arcane">Begin with Tellus Arcane</a>':'')+'<a href="#all-topics" data-go="all-topics">Browse all topics</a><a href="play/">Run a campaign</a></div>';
  h+='<ul class="stats"><li><b>'+E.length+'</b><span>Topics</span></li><li><b>'+CATS.length+'</b><span>Sections</span></li><li><b>'+imgCount()+'</b><span>Illustrations</span></li></ul>';
  h+='</div></section>';
  var r=recent();
  if(r.length)h+='<section class="home-sec"><div class="sec-head"><h2>Continue reading</h2></div><div class="chips">'+r.map(function(i){return link(i,esc(BY[i].t))}).join('')+'</div></section>';
  h+='<section class="home-sec"><div class="sec-head"><h2>Where to begin</h2><p>Eight doors into the setting.</p></div><div class="feat">'+START.filter(function(i){return BY[i]}).map(function(i){
    var e=BY[i],im=e.im&&e.im[0];
    return '<a href="#'+i+'" data-go="'+i+'">'+(im?'<img src="i/'+im[0]+'.jpg" alt="" loading="lazy">':'<div class="ph"></div>')+'<div><b>'+esc(e.t)+'</b><span>'+esc(e.s||'')+'</span></div></a>';
  }).join('')+'</div></section>';
  h+='<section class="home-sec"><div class="sec-head"><h2>The library</h2>'+link('all-topics','All topics A to Z →')+'</div><div class="cats2">'+CATS.map(function(c){
    var art=CAT_ART[c.id];
    return '<a class="cat2" href="#cat-'+c.id+'" data-go="cat-'+c.id+'"><div class="art">'+(art?'<img src="i/'+art+'.jpg" alt="" loading="lazy">':'')+'</div><div class="txt"><b>'+esc(c.name)+'</b><span>'+esc(c.desc)+'</span><i>'+c.items.length+' topics</i></div></a>';
  }).join('')+'</div></section>';
  h+='<section class="home-sec"><div class="aibox"><div><h2>Take the setting to an AI assistant</h2><p>The whole setting as one plain-text file: every topic from the fifteen setting books, laid out for an AI to read. Upload it to Claude, ChatGPT, Gemini or another assistant, then ask questions, build characters or plan sessions.</p><p class="fine">Markdown, about 1.2 MB. It opens with a guide that tells the AI how to use it. It is long, so use an assistant that accepts large files.</p></div><a class="dl" href="ruins-of-time-archive.md" download>Download the archive</a></div></section>';
  h+='<footer class="foot"><span>Ruins of Time · a Tellus Arcane library</span><span><a href="https://github.com/jackneoveris-sudo/Ruins-of-Time">Source on GitHub</a></span></footer>';
  document.title='Ruins of Time Library';setMain(h,true,true);
}
function groupsOf(c){var gs=[],m={};c.items.forEach(function(e){var g=e.g||'';if(!m[g]){m[g]={name:g,items:[]};gs.push(m[g])}m[g].items.push(e)});return gs}
function catView(c){
  var h='<div class="crumb">'+link('','Library')+'</div><h1>'+esc(c.name)+'</h1><p class="lede">'+esc(c.desc)+'</p>';
  groupsOf(c).forEach(function(g){h+=(g.name?'<h2>'+esc(g.name)+'</h2>':'')+'<ul class="rows">'+g.items.map(function(e){return '<li><a href="#'+e.id+'" data-go="'+e.id+'"><b>'+esc(e.t)+'</b><span>'+esc(e.s||'')+'</span></a></li>'}).join('')+'</ul>'});
  document.title=c.name+' · Ruins of Time Library';setMain(h);
}
function allView(){
  var list=E.slice().sort(function(a,b){return a.t.replace(/^The /,'').localeCompare(b.t.replace(/^The /,''))}),h='<div class="crumb">'+link('','Library')+'</div><h1>All topics</h1><div class="az">',L='';
  list.forEach(function(e){var l=e.t.replace(/^The /,'').charAt(0).toUpperCase();if(l!==L){L=l;h+='<h2>'+l+'</h2>'}h+=link(e.id,esc(e.t))});
  document.title='All topics · Ruins of Time Library';setMain(h+'</div>',true);
}
function topic(e){
  var c=CATBY[e.c],r=blocksHtml(e),im=e.im||[],i=c.items.indexOf(e),pv=c.items[i-1],nx=c.items[i+1];
  var h='<article><div class="crumb">'+link('','Library')+'<span>›</span>'+link('cat-'+c.id,esc(c.name))+(e.g?'<span>›</span><span>'+esc(e.g)+'</span>':'')+'</div>';
  h+='<h1>'+esc(e.t)+'</h1><p class="meta">Source: '+esc(e.src)+'</p>';
  if(im.length)h+=fig(im[0],e.t,'lead');
  if(r.heads.length>=4)h+='<details class="toc"'+(r.heads.length>14?'':' open')+'><summary>On this page</summary><ol>'+r.heads.map(function(t,k){return '<li><button type="button" data-sec="sec'+(k+1)+'">'+esc(t)+'</button></li>'}).join('')+'</ol></details>';
  h+=r.html;
  if(im.length>1)h+='<div class="gallery">'+im.slice(1).map(function(x){return fig(x,e.t)}).join('')+'</div>';
  h+='</article><div class="after" id="refs" hidden><h2>Referenced by</h2><div class="chips" id="refchips"></div></div>';
  h+='<div class="after"><h2>'+esc(c.name)+'</h2><div class="pn">'+(pv?'<a href="#'+pv.id+'" data-go="'+pv.id+'"><small>Previous</small>'+esc(pv.t)+'</a>':'<span></span>')+(nx?'<a class="next" href="#'+nx.id+'" data-go="'+nx.id+'"><small>Next</small>'+esc(nx.t)+'</a>':'')+'</div></div>';
  document.title=e.t+' · Ruins of Time Library';setMain(h);remember(e.id);
  setTimeout(function(){if(cur===e.id)backlinks(e)},60);
}
function flat(e){
  if(e._x)return e._x;var o=[];
  e.b.forEach(function(b){var k=b[0];
    if(k==='p')o.push(b[1]);else if(k==='h')o.push(b[2]);
    else if(k==='ul'||k==='ol')b[1].forEach(function(i){o.push(typeof i==='string'?i:i[0])});
    else if(k==='kv')o.push(b[1].join(' · '));
    else if(k==='sub')b[1].forEach(function(g){o.push(g[0]+': '+g[1].join(', '))});
    else if(k==='tb'){if(b[2])o.push(b[2]);b[1].forEach(function(r){o.push(r.join(' · '))})}
    else if(k==='co')o.push(b[2]+': '+b[3].join(' '));
  });
  return e._x=o.join('\n').replace(/\*+/g,'');
}
function backlinks(e){
  if(!e.al||!e.al.length)return;
  var rx=new RegExp('(^|[^A-Za-z0-9])('+e.al.map(function(a){return rxEsc(a.replace(/^=/,''))}).sort(function(a,b){return b.length-a.length}).join('|')+')(?![A-Za-z0-9])','gi');
  var hits=[];
  E.forEach(function(o){if(o.id===e.id)return;var t=flat(o),m;rx.lastIndex=0;
    while((m=rx.exec(t))){var info=AL.get(m[2].toLowerCase());if(info&&info.id===e.id&&csOk(info,m[2])){hits.push(o);break}rx.lastIndex=m.index+m[1].length+1}});
  if(!hits.length||cur!==e.id)return;
  var box=document.getElementById('refs'),chips=document.getElementById('refchips');if(!box)return;
  var more=hits.length>40;
  chips.innerHTML=hits.slice(0,40).map(function(o){return link(o.id,esc(o.t))}).join('')+(more?'<span style="align-self:center;color:var(--muted)">and '+(hits.length-40)+' more</span>':'');
  box.hidden=false;
}
function flatL(e){return e._xl||(e._xl=flat(e).toLowerCase())}
var lastTerm=null;
function search(term){
  var t=term.trim().toLowerCase();
  if(t.length<2){if(cur==='?search'){lastTerm=null;route(true)}return}
  if(t===lastTerm&&cur==='?search')return;
  lastTerm=t;
  var a=[],b=[],sn=[];
  E.forEach(function(e){
    var tl=e.t.toLowerCase(),al=(e.al||[]).join('|').toLowerCase();
    if(tl===t)a.unshift(e);else if(tl.indexOf(t)===0)a.push(e);else if(tl.indexOf(t)>0||al.indexOf(t)>=0)b.push(e);
  });
  var top=a.concat(b),have={};top.forEach(function(e){have[e.id]=1});
  var body=[];
  for(var i=0;i<E.length&&body.length<60;i++){var e=E[i];if(have[e.id])continue;var p=flatL(e).indexOf(t);if(p>=0){var x=flat(e);body.push(e);var s=Math.max(0,p-60),seg=x.slice(s,p+t.length+90).replace(/\n/g,' ');var pp=p-s;sn.push((s?'…':'')+esc(seg.slice(0,pp))+'<mark>'+esc(seg.slice(pp,pp+t.length))+'</mark>'+esc(seg.slice(pp+t.length))+'…')}}
  var h='<h1>Search</h1><p class="meta">'+(top.length+body.length)+(body.length>=60?'+':'')+' results for “'+esc(term.trim())+'”</p>';
  if(top.length)h+='<h2>Topics</h2>'+rowsHtml(top.slice(0,40));
  if(body.length)h+='<h2>Mentioned in</h2>'+rowsHtml(body,sn);
  if(!top.length&&!body.length)h+='<p class="note">Nothing in the library matches that. Try a shorter word, or browse the contents.</p>';
  cur='?search';document.body.classList.remove('is-home');main.innerHTML='<div class="col">'+h+'</div>';if(window.scrollY>0)window.scrollTo(0,0);
}

/* ---------- contents rail ---------- */
function buildRail(){
  var h='<div class="top">'+link('','Home')+link('all-topics','A to Z')+'<a href="#" data-random="1">Random</a></div>';
  CATS.forEach(function(c){
    h+='<details data-cat="'+c.id+'"><summary>'+esc(c.name)+'<span>'+c.items.length+'</span></summary><div class="list">'+link('cat-'+c.id,'Overview');
    groupsOf(c).forEach(function(g){if(g.name)h+='<div class="grp">'+esc(g.name)+'</div>';g.items.forEach(function(e){h+=link(e.id,esc(e.t))})});
    h+='</div></details>';
  });
  rail.innerHTML=h;
}
function markRail(id,cat){
  var on=rail.querySelector('a.on');if(on)on.classList.remove('on');
  if(cat){var d=rail.querySelector('details[data-cat="'+cat+'"]');if(d)d.open=true}
  var a=rail.querySelector('a[data-go="'+id+'"]');
  if(a){a.classList.add('on');if(window.innerWidth>900&&!document.body.classList.contains('is-home')){var r=a.getBoundingClientRect();if(r.top<70||r.bottom>window.innerHeight-20)a.scrollIntoView({block:'center'})}}
}

/* ---------- routing ---------- */
function route(force){
  var id=hashId();
  if(!force&&id===cur)return;
  cur=id;document.body.classList.remove('open');document.getElementById('menuBtn').setAttribute('aria-expanded','false');
  if(!id){home();markRail('');return}
  if(id==='all-topics'){allView();markRail(id);return}
  if(id.indexOf('cat-')===0&&CATBY[id.slice(4)]){catView(CATBY[id.slice(4)]);markRail(id,id.slice(4));return}
  if(BY[id]){topic(BY[id]);markRail(id,BY[id].c);return}
  home();
}
function hashId(){try{return decodeURIComponent((location.hash||'').replace(/^#/,''))}catch(x){return ''}}
function go(id){
  q.value='';lastTerm=null;clearTimeout(st);
  if(hashId()!==id){try{location.hash=id}catch(x){}}
  setTimeout(function(){if(cur===id)return;if(hashId()===id)route();else show(id)},0);
}
function show(id){/* fallback when the host blocks hash changes */
  cur=id;document.body.classList.remove('open');
  if(!id)home();else if(id==='all-topics')allView();else if(id.indexOf('cat-')===0&&CATBY[id.slice(4)])catView(CATBY[id.slice(4)]);else if(BY[id])topic(BY[id]);else home();
  markRail(id,BY[id]?BY[id].c:(id.indexOf('cat-')===0?id.slice(4):null));
}
window.addEventListener('hashchange',function(){route()});
document.addEventListener('click',function(ev){
  var t=ev.target.closest?ev.target.closest('a[data-go],a[data-random],button[data-sec]'):null;if(!t)return;
  if(t.hasAttribute('data-sec')){var s=document.getElementById(t.getAttribute('data-sec'));if(s)s.scrollIntoView({behavior:'smooth',block:'start'});return}
  if(ev.metaKey||ev.ctrlKey||ev.shiftKey)return;
  ev.preventDefault();
  if(t.hasAttribute('data-random')){if(E.length)go(E[Math.floor(Math.random()*E.length)].id);return}
  go(t.getAttribute('data-go'));
});
document.getElementById('menuBtn').addEventListener('click',function(){var o=document.body.classList.toggle('open');this.setAttribute('aria-expanded',o?'true':'false')});
document.getElementById('scrim').addEventListener('click',function(){document.body.classList.remove('open')});
document.addEventListener('keydown',function(ev){if(ev.key==='Escape'){document.body.classList.remove('open');closeLb()}});

/* ---------- theme toggle ---------- */
var themeBtn=document.getElementById('themeBtn'),root=document.documentElement;
function isDark(){var t=root.getAttribute('data-theme');return t?t==='dark':!!(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)}
function syncTheme(){var d=isDark();themeBtn.setAttribute('aria-label',d?'Switch to light theme':'Switch to dark theme');var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=d?'#0a101d':'#14244a'}
themeBtn.addEventListener('click',function(){var t=isDark()?'light':'dark';root.setAttribute('data-theme',t);try{localStorage.setItem('rot-theme',t)}catch(x){}syncTheme()});
syncTheme();

/* ---------- image lightbox ---------- */
var lb=document.getElementById('lightbox'),lbImg=document.getElementById('lbImg'),lbFrom=null;
function openLb(img){lbFrom=img;lbImg.src=img.src;lbImg.alt=img.alt;lb.hidden=false;document.body.classList.add('lb-open');document.getElementById('lbClose').focus()}
function closeLb(){if(lb.hidden)return;lb.hidden=true;lbImg.removeAttribute('src');document.body.classList.remove('lb-open');if(lbFrom&&document.contains(lbFrom))lbFrom.focus({preventScroll:true});lbFrom=null}
main.addEventListener('click',function(ev){var img=ev.target.closest&&ev.target.closest('article figure img');if(img)openLb(img)});
lb.addEventListener('click',closeLb);
function runSearch(){clearTimeout(st);if(E.length)search(q.value)}
q.addEventListener('input',function(){clearTimeout(st);st=setTimeout(runSearch,300)});
q.addEventListener('search',runSearch);
q.addEventListener('keydown',function(ev){
  if(ev.key!=='Enter')return;
  ev.preventDefault();runSearch();   /* search the full text typed so far, never a stale shorter one */
  if(window.matchMedia&&window.matchMedia('(pointer:coarse)').matches)q.blur();
});

function load(){
  fetch('library.json').then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(init).catch(function(err){
    main.innerHTML='<div class="col"><h1>Ruins of Time</h1><p class="note">The library text did not load ('+esc(err.message)+'). Check your connection, then try again.</p><p><button class="btn" id="retry" type="button">Try again</button></p></div>';
    document.getElementById('retry').addEventListener('click',load);
  });
}
load();
})();
