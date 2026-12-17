(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = x => String(x ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const norm = x => String(x ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");
  const fmt = x => x===null||x===undefined?"—":Number(x).toLocaleString("pt-BR",{maximumFractionDigits:4});
  const field = (k,v) => "<div><dt>"+esc(k)+"</dt><dd>"+esc(v)+"</dd></div>";
  const card = p => {
    const aura=p.awakening;
    const text=aura?(aura.free?"R1 livre · sem fim":aura.auras.map(a=>a.cost+" pts · "+a.duration+" s").join(" / ")):"Transformação via Ougi";
    const code=encodeURIComponent(p.code);
    const portrait=p.portrait?'<img src="'+esc(p.portrait)+'" alt="" loading="lazy">':esc(p.code);
    return '<article class="lab-profile"><div class="lab-profile-head"><div class="lab-avatar">'+portrait+'</div><div><h3>'+esc(p.name)+'</h3><div class="lab-profile-meta">'+esc(p.code)+' · ID '+p.id+' · '+esc(p.form)+'</div></div></div>'+
      '<dl class="lab-stats">'+field("Ataque ×",fmt(p.strength))+field("Defesa ×",fmt(p.defense)+(p.defense_patch!==null?" → "+fmt(p.defense_patch):""))+field("Corrida",fmt(p.speed))+field("Chakra ×",fmt(p.chakra))+field("ITEM ×",fmt(p.item)+(p.item_patch!==null?" → "+fmt(p.item_patch):""))+field("Ougis",p.ougi_count)+'</dl>'+
      '<div class="lab-aura-line"><strong>Awakening</strong><br>'+esc(text)+'</div><div class="lab-profile-links"><a href="atributos-personagens.html?personagem='+code+'">Atributos</a><a href="awakening.html?personagem='+code+'">Awakening</a><a href="ougi.html?personagem='+code+'">Ougi</a>'+(p.moveset?'<a href="moveset.html?personagem='+code+'">Moveset</a>':'<span class="lab-unavailable">Moveset pendente</span>')+'<a href="index.html?personagem='+code+'#personagens">Patch</a></div></article>';
  };
  fetch("data/personagens.json").then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(data=>{
    const rows=data.records.slice().sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
    const render=()=>{
      const q=norm($("roster-search").value.trim()), form=$("roster-form").value, aura=$("roster-aura").value;
      const selected=rows.filter(p=>(!q||norm([p.name,p.code,p.id].join(" ")).includes(q))&&(!form||(form==="Base"?p.form==="Base":p.form!=="Base"))&&(!aura||(aura==="none"?!p.awakening:aura==="free"?p.awakening?.free:!p.awakening?.free&&p.awakening?.capacity===Number(aura))));
      $("roster-count").textContent=selected.length+" de "+rows.length+" perfis";
      $("roster-results").innerHTML=selected.length?selected.map(card).join(""):'<p class="lab-muted">Nenhum perfil corresponde à busca.</p>';
    };
    ["roster-search","roster-form","roster-aura"].forEach(id=>$(id).addEventListener(id==="roster-search"?"input":"change",render));render();
  }).catch(()=>{$("roster-count").textContent="Catálogo indisponível";$("roster-results").textContent="Não foi possível carregar os perfis. Recarregue a página."});
})();