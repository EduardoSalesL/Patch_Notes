'use strict';
(async () => {
  const { el } = LabSugestoes, $ = id => document.getElementById(id);
  const load = async file => {
    const response = await fetch('data/sugestoes/' + file);
    if (!response.ok) throw Error(file + ': HTTP ' + response.status);
    return response.json();
  };
  async function showRule(code, proposal) {
    const [golpes, cast] = await LabRegra.load();
    const profile = cast.records.find(item => item.code === code);
    if (!profile) { $('sg-summary').textContent = 'Personagem não encontrado.'; return; }
    const name = profile.name + (profile.form === 'Base' || profile.name.includes('(') ? '' : ' (LVL 2)');
    document.title = `${name}: mudanças da regra geral · Naruto Lab`;
    $('sg-portrait').src = 'assets/portraits/' + code + '.png';
    $('sg-name').textContent = name;
    const { hit, total, count, r1, awakening } = LabRegra.summary(golpes, code), { nodes } = LabRegra.view(golpes, code);
    const news = [r1 ? 'trouxe um R1 novo' : null, awakening ? 'mudou o Awakening' : null].filter(Boolean).join(' e ');
    $('sg-summary').textContent = (count ? `A regra geral mudou ${hit} de ${total} golpes${news ? (r1 && awakening ? ', ' : ' e ') + news : ''}.` : 'A regra geral não mudou os golpes deste personagem' + (news ? `, mas ${news}.` : '.')) + ' As mudanças estão em fase de testes.';
    const links = document.querySelector('.sg-links');
    if (proposal) links.append(el('a', { href: 'sugestao.html?personagem=' + code, text: 'Ver os vídeos de antes e depois' }));
    links.append(el('a', { href: 'moveset.html?personagem=' + code, text: 'Moveset completo' }));
    $('sg-body').replaceChildren(...nodes);
    $('sg-nav').replaceChildren(...nodes.map(node => el('a', { href: '#' + node.id, text: node.querySelector('h2').textContent })));
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  }
  const { personagens } = await load('personagens.json');
  const query = new URLSearchParams(location.search), asked = query.get('personagem') ?? personagens[0].codigo;
  const person = personagens.find(item => item.codigo === asked);
  // Sem proposta própria, ou com ?ver=regra: mostra o que a regra geral mudou.
  if (!person || query.get('ver') === 'regra') return showRule(asked, person);
  const links = document.querySelector('.sg-links');
  if (links) links.append(el('a', { href: `sugestao.html?personagem=${asked}&ver=regra`, text: 'O que já está na regra geral' }));
  document.title = `${person.nome}: sugestão de melhoria · Naruto Lab`;
  $('sg-portrait').src = 'assets/portraits/' + person.codigo + '.png';
  $('sg-name').textContent = person.nome;
  $('sg-summary').textContent = person.resumo;
  const [data] = await Promise.all([load(person.arquivo), LabRegra.load()]);
  const media = 'assets/sugestoes/' + person.arquivo.replace('.json', '/');

  const list = (title, items, name) => items?.length
    ? el('div', { class: name }, el('h4', { text: title }), el('ul', {}, ...items.map(text => el('li', { text })))) : null;
  function measures(rows) {
    if (!rows?.length) return null;
    return el('table', { class: 'mod-table sg-table' },
      el('thead', {}, el('tr', {}, ...['Medida', 'Antes', 'Depois'].map(text => el('th', { scope: 'col', text })))),
      el('tbody', {}, ...rows.map(row => el('tr', {}, el('th', { scope: 'row', text: row.rotulo }),
        el('td', { class: 'mod-old', text: row.antes }), el('td', { class: row.antes === row.depois ? null : row.pior ? 'sg-worse' : 'mod-new', text: row.depois })))));
  }
  function move(section, item, index) {
    const title = section.id.endsWith('combos') && item.comando?.startsWith('○') ? `Combo ${index + 1}: ${item.nome}` : item.nome;
    const video = item.video
      ? el('video', { controls: '', playsinline: '', loop: '', preload: 'none', width: 1280, height: 720, poster: item.capa ? media + item.capa : null, src: media + item.video, 'aria-label': `${item.nome}: antes e depois` })
      : el('p', { class: 'sg-novideo', text: 'Vídeo em gravação' });
    return el('article', { class: 'sg-move', id: `${section.id}-${item.id}` },
      el('header', {}, el('h3', { text: title }), item.comando ? el('span', { class: 'sg-command', text: item.comando }) : null,
        item.acoes?.length ? el('span', { class: 'sg-acts', text: item.acoes.map(act => '#' + act).join(' ') }) : null,
        item.mudou === false ? el('span', { class: 'chip chip-off', text: 'Sem mudança' }) : null),
      el('div', { class: 'sg-media' }, video),
      el('div', { class: 'sg-info' }, item.resumo ? el('p', { text: item.resumo }) : null, measures(item.medidas),
        list('O que melhorou', item.melhorias, 'sg-good'), list('O que ainda falha ou falta testar', item.limites, 'sg-limits')));
  }
  const sections = data.secoes.filter(section => section.golpes?.length);
  $('sg-body').replaceChildren(...sections.map(section => el('section', { class: 'sg-section', id: section.id },
    el('h2', { text: section.titulo }), section.texto ? el('p', { class: 'sg-lead', text: section.texto }) : null, ...section.golpes.map((item, index) => move(section, item, index)))));
  if (data.alternativas?.length) $('sg-body').append(el('section', { class: 'sg-section', id: 'alternativas' }, el('h2', { text: 'O que foi testado e não entrou' }),
    el('dl', { class: 'sg-tested' }, ...data.alternativas.flatMap(item => [el('dt', { text: item.nome }), el('dd', { text: item.motivo })]))));
  // O que a regra geral já mudou fora dos golpes: R1, Awakening e atributos.
  const outside = LabRegra.outside(person.codigo, [], 'Regras do R1');
  $('sg-body').append(...outside);
  // Estudos: o que falta resolver vem antes dos golpes.
  if (data.falta?.length) $('sg-body').prepend(el('section', { class: 'sg-section', id: 'falta' }, el('h2', { text: 'O que falta resolver' }),
    el('dl', { class: 'sg-tested' }, ...data.falta.flatMap(item => [el('dt', { text: item.nome }), el('dd', { text: item.texto })]))));
  if (data.aviso) $('sg-body').prepend(el('p', { class: 'site-note', text: data.aviso }));
  $('sg-nav').append(...(data.falta?.length ? [el('a', { href: '#falta', text: 'O que falta resolver' })] : []), ...sections.map(section => el('a', { href: '#' + section.id, text: section.titulo })),
    ...outside.map(node => el('a', { href: '#' + node.id, text: node.querySelector('h2').textContent })),
    ...(data.alternativas?.length ? [el('a', { href: '#alternativas', text: 'Testado e descartado' })] : []));
  // Um vídeo por vez.
  document.addEventListener('play', event => { for (const video of document.querySelectorAll('video')) if (video !== event.target) video.pause(); }, true);
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
})().catch(error => { console.error(error); document.getElementById('sg-body').textContent = 'Os vídeos e as medidas deste personagem ainda não estão disponíveis.'; });
