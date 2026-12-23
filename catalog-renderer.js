(() => {
  const esc = value => String(value ?? '—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const summaries = {
    ougi: r=>[r.character, r.tier, r.chakra_cost, r.name_jp],
    'item-especial':r=>[r.character, r.profile_code, 'Vínculo pendente'],
    itens:r=>[r.name, 'ID '+r.item_id, r.effect || r.category, r.duration],
    'efeitos-itens':r=>[r.name, 'ID '+r.id, (r.ticks/30).toLocaleString('pt-BR',{maximumFractionDigits:1})+' s ('+r.ticks+' ticks)',r.rule],
    'especiais-btl':r=>['Item '+r.id, r.hex, r.duration+' ticks',r.mechanics],
    projeteis:r=>['Projétil '+r.id, r.class, 'Busca '+r.search_id, r.damage_evidence],
    'kawarimi-current':r=>[r.character, 'ACT '+r.act, r.before+' → '+r.after]
  };
  async function catalog(root) {
    const file=root.dataset.catalogSource, key=file.split('/').pop().split('.')[0];
    const filter=root.querySelector('input'), more=root.querySelector('button');
    const count=root.querySelector('[data-catalog-count]'), state=root.querySelector('[role=status]');
    const list=root.querySelector('.catalog-results');
    try{
      const response=await fetch(file);
      if(!response.ok)throw Error(response.status);
      const {columns,records}=await response.json();
      if(key==='itens')records.sort((a,b)=>Number(!!b.effect)-Number(!!a.effect));
      const indexed=records.map(r=>({r, text:norm([...summaries[key](r), ...columns.map(c=>r[c.key])].join(' '))}));
      const query=new URLSearchParams(location.search).get('personagem');
      if(query && ['ougi','item-especial','kawarimi-current'].includes(key))filter.value=query;
      function record(r){
        const code=r.profile_code||r.code;
        const avatar=code?`<img src="assets/portraits/${esc(code)}.png" alt="" class="avatar" width="46" height="46" loading="lazy">`:'';
        const [name,a,b,c]=summaries[key](r);
        const fields=columns.map(({label,key})=>`<div><dt>${esc(label)}</dt><dd>${esc(r[key])}</dd></div>`).join('');
        return `<details class="catalog-record"><summary>${avatar}<span class="record-name">${esc(name)}<small>${esc(a)}</small></span><span class="record-value">${esc(b)}</span>${c!=null?`<span class="record-last">${esc(c)}</span>`:''}</summary><dl>${fields}</dl>${code?`<a href="personagens.html?personagem=${encodeURIComponent(code)}">Abrir perfil →</a>`:''}</details>`;
      }
      let selected=[],shown=0;
      function next(){
        const chunk=selected.slice(shown,shown+20);
        list.insertAdjacentHTML('beforeend',chunk.map(({r})=>record(r)).join(''));
        shown+=chunk.length;
        more.hidden=shown>=selected.length;
        more.textContent='Mostrar mais ('+(selected.length-shown)+' restantes)';
        state.textContent=shown?'':'Nenhum registro encontrado. Tente outro filtro.';
        count.textContent=selected.length+' de '+records.length+' registros';
      }
      function render(){
        const q=norm(filter.value.trim());
        const exact=indexed.some(({r})=>norm(r.code||r.profile_code||'')===q);
        const ids={ougi:'ougi_id',itens:'item_id','item-especial':'profile_id','kawarimi-current':'act'};
        const byID=/^[0-9]+$/.test(q);
        selected=!q?indexed:indexed.filter(({text,r})=>byID?Number(r[ids[key]||'id'])===Number(q):exact?norm(r.code||r.profile_code)===q:text.includes(q));
        list.replaceChildren();shown=0;next();
      }
      more.onclick=next;filter.oninput=render;render();
    }catch(error){console.error(error);state.textContent='Erro ao abrir o catálogo. Recarregue a página.'}
  }
  document.querySelectorAll('[data-catalog-root]').forEach(catalog);
})();
