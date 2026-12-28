'use strict';
(async () => {
  const response = await fetch('data/sugestoes/personagens.json');
  if (!response.ok) throw Error('HTTP ' + response.status);
  const { personagens } = await response.json(), { el } = LabSugestoes;
  document.getElementById('sg-people').replaceChildren(...personagens.map(person =>
    el('a', { class: 'sg-person', href: 'sugestao.html?personagem=' + person.codigo },
      el('img', { src: 'assets/portraits/' + person.codigo + '.png', alt: '', width: 96, height: 96 }),
      el('span', {}, el('strong', { text: person.nome }), el('span', { class: 'chip', text: person.situacao }), el('small', { text: person.resumo })))));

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
  const $ = id => document.getElementById(id);
  const SHOW = { moves: person => person.count, damage: person => person.damage, charge: person => person.charge, awakening: person => person.awakening, r1: person => person.r1, attributes: person => person.attributes, same: person => !person.count };
  function render() {
    const words = plain($('rg-search').value).split(/\s+/).filter(Boolean), show = $('rg-show').value;
    const found = people.filter(person => (!show || SHOW[show](person)) && words.every(word => plain([person.title, person.code, ...person.names].join(' ')).includes(word)));
    $('rg-people').replaceChildren(...found.map(view));
    $('rg-status').textContent = found.length ? `${found.length} de ${people.length} personagens` : 'Nenhum personagem corresponde à busca.';
  }
  for (const id of ['rg-search', 'rg-show']) $(id).addEventListener('input', render);
  render();
})().catch(error => { console.error(error); for (const id of ['sg-people', 'rg-people']) { const host = document.getElementById(id); if (host.textContent === 'Carregando…') host.textContent = 'Não foi possível carregar. Recarregue a página.'; } });
