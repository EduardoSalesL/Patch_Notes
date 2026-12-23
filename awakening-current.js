(() => {
  const $=id=>document.getElementById(id),host=$('current-awakening'),select=$('profileSelect');
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=x=>Number(x).toLocaleString('pt-BR',{maximumFractionDigits:4});
  const labels={'Damage':'Ataque','Defense':'Defesa','Speed':'Velocidade','Jump Height':'Altura do pulo','Atk Knockback':'Empurrão','Char Size':'Tamanho','Healing Multiplier':'Cura','Ckr. Charge Speed':'Recarga de Chakra','Def. Damage':'Dano na guarda','Atk Ckr Drain':'Dreno de Chakra rival'};
  let data;
  function render(){
    if(!data)return;
    const code=select.value,p=data[code];
    if(!code){host.textContent='Nenhum personagem encontrado. Tente outro nome ou código.';return}
    const name=select.selectedOptions[0].textContent.split(' · ')[2]||code;
    const title=`<div class="mv-hero"><img src="assets/portraits/${esc(code)}.png" alt="" width="76" height="76"><div><h2>${esc(name)}</h2><p>${esc(code)} · Regra geral</p></div><a class="hero-link" href="index.html?personagem=${esc(code)}#personagens">Ver patch →</a></div>`;
    if(!p){host.innerHTML=title+'<p>Transformação por Ougi, sem barra de Awakening própria.</p>';return}
    host.innerHTML=title+`<p>${p.free?'A barra fica cheia. R1 liga e desliga a aura sem custo.':code==='HNW'?'Use R1 ao passar pela divisória para rebater kunais ou espere a barra cheia para ativar o segundo efeito.':'Com a barra cheia, pressione R1 no chão. O Taunt de ativação dura 2,1 s.'}</p>
    <div class="aura-grid">${p.auras.map(a=>{
      const ticks=a.original_duration_ticks;
      const base=ticks===4294967295?'Sem fim':ticks==null?'Não catalogada':fmt(ticks/30)+' s';
      const modifiers=Object.entries(a.multipliers).filter(([k,v])=>v!=null&&v!==(['Def. Damage','Atk Ckr Drain'].includes(k)?0:1)).map(([k,v])=>`<div><dt>${esc(labels[k]||k)}</dt><dd>${['Def. Damage','Atk Ckr Drain'].includes(k)?'':'×'}${fmt(v)}</dd></div>`).join('');
      const effects=a.properties.map(x=>`<li><strong>${esc(x.name)}</strong> · ${esc(x.value)}</li>`).join('');
      return `<article><h3>${p.free?'Livre · sem limite':a.cost+' pontos · '+a.duration+' s'} <small>${esc(a.label)} · E${a.effect}</small></h3>
      ${modifiers?`<dl class="modifiers">${modifiers}</dl>`:(Object.values(a.multipliers).every(x=>x==null)?'<p>Multiplicadores ainda não disponíveis para este efeito.</p>':'<p>Sem multiplicadores adicionais nesses campos.</p>')}
      ${effects?`<ul>${effects}</ul>`:''}<small>Duração original do efeito · ${base}</small></article>`;
    }).join('')}</div>`+
    (p.free?'':`<details class="rules"><summary>Como encher a barra</summary>
    <p>Cada 1% de vida vale 1,5 ponto para quem ataca e 3 para quem recebe. Na guarda são 1 e 2 pontos. Gastar Chakra em jutsu ou Kawarimi rende 3 pontos por unidade. Ougi de uma barra que acerta enche metade. Com duas ou três, enche tudo.</p>
    <p>Itens só pontuam para quem recebe. Projéteis de combo rendem 0,25 e 0,5 ponto. A kunai comum só pontua para as Tentens. Algumas auras têm regras próprias.</p>
    <a href="index.html#geral">Ver todas as regras →</a></details>`);
  }
  select.addEventListener('change',render);

  document.addEventListener('lab-awakening-ready',render);
  fetch('data/awakening-current.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(x=>{data=x.profiles;render()}).catch(e=>{console.error(e);host.textContent='Erro ao carregar a regra atual. Recarregue a página.'});
})();
