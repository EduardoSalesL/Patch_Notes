const $ = selector => document.querySelector(selector);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = t => t.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
let codes;
const match = (p,q) => codes.has(q) ? norm(p.code)===q : !q || (/^\d+$/.test(q) ? p.id===Number(q) : norm(p.name+' '+p.code).includes(q));
const paths = {
  flame:'M13 2c1 6-6 6-4 12-2-1-3-3-3-5-6 8 0 13 6 13 7 0 12-8 4-15 1 4-1 5-1 5 1-5-2-10-2-10Z M12 21c-2-1-3-3 0-6 0 2 4 3 0 6Z',
  swap:'m4 8 4-4M4 8l4 4M4 8h11a5 5 0 0 1 5 5m0 3-4 4m4-4-4-4m4 4H9a5 5 0 0 1-5-5',
  burst:'M13 2 4 14h7l-1 8 10-13h-8l1-7Z',
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6L12 2Zm-4 9 3 3 5-5',
  map:'M3 6 9 3l6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15',
  pulse:'M2 12h5l3-9 4 18 3-9h5',
  gauge:'M3 18a10 10 0 1 1 18 0ZM12 15l5-6M6 13h1m4-6h1'
};
const icon = key => `<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[key]}"/></svg>`;
const avatar = p => `<img class="avatar" src="${esc(p.portrait)}" loading="lazy" width="48" height="48" alt="">`;
const profileUrl = code => 'index.html?personagem='+encodeURIComponent(code)+'#personagens';
const shift = (a,b) => `<span class="previous">${esc(a)}</span> <span class="arrow">→</span> <strong>${esc(b)}</strong>`;
const row = (title,summary,more,svg='',open=false) => `<details class="entry" ${open?'open':''}>
  <summary>${svg}<span><strong>${esc(title)}</strong><span class="brief">${esc(summary)}</span></span></summary>
  <div class="extended">${more}</div></details>`;
const changes = p => `<details class="fighter entry"><summary>${avatar(p)}<span><strong>${esc(p.name)}</strong><span class="brief">${p.code} · ID ${p.id} · ${p.changes.length} ${p.changes.length===1?'mudança':'mudanças'} em relação ao original</span></span></summary>
  <div class="change-list">${p.changes.map(ch=>`<div><h3>${esc(ch.label)}</h3>${shift(ch.before,ch.after)}
  ${ch.note?`<p>${esc(ch.note)}</p>`:''}</div>`).join('')}
  ${p.changes.length?`<small>${esc(p.changes[0].status)}</small><br>`:''}
  <a href="moveset.html?personagem=${p.code}">Ver no Moveset, golpe por golpe →</a><br><a href="personagens.html?personagem=${p.code}">Abrir ficha de ${esc(p.name)} →</a></div></details>`;
function render(data) {
  const {patch,characters,items,pending,general,updates,costs}=data;
  // Do mais novo para o mais antigo; 26 reúne o que entrou de 20 a 26/12.
  const days=Object.keys(updates).sort((a,b)=>b-a), dayName=day=>day==='26'?'20 a 26':day;
  const feed=$('#feed');
  const lookup=$('#lookup');
  const people=characters.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  codes=new Set(people.map(p=>norm(p.code)));
  function suggest(){
    const q=norm(lookup.value);
    const list=q ? people.filter(p=>match(p,q)) : ['NRW','HNW','ZBZ','ANK'].map(c=>people.find(p=>p.code===c));
    $('#suggestions').innerHTML=list.map(p=>`<a class="suggestion" href="${profileUrl(p.code)}">${avatar(p)}<span>${esc(p.name)}</span><small>${p.code}</small></a>`).join('') || '<p>Nenhum personagem encontrado.</p>';
  }
  lookup.oninput=suggest;
  lookup.onkeydown=e=>{if(e.key==='Enter')$('#suggestions a')?.click()};
  suggest();
  const source=patch.source;
  $('#source').innerHTML=`<p>${source.commands.toLocaleString('pt-BR')} comandos em ${source.deliveries} entregas<br>SLPS-25837 · CRC ${patch.crc}</p><details><summary>Versões do PNACH</summary>${[...patch.history,source].map(v=>`<p>${v.day}/12 · ${v.commit.slice(0,7)} · ${v.commands.toLocaleString('pt-BR')} comandos<br>SHA-256 (LF) <code>${v.sha256}</code></p>`).join('')}</details>`;
  function route(scroll){
    const key=location.hash.slice(1);
    const active=['geral','personagens','itens','construcao'].includes(key)?key:'novidades';
    document.querySelectorAll('.chapters a').forEach(a=>{
      if(a.hash==='#'+active)a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    });
    if(active==='novidades'){
      const d=updates[key]?key:days[0];
      feed.innerHTML=`<div class="feed-head"><h2>Últimas mudanças</h2>
        <nav class="dates" aria-label="Data das alterações">${days.map(day=>`<a href="#${day}" ${day===d?'aria-current="date"':''}>${dayName(day)} dez</a>`).join('')}</nav></div>
        <div class="entries">${updates[d].map(([type,title,text,bullets,url,label])=>{
          const lines=bullets.length?`<ul>${bullets.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'';
          const table=type==='gauge'?`<h3>Custo anterior → custo em ${dayName(d)}/12 (pts)</h3>${costs[d].map(c=>`<a href="${profileUrl(c.code)}" class="cost"><span>${esc(c.name)}</span><span>${shift(c.before,c.after)}</span></a>`).join('')}`:'';
          return row(title,text,lines+table+(url?`<a href="${url}">${esc(label)} →</a>`:''),icon(type));
        }).join('')}</div>`;
    }
    if(active==='geral'){
      feed.innerHTML='<div class="feed-head"><h2>Regra geral</h2><span>'+patch.date.split('-').reverse().join('/')+'</span></div><div class="entries">'+general.map(x=>row(x.title,x.after,`<p><strong>Antes</strong> · ${esc(x.before)}</p><small>${esc(x.status)}</small>`)).join('')+
        days.map(d=>row('Novidades de '+dayName(d)+'/12','Golpes, habilidades e ajustes de custo por personagem.',`<a href="#${d}">Abrir a revisão de ${dayName(d)}/12 →</a>`)).join('')+'</div>';
    }
    if(active==='personagens'){
      feed.innerHTML='<div class="feed-head"><h2>Personagens</h2><span id="n"></span></div><input id="hero-search" type="search" placeholder="Buscar por nome, código ou ID" aria-label="Filtrar alterações por personagem"><div id="fighters" class="entries"></div>';
      const box=$('#hero-search');
      box.value=new URLSearchParams(location.search).get('personagem')||'';
      function filter(){
        const found=people.filter(p=>match(p,norm(box.value)));
        $('#n').textContent=found.length+' de '+people.length;
        $('#fighters').innerHTML=found.map(changes).join('')||'<p>Nenhum resultado. Tente outro nome ou código.</p>';
        if(found.length===1)$('#fighters details').open=true;
      }
      box.oninput=()=>{const u=new URL(location.href);if(box.value)u.searchParams.set('personagem',box.value);else u.searchParams.delete('personagem');history.replaceState(null,'',u);filter()};
      filter();
    }
    if(active==='itens')feed.innerHTML='<div class="feed-head"><h2>Itens</h2></div>'+items.map(x=>row(x.name,x.effect,`<h3>${esc(x.attribute)}</h3>${shift(x.before,x.after)}<p>${esc(x.status)}</p><a href="itens.html">Consultar itens e efeitos →</a>`,avatar(x),true)).join('');
    if(active==='construcao')feed.innerHTML='<div class="feed-head"><h2>Pendências</h2></div>'+pending.map(x=>row(x.title,x.detail,esc(x.status))).join('');
    if(scroll) $('.chapter-bar').scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange',()=>{if(!['#top','#conteudo'].includes(location.hash))route(!!location.hash)});
  route(!!location.hash && location.hash!=='#top' && location.hash!=='#conteudo');
}
fetch('data/patch-notes-01.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(render).catch(e=>{
  console.error(e); $('#feed').textContent='Não foi possível abrir as notas. Recarregue a página.';
});
