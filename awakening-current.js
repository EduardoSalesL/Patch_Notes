(() => {
  "use strict";
  const $=id=>document.getElementById(id), host=$("current-awakening"), sel=$("profileSelect");
  const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt=x=>Number(x).toLocaleString("pt-BR",{maximumFractionDigits:4});
  const labels={"Damage":"Ataque","Defense":"Defesa","Speed":"Velocidade","Jump Height":"Altura do pulo","Atk Knockback":"Empurrão","Char Size":"Tamanho","Healing Multiplier":"Cura","Ckr. Charge Speed":"Recarga de Chakra","Def. Damage":"Dano na guarda","Atk Ckr Drain":"Dreno de Chakra rival"};
  let data=null;
  const render=()=>{
    if(!data||!sel.value)return;
    const p=data.profiles[sel.value];
    const title='<h2>Regra geral atual · 17/12/2026</h2>';
    if(!p){host.innerHTML=title+'<p>Esta transformação continua pelo Ougi e não possui barra de Awakening própria. Consulte os efeitos originais abaixo.</p>';return;}
    host.innerHTML=title+'<p>'+esc(p.status)+' · '+(p.free?"barra sempre cheia; R1 liga/desliga sem custo.":"barra máxima: <strong>"+p.capacity+" pts</strong> · R1 ativa no chão, com Taunt de 2,1 s.")+'</p>'+
      '<div class="lab-aura-grid">'+p.auras.map(a=>{
        const ticks=a.original_duration_ticks, base=ticks===4294967295?"Sem fim":ticks===null?"Não catalogada no snapshot":fmt(ticks/30)+" s ("+ticks+" atualizações)";
        const modifiers=Object.entries(a.multipliers).filter(([k,v])=>v!==null&&v!==(k==="Def. Damage"||k==="Atk Ckr Drain"?0:1)).map(([k,v])=>esc(labels[k]||k)+' '+(k==="Def. Damage"||k==="Atk Ckr Drain"?fmt(v):"×"+fmt(v))).join(" · ");
        return '<article class="lab-aura-box"><h3>'+esc(a.label)+' · E'+a.effect+'</h3><p><strong>'+(p.free?'Livre':a.cost+' pontos')+' · '+(a.duration===null?'sem fim':a.duration+' s')+'</strong></p><p>Registro original do efeito: '+esc(base)+'</p><p>'+ (modifiers||(Object.values(a.multipliers).every(x=>x===null)?"Multiplicadores ainda não catalogados neste snapshot.":"Sem multiplicadores diferentes da unidade nesses campos."))+'</p><p class="lab-muted">Multiplicadores estáticos do efeito; não representam dano efetivo medido.</p>'+
          (a.properties.length?'<ul class="lab-current-properties">'+a.properties.map(x=>'<li><strong>'+esc(x.name)+':</strong> '+esc(x.value)+'</li>').join("")+'</ul>':'<p class="lab-muted">Nenhuma propriedade adicional identificada no inventário de 17/12.</p>')+'</article>';
      }).join("")+'</div><div class="lab-aura-rules"><span>+1,5 pt / 1% HP causado</span><span>+3 pts / 1% HP recebido</span><span>+1 / +2 na guarda</span><span>+3 pts / Chakra gasto</span><span>Ougi: 50% ou 100%</span></div><p class="lab-muted">Não enche durante aura paga; kunai padrão não pontua; item pontua só para quem recebe; projétil de combo 0,25/0,5. Propriedades especiais lidas estaticamente, salvo testes descritos nas regras. <a class="lab-link" href="index.html#geral">Ver patch e estado →</a></p>';
  };
  sel.addEventListener("change",render);$("profileSearch").addEventListener("input",()=>{queueMicrotask(render)});document.addEventListener("lab-awakening-ready",render);
  fetch("data/awakening-current.json").then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(x=>{data=x;render();}).catch(()=>{host.innerHTML='<h2>Regra geral atual</h2><p>Não foi possível carregar o resumo atual. <a class="lab-link" href="index.html">Consultar Patch Notes</a>.</p>'});
})();