'use strict';
(async () => {
  const { el, chip } = LabMod, $ = id => document.getElementById(id);
  const plain = text => String(text).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const NONE = 'Sem ação extra';
  const [mod, cast] = await Promise.all([LabMod.load(), fetch('data/personagens.json').then(response => { if (!response.ok) throw Error('HTTP ' + response.status); return response.json(); })]);
  const people = cast.records.filter(person => mod.characters[person.code].auras.length).map(person => {
    const { auras, r1, fee } = mod.characters[person.code], costs = auras.map(aura => aura.cost).filter(Boolean);
    return { ...person, auras, r1, fee, cost: costs.length ? Math.min(...costs) : 0, uses: r1?.uses ?? 0, type: r1?.type ?? NONE };
  });
  const names = Object.fromEntries(cast.records.map(person => [person.code, person.form === 'Base' ? person.name : person.name.replace(/ \((LVL 2|Transformado)\)$/, '') + ' LVL 2']));
  const costs = people.flatMap(person => person.auras.map(aura => aura.cost)).filter(Boolean);
  $('min-cost').textContent = Math.min(...costs); $('max-cost').textContent = Math.max(...costs);
  $('r1-count').textContent = people.filter(person => person.r1 && !person.r1.review && person.type !== 'Troca de postura').length;
  const types = [...new Set(people.map(person => person.type))].sort((a, b) => (a === NONE) - (b === NONE) || a.localeCompare(b, 'pt-BR'));
  $('r1-type').append(...types.map(type => el('option', { value: type, text: `${type} (${people.filter(person => person.type === type).length})` })));
  function card(person) {
    const { r1 } = person, from = r1?.move;
    const bar = person.auras.map(aura => aura.free ? 'Liga e desliga quando quiser' : `${aura.cost} pontos, ${aura.duration} s` + (aura.label ? ` (${aura.label.toLowerCase()})` : '')).join(' · ');
    const uses = r1?.uses ? `${r1.uses} ${r1.uses === 1 ? 'uso' : 'usos'}` + (r1.spend ? r1.spend === 'nada' ? ', sem gastar a aura' : ', cada um gasta ' + r1.spend : '') : null;
    return el('article', { class: 'r1-item' + (r1 ? '' : ' is-none') }, el('img', { src: 'assets/portraits/' + person.code + '.png', alt: '', width: 56, height: 56, loading: 'lazy' }),
      el('div', {}, el('header', {}, el('h3', { text: person.name }), r1 ? chip(r1.review ? 'off' : 'aura', r1.review ? 'Em revisão' : r1.type) : null),
        el('p', { text: r1?.text ?? 'O R1 só liga o Awakening.' }), uses ? el('p', { class: 'r1-meta', text: uses }) : null,
        r1 && !r1.review ? el('p', { class: 'r1-meta', text: 'Dano: ' + LabMod.r1Damage(r1).text.toLowerCase() }) : null,
        el('p', { class: 'r1-meta', text: (person.auras[0].free ? '' : 'Para ligar: ') + bar + (person.fee ? ' · ' + person.fee : '') }),
        el('p', { class: 'r1-links' }, from ? el('a', { href: `moveset.html?personagem=${from.code}&golpe=${from.act}`, text: 'Ver o golpe' + (from.code === person.code ? '' : ' de ' + names[from.code]) + ' →' }) : null,
          el('a', { href: 'moveset.html?personagem=' + person.code, text: 'O que mudou nele →' }))));
  }
  function render() {
    const words = plain($('r1-search').value).split(/\s+/).filter(Boolean), type = $('r1-type').value, sort = $('r1-sort').value;
    const found = people.filter(person => (!type || person.type === type) && words.every(word => plain([person.name, person.code, person.type, person.r1?.text].join(' ')).includes(word)));
    const order = { name: () => 0, cost: (a, b) => a.cost - b.cost, uses: (a, b) => b.uses - a.uses }[sort];
    found.sort((a, b) => !a.r1 - !b.r1 || order(a, b) || a.name.localeCompare(b.name, 'pt-BR'));
    $('r1-list').replaceChildren(...found.map(card));
    $('r1-status').textContent = found.length ? `${found.length} de ${people.length} personagens com barra de Awakening` : 'Nenhum personagem corresponde à busca.';
  }
  const asked = new URLSearchParams(location.search).get('personagem');
  if (names[asked]) { $('r1-search').value = names[asked].replace(' LVL 2', ''); setTimeout(() => $('personagens').scrollIntoView()); }
  for (const id of ['r1-search', 'r1-type', 'r1-sort']) $(id).addEventListener('input', render);
  render();
})().catch(error => { console.error(error); document.getElementById('r1-status').textContent = 'Não foi possível carregar os personagens. Recarregue a página.'; });
