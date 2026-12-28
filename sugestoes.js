'use strict';
(async () => {
  const { el } = LabSugestoes, $ = id => document.getElementById(id);
  const screen = new URLSearchParams(location.search).get('ver') === 'patch' ? 'patch' : 'sugestoes';
  for (const section of document.querySelectorAll('[data-view]')) section.hidden = section.dataset.view !== screen;
  document.querySelector(`.om-tabs [data-ver=${screen}]`).setAttribute('aria-current', 'page');

  const response = await fetch('data/sugestoes/mecanicas.json');
  if (!response.ok) throw Error('HTTP ' + response.status);
  const { sugestoes, r1, patch } = await response.json();
  const picture = ({ codigo, item }) => el('img', { src: codigo ? `assets/portraits/${codigo}.png` : item ? `assets/itens/${item}.png` : 'assets/mark.svg', alt: '', width: 64, height: 64, loading: 'lazy', class: codigo ? null : 'is-item' });
  const card = entry => el('article', { class: 'mc-item' }, picture(entry),
    el('div', {}, el('header', {}, el('h3', { text: entry.titulo }), el('span', { class: 'chip' + (entry.data ? ' chip-mod' : ''), text: entry.data ? 'No patch desde ' + entry.data : entry.situacao })),
      el('p', { class: 'mc-who', text: entry.nome }), el('p', { text: entry.texto }),
      entry.falta ? el('p', { class: 'mc-next' }, el('strong', { text: 'Falta: ' }), entry.falta.replace(/^./, letter => letter.toLowerCase())) : null,
      entry.link ? el('p', {}, el('a', { href: entry.link, text: entry.rotulo + ' →' })) : null));

  if (screen === 'sugestoes') {
    const states = ['Todas', ...new Set(sugestoes.map(entry => entry.situacao))];
    const buttons = states.map(state => {
      const total = state === 'Todas' ? sugestoes.length : sugestoes.filter(entry => entry.situacao === state).length;
      const button = el('button', { type: 'button', 'aria-pressed': 'false', text: `${state} (${total})` });
      button.addEventListener('click', () => show(state));
      return button;
    });
    function show(state) {
      buttons.forEach((button, index) => button.setAttribute('aria-pressed', states[index] === state));
      $('mc-list').replaceChildren(...sugestoes.filter(entry => state === 'Todas' || entry.situacao === state).map(card));
    }
    $('mc-filters').replaceChildren(...buttons);
    show('Todas');
    $('mc-r1').replaceChildren(...r1.map(entry => el('article', {}, el('img', { src: `assets/portraits/${entry.codigo}.png`, alt: '', width: 48, height: 48, loading: 'lazy' }),
      el('div', {}, el('h3', { text: entry.nome }), el('p', { text: entry.texto }), el('small', { text: entry.usos + ' usos por aura' })))));
    if (location.hash === '#r1') $('r1').scrollIntoView();
    return;
  }
  $('mc-patch').replaceChildren(...patch.map(card));

  // Todos os personagens, com o que a regra geral mudou.
  const [golpes, cast] = await LabRegra.load();
  const plain = text => String(text).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const people = cast.records.map(person => ({ ...person, title: person.name + (person.form === 'Base' || person.name.includes('(') ? '' : ' (LVL 2)'), ...LabRegra.summary(golpes, person.code) }))
    .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  const text = person => person.count
    ? person.names.slice(0, 3).join(', ').replace(/^./, letter => letter.toUpperCase()) + (person.names.length > 3 ? ` e mais ${person.names.length - 3}` : '')
    : person.kawarimi ? 'Só o Kawarimi mudou no moveset' : 'Nada mudou no moveset';
  const view = person => el('a', { class: 'sg-person rg-person', href: `sugestao.html?personagem=${person.code}&ver=regra` },
    el('img', { src: 'assets/portraits/' + person.code + '.png', alt: '', width: 64, height: 64, loading: 'lazy' }),
    el('span', {}, el('strong', { text: person.title }), 
      person.count ? el('span', { class: 'chip chip-mod', text: `${person.hit} de ${person.total} golpes` }) : null,
      person.charge ? el('span', { class: 'chip chip-mod', text: 'Carregamento' }) : null,
      person.r1 ? el('span', { class: 'chip chip-aura', text: 'R1 novo' }) : null, person.awakening ? el('span', { class: 'chip chip-aura', text: 'Awakening' }) : null,
      el('small', { text: text(person) })));
  const SHOW = { moves: person => person.count, damage: person => person.damage, charge: person => person.charge, awakening: person => person.awakening, r1: person => person.r1, attributes: person => person.attributes, same: person => !person.count };
  function render() {
    const words = plain($('rg-search').value).split(/\s+/).filter(Boolean), show = $('rg-show').value;
    const found = people.filter(person => (!show || SHOW[show](person)) && words.every(word => plain([person.title, person.code, ...person.names].join(' ')).includes(word)));
    $('rg-people').replaceChildren(...found.map(view));
    $('rg-status').textContent = found.length ? `${found.length} de ${people.length} personagens` : 'Nenhum personagem corresponde à busca.';
  }
  for (const id of ['rg-search', 'rg-show']) $(id).addEventListener('input', render);
  render();
})().catch(error => { console.error(error); for (const id of ['mc-list', 'mc-r1', 'mc-patch', 'rg-people']) { const host = document.getElementById(id); if (host.textContent === 'Carregando…') host.textContent = 'Não foi possível carregar. Recarregue a página.'; } });
