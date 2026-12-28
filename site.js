(() => {
  const path = location.pathname.split('/').pop().replace('.html','') || 'index';
  const pages = [['index','Patch Notes'],['personagens','Personagens'],['awakening','Awakening'],['ougi','Ougi'],['r1','R1'],['moveset','Moveset'],['kawarimi','Kawarimi'],['itens','Itens'],['sugestoes','Sugestões'],['relatorios','Relatórios']];
  const current = ['sugestao','roadmap'].includes(path) ? 'sugestoes' : path;
  const link = ([url,title]) => '<a href="'+url+'.html"'+(current===url?' aria-current="page"':'')+'>'+title+'</a>';
  const header = document.querySelector('.site-header');
  document.body.dataset.page = path;
  header.innerHTML = '<div class="mast"><a href="index.html" class="brand"><img width="39" height="39" src="assets/mark.svg" alt=""><span>Naruto <b>Lab</b></span></a>'+
    '<button type="button" class="menu-button" aria-controls="main-nav" aria-expanded="false">Menu <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M2 6h20M2 12h20M2 18h20"/></svg></button>'+
    '<nav id="main-nav" aria-label="Navegação principal">'+pages.map(link).join('')+'</nav></div>';
  const toggle = header.querySelector('button');
  const close = () => toggle.setAttribute('aria-expanded','false');
  toggle.onclick = () => toggle.setAttribute('aria-expanded',toggle.getAttribute('aria-expanded')!=='true');
  document.addEventListener('click',e => { if(!header.contains(e.target)) close(); });
  document.addEventListener('keydown',e => { if(e.key==='Escape' && toggle.getAttribute('aria-expanded')==='true'){close();toggle.focus();} });
  document.addEventListener('focusin', e => {if(!header.contains(e.target))close()});
  document.querySelector('main').id='conteudo';
  header.insertAdjacentHTML('beforebegin','<a href="#conteudo" class="skip-link">Pular para o conteúdo</a>');
  document.body.insertAdjacentHTML('beforeend','<div class="endnav"><a href="index.html">Naruto Lab</a><span>Super Narutimate Accel 2 · PS2</span><a href="#top">Topo ↑</a></div>');
})();
