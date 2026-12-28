(() => {
  const $=id=>document.getElementById(id),host=$('current-awakening'),select=$('profileSelect');
  const {el}=LabMod;
  let ready=false;
  function render(){
    if(!ready)return;
    const code=select.value,p=LabMod.profile(code);
    if(!code){host.textContent='Nenhum personagem encontrado. Tente outro nome ou código.';return}
    const name=select.selectedOptions[0].textContent.split(' · ')[2]||code;
    const title=el('div',{class:'mv-hero'},el('img',{src:'assets/portraits/'+code+'.png',alt:'',width:76,height:76}),
      el('div',{},el('h2',{text:name}),el('p',{text:code+' · Original × mod'})),
      el('a',{class:'hero-link',href:'moveset.html?personagem='+code,text:'Ver golpes que mudaram →'}));
    if(!p.auras.length){host.replaceChildren(title,el('p',{text:'Transformação por Ougi, sem barra de Awakening própria.'}),...(p.base.length?[LabMod.table('Outras mudanças',p.base)]:[]));return}
    const intro=p.auras[0].free?'A barra fica cheia. R1 liga e desliga a aura sem custo.':code==='HNW'?'Use R1 ao passar pela divisória para ligar o Awakening mais fraco, ou espere a barra cheia para o mais forte.':'Com a barra cheia, pressione R1 no chão. A ativação dura 2,1 s, sem levar dano.';
    const r1=p.r1;
    host.replaceChildren(title,el('p',{text:intro}),
      el('div',{class:'aura-grid'},LabMod.auraTables(code).map(t=>el('article',{},t)),
        el('article',{},
          el('h3',{text:'R1 durante a aura'}),el('p',{text:r1?r1.text:'O R1 só liga o Awakening.'}),
          r1&&r1.uses?el('p',{},el('small',{text:r1.uses+(r1.uses===1?' uso':' usos')+' por aura'+(r1.spend==='nada'?', sem gastar a barra':' · cada uso gasta '+r1.spend)})):null,
          p.effects.length?el('ul',{},p.effects.map(e=>el('li',{},el('strong',{text:e.group+(e.level?' ('+e.level.toLowerCase()+')':'')}),' · '+e.text))):null,
          el('a',{href:'mod.html?ver=r1&personagem='+code,text:'Como o R1 funciona →'}))));
  }
  select.addEventListener('change',render);
  document.addEventListener('lab-awakening-ready',render);
  LabMod.load().then(()=>{
    const costs=Object.values(LabMod.characters).flatMap(p=>p.auras.map(a=>a.cost)).filter(Boolean);
    $('min-cost').textContent=Math.min(...costs);$('max-cost').textContent=Math.max(...costs);
    ready=true;render()}).catch(e=>{console.error(e);host.textContent='Erro ao carregar a regra atual. Recarregue a página.'});
})();
