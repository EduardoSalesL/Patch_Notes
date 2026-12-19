(() => {
  const $=id=>document.getElementById(id);
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const fmt=x=>x==null?'—':x.toLocaleString('pt-BR',{maximumFractionDigits:4});
  const field=(label,n,patch)=>`<div><dt>${label}</dt><dd>${fmt(n)}${patch==null?'':` <b>→ ${fmt(patch)}</b>`}</dd></div>`;
  function card(p){
    const code=encodeURIComponent(p.code), aura=p.awakening;
    const text=!aura?'Transformação por Ougi':aura.free?'R1 livre · sem limite':aura.auras.map(a=>a.cost).join(' / ')+' pts · '+aura.auras[0].duration+' s';
    return `<article class="lab-profile">
    <div class="lab-profile-head"><img loading="lazy" src="${esc(p.portrait)}" width="76" height="76" alt=""><div><h2>${esc(p.name)}</h2><small>${p.code} · ID ${p.id} · ${esc(p.form)}</small></div></div>
    <dl class="lab-stats">${field('Ataque ×',p.strength)}${field('Defesa ×',p.defense,p.defense_patch)}${field('Corrida',p.speed)}${field('Chakra ×',p.chakra)}${field('Item ×',p.item,p.item_patch)}${field('Ougis',p.ougi_count)}</dl>
    <a class="lab-aura-line" href="awakening.html?personagem=${code}"><span>Awakening</span><b>${text} ›</b></a>
    <div class="lab-profile-links">
    <a href="atributos-personagens.html?personagem=${code}">Atributos</a>
    <a href="ougi.html?personagem=${code}">Ougi</a>
    ${p.moveset?`<a href="moveset.html?personagem=${code}">Moveset</a>`:'<span title="Moveset pendente">Moveset —</span>'}
    <a href="index.html?personagem=${code}#personagens">Patch</a>
    <a href="relatorios.html?personagem=${code}#kawarimi">Kawarimi</a></div></article>`;
  }
  fetch('data/personagens.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(data=>{
    const rows=data.records.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
    const search=$('roster-search'),form=$('roster-form'),aura=$('roster-aura');
    search.value=new URLSearchParams(location.search).get('personagem')||'';
    function render(){
      const q=norm(search.value.trim()),cost=aura.value;
      const exact=rows.some(p=>norm(p.code)===q);
      const found=rows.filter(p=>
        (!q||(exact?norm(p.code)===q:/^\d+$/.test(q)?p.id===Number(q):norm(p.name+' '+p.code).includes(q)))&&
        (!form.value||(form.value==='Base'?p.form==='Base':p.form!=='Base'))&&
        (!cost||(cost==='none'?!p.awakening:cost==='free'?p.awakening?.free:p.awakening?.auras.some(a=>a.cost===Number(cost)))));
      $('roster-count').textContent=found.length+' de '+rows.length+' perfis';
      $('roster-results').innerHTML=found.map(card).join('')||'<p>Nenhum resultado. Revise os filtros.</p>';
    }
    search.oninput=render;form.onchange=render;aura.onchange=render;render();
  }).catch(e=>{console.error(e);$('roster-count').textContent='Erro ao carregar os perfis. Recarregue a página.'});
})();
