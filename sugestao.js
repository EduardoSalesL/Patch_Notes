'use strict';
(async () => {
  const { el } = LabSugestoes, $ = id => document.getElementById(id);
  const load = async file => {
    const response = await fetch('data/sugestoes/' + file);
    if (!response.ok) throw Error(file + ': HTTP ' + response.status);
    return response.json();
  };
  const { personagens } = await load('personagens.json');
  const asked = new URLSearchParams(location.search).get('personagem');
  const person = personagens.find(item => item.codigo === asked) ?? personagens[0];
  document.title = `${person.nome}: sugestão de melhoria · Naruto Lab`;
  $('sg-portrait').src = 'assets/portraits/' + person.codigo + '.png';
  $('sg-name').textContent = person.nome;
  $('sg-summary').textContent = person.resumo;
  const data = await load(person.arquivo);
  const media = 'assets/sugestoes/' + person.arquivo.replace('.json', '/');

  const list = (title, items, name) => items?.length
    ? el('div', { class: name }, el('h4', { text: title }), el('ul', {}, ...items.map(text => el('li', { text })))) : null;
  function measures(rows) {
    if (!rows?.length) return null;
    return el('table', { class: 'mod-table sg-table' },
      el('thead', {}, el('tr', {}, ...['Medida', 'Antes', 'Depois'].map(text => el('th', { scope: 'col', text })))),
      el('tbody', {}, ...rows.map(row => el('tr', {}, el('th', { scope: 'row', text: row.rotulo }),
        el('td', { class: 'mod-old', text: row.antes }), el('td', { class: row.antes === row.depois ? null : 'mod-new', text: row.depois })))));
  }
  function move(section, item) {
    const video = item.video
      ? el('video', { controls: '', playsinline: '', loop: '', preload: 'none', width: 1280, height: 720, poster: item.capa ? media + item.capa : null, src: media + item.video, 'aria-label': `${item.nome}: antes e depois` })
      : el('p', { class: 'sg-novideo', text: 'Vídeo em gravação' });
    return el('article', { class: 'sg-move', id: `${section.id}-${item.id}` },
      el('header', {}, el('h3', { text: item.nome }), item.comando ? el('span', { class: 'sg-command', text: item.comando }) : null,
        item.acoes?.length ? el('span', { class: 'sg-acts', text: item.acoes.map(act => '#' + act).join(' ') }) : null,
        item.mudou === false ? el('span', { class: 'chip chip-off', text: 'Sem mudança' }) : null),
      el('div', { class: 'sg-media' }, video),
      el('div', { class: 'sg-info' }, item.resumo ? el('p', { text: item.resumo }) : null, measures(item.medidas),
        list('O que melhorou', item.melhorias, 'sg-good'), list('O que ainda falha ou falta testar', item.limites, 'sg-limits')));
  }
  const sections = data.secoes.filter(section => section.golpes?.length);
  $('sg-body').replaceChildren(...sections.map(section => el('section', { class: 'sg-section', id: section.id },
    el('h2', { text: section.titulo }), section.texto ? el('p', { class: 'sg-lead', text: section.texto }) : null, ...section.golpes.map(item => move(section, item)))));
  if (data.alternativas?.length) $('sg-body').append(el('section', { class: 'sg-section', id: 'alternativas' }, el('h2', { text: 'O que foi testado e não entrou' }),
    el('dl', { class: 'sg-tested' }, ...data.alternativas.flatMap(item => [el('dt', { text: item.nome }), el('dd', { text: item.motivo })]))));
  $('sg-nav').append(...sections.map(section => el('a', { href: '#' + section.id, text: section.titulo })),
    ...(data.alternativas?.length ? [el('a', { href: '#alternativas', text: 'Testado e descartado' })] : []));
  // Um vídeo por vez.
  document.addEventListener('play', event => { for (const video of document.querySelectorAll('video')) if (video !== event.target) video.pause(); }, true);
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
})().catch(error => { console.error(error); document.getElementById('sg-body').textContent = 'Os vídeos e as medidas deste personagem ainda não estão disponíveis.'; });
