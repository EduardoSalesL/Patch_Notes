'use strict';

const $ = selector => document.querySelector(selector);
const { plain } = LabRoster;
const number = value => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const GROUPS = { cura: 'Vida e Chakra', melhora: 'Melhoria', ataque: 'Ataque', enfraquece: 'Enfraquece', utilidade: 'Utilidade' };
const VIEWS = ['itens', 'especiais', 'tabela', 'tecnico'];

let items = [], specials = [], effects = {}, people = {}, owners = [];
const state = { view: 'itens', code: 'NRW', item: null, group: '' };

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'text') node.textContent = value;
    else if (key === 'onclick') node.addEventListener('click', value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter(child => child != null && child !== false));
  return node;
}
const icon = (item, size) => el('img', { class: 'it-icon', src: 'assets/itens/' + item.id + '.png', alt: '', width: size, height: size, loading: 'lazy' });
const portrait = (code, size) => el('img', { src: 'assets/portraits/' + code + '.png', alt: '', width: size, height: size, loading: 'lazy' });
const byId = id => [...items, ...specials].find(item => item.id === id);

// ---------- contas
// Em % da vida, como na página Moveset. Cada ponto de defesa acima de 100 tira 1% do dano (até 150).
const damage = percent => percent * (200 - Number($('#defense').value)) / 100;
const life = value => number(value) + '%';
const total = hit => hit.maximo ? damage(hit.dano) * hit.maximo : null;
const mainHit = item => item.golpes[0];
// O contador dos efeitos desce 1 por atualização da luta, e a luta roda a 30 por segundo.
const seconds = ticks => Number(ticks / 30).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s';
// O jogo multiplica a duração dos efeitos bons (regra Direta) pelo atributo Item de quem recebe. No especial, já se sabe quem é.
const ticksOf = (item, { id, ticks }) => item.personagens && effects[id].regra === 'Direta' ? Math.trunc(ticks * people[item.personagens[0]].item + 1e-6) : ticks;
function effectNote(item, effect) {
  const ticks = ticksOf(item, effect), person = item.personagens && people[item.personagens[0]];
  return effects[effect.id].texto + ' ' + number(ticks) + ' ticks' + (ticks !== effect.ticks ? ': ' + number(effect.ticks) + ' do item × ' + number(person.item) + ' do atributo Item de ' + person.name : '') + '.';
}
function headline(item) {
  const hit = mainHit(item);
  if (hit) return hit.maximo ? [life(total(hit)), hit.maximo > 1 ? 'dano máximo' : 'de dano'] : [life(damage(hit.dano)), item.resultados || item.id === 40 ? 'por explosão' : 'por acerto'];
  if (item.efeitos.length) return [seconds(Math.max(...item.efeitos.map(effect => ticksOf(item, effect)))), 'de efeito'];
  return null;
}
const effectNames = item => item.efeitos.map(effect => effects[effect.id].nome).join(', ');

// ---------- endereço da página
function writeUrl(push) {
  const query = new URLSearchParams();
  if (state.view !== 'itens') query.set('ver', state.view);
  if (state.view === 'especiais') query.set('personagem', state.code);
  if (state.item) query.set('item', state.item);
  const url = location.pathname + (query.size ? '?' + query : '');
  if (url !== location.pathname + location.search) history[push ? 'pushState' : 'replaceState'](null, '', url);
}
function readUrl() {
  const query = new URLSearchParams(location.search);
  const wanted = (query.get('personagem') ?? '').trim(), code = wanted.toUpperCase(), view = query.get('ver');
  state.view = VIEWS.includes(view) ? view : wanted ? 'especiais' : 'itens';
  if (owners.some(person => person.code === code)) state.code = code;
  $('#roster-search').value = wanted && state.code !== code ? wanted : '';
  state.item = null;
  render();
  const item = byId(Number(query.get('item')));
  if (item) openDrawer(item); else if ($('#drawer').open) $('#drawer').close();
}
function render() {
  for (const button of document.querySelectorAll('.mv-views button')) {
    if (button.dataset.view === state.view) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  }
  for (const view of VIEWS) $('#view-' + view).hidden = view !== state.view;
  $('.mv-defense').hidden = state.view === 'tecnico';
  if (state.view === 'itens') renderGroups();
  if (state.view === 'especiais') { renderRoster(); renderSpecial(); }
  if (state.view === 'tabela') renderTable();
}

// ---------- itens da fase
function row(item) {
  const main = headline(item);
  return el('li', {}, el('button', { type: 'button', class: 'mv-row it-row', 'data-item': item.id, onclick: () => openDrawer(item) }, icon(item, 60),
    el('span', { class: 'mv-row-main' }, el('span', { class: 'mv-name', text: item.nome }), el('small', { text: item.resumo })),
    el('span', { class: 'mv-damage' }, main && [el('strong', { text: main[0] }), el('small', { text: main[1] })]), el('span', { class: 'mv-arrow', 'aria-hidden': 'true', text: '›' })));
}
function renderGroups() {
  $('#groups').replaceChildren(...[['cura', 'utilidade'], ['melhora', 'enfraquece'], ['ataque']].map(column => el('div', { class: 'it-column' },
    column.map(key => el('section', { class: 'mv-group' }, el('h3', { text: GROUPS[key] }), el('ol', {}, items.filter(item => item.grupo === key).map(row)))))));
}

// ---------- ficha do item
function sections(item) {
  const facts = rows => el('dl', { class: 'mv-facts' }, rows.map(([label, value, note]) => el('div', {}, el('dt', {}, label, note ? el('small', { text: note }) : null), el('dd', {}, value))));
  const section = (title, ...content) => el('section', { class: 'mv-sec' }, el('h4', { text: title }), content);
  const hits = item.golpes.flatMap(hit => [
    [hit.rotulo, life(damage(hit.dano)), 'Da vida do alvo com defesa ' + $('#defense').value],
    hit.maximo > 1 ? ['Máximo', life(total(hit)), 'Com ' + hit.maximo + ' acertos'] : null].filter(Boolean));
  const swap = item.troca && byId(item.troca);
  return [
    item.duvida ? section('A confirmar', el('p', { class: 'it-warn', text: item.duvida })) : null,
    hits.length ? section('Dano', facts(hits)) : null,
    item.efeitos.length ? section('Efeitos', facts(item.efeitos.map(effect => [el('strong', { class: effects[effect.id].bom ? 'it-good' : 'it-bad', text: effects[effect.id].nome }), seconds(ticksOf(item, effect)), effectNote(item, effect)]))) : null,
    item.resultados ? section('Resultados do sorteio', facts(item.resultados.map(([chance, text]) => [text, chance + '%']))) : null,
    section('Uso', facts([['Como usar', item.uso === 'bolsa' ? el('span', { class: 'it-keys' }, el('img', { src: 'assets/botoes/l1.png', alt: 'L1', width: 30, height: 17 }), '+', el('img', { src: 'assets/botoes/quadrado.png', alt: '□', width: 24, height: 24 })) : 'Ao pegar'],
      swap ? ['Aparece no lugar de', swap.nome, 'Ao pegar esse item, o personagem recebe o especial'] : null, ['ID no jogo', item.id]].filter(Boolean)),
      item.detalhes.length ? el('ul', { class: 'it-details' }, item.detalhes.map(text => el('li', { text }))) : null),
    item.medicao ? section('Medido em luta', el('p', { text: item.medicao })) : null,
  ].filter(Boolean);
}
function ownerLinks(item) {
  return item.personagens?.length ? el('section', { class: 'mv-sec' }, el('h4', { text: item.personagens.length > 1 ? 'Personagens' : 'Personagem' }),
    el('ul', { class: 'it-owners' }, item.personagens.map(code => el('li', {}, el('a', { href: 'personagens.html?personagem=' + code }, portrait(code, 40), people[code].name))))) : null;
}
function openDrawer(item) {
  state.item = item.id;
  writeUrl(false);
  fillDrawer(item);
  if (!$('#drawer').open) $('#drawer').showModal();
  $('#drawer').scrollTop = 0;
}
function fillDrawer(item) {
  $('#drawer').replaceChildren(
    el('div', { class: 'mv-panel-head' }, el('div', { class: 'it-who' }, icon(item, 60), el('div', {}, el('p', { class: 'muted', text: GROUPS[item.grupo] + (item.personagens ? ' · Especial' : '') }),
      el('h3', { id: 'drawer-title', text: item.nome }), item.original ? el('span', { class: 'it-original', lang: 'ja', text: item.original }) : null)),
    el('button', { type: 'button', class: 'mv-close', 'aria-label': 'Fechar', text: '×', onclick: () => $('#drawer').close() })),
    el('div', { class: 'mv-panel-body' }, el('p', { text: item.resumo }), sections(item), ownerLinks(item)));
}

// ---------- especiais
function renderRoster() {
  const query = plain($('#roster-search').value).trim();
  const found = owners.filter(person => !query || (/^\d+$/.test(query) ? person.id === Number(query) : plain(person.name + ' ' + person.code).includes(query)));
  $('#roster-count').textContent = found.length + ' de ' + owners.length;
  LabRoster.render($('#roster'), found, state.code, code => {
    state.code = code;
    writeUrl(true);
    LabRoster.mark($('#roster'), code);
    renderSpecial();
    if (matchMedia('(max-width: 760px)').matches) $('#hero').scrollIntoView({ block: 'start' });
  });
}
function renderSpecial() {
  const person = people[state.code], item = specials.find(entry => entry.personagens.includes(state.code)), main = headline(item);
  $('#hero').replaceChildren(portrait(person.code, 76), icon(item, 90),
    el('div', {}, el('h2', { text: item.nome }), el('p', {}, el('a', { href: 'personagens.html?personagem=' + person.code, text: person.name }), ' · ' + GROUPS[item.grupo]), el('p', { text: item.resumo })),
    main ? el('div', { class: 'mv-stats' }, el('div', { class: 'mv-stat' }, el('span', { text: mainHit(item) ? 'Dano' : 'Duração' }), el('strong', { text: main[0] }), ['de dano', 'de efeito'].includes(main[1]) ? null : el('small', { text: main[1] }))) : '');
  $('#sheet').replaceChildren(...sections(item));
}

// ---------- tabela
function renderTable() {
  const query = plain($('#t-search').value).trim(), all = [...items, ...specials];
  const rows = all.filter(item => (!state.group || (state.group === 'especial' ? item.personagens : item.grupo === state.group))
    && (!query || plain([item.nome, item.original, item.resumo, GROUPS[item.grupo], effectNames(item), ...(item.personagens ?? []).flatMap(code => [code, people[code].name])].join(' ')).includes(query)));
  for (const button of document.querySelectorAll('#presets button')) button.setAttribute('aria-pressed', String(button.dataset.group === state.group));
  $('#t-count').textContent = rows.length + ' de ' + all.length + ' itens · contra defesa ' + $('#defense').value;
  const head = (text, className) => el('th', { scope: 'col', class: className, text });
  $('#table').replaceChildren(
    el('thead', {}, el('tr', {}, head('Item'), head('O que faz'), head('Dano por acerto', 'num'), head('Dano máximo', 'num'), head('Efeitos'), head('Duração', 'num'), head('Personagem'))),
    el('tbody', {}, rows.length ? rows.map(item => {
      const hit = mainHit(item);
      return el('tr', { onclick: () => openDrawer(item) },
        el('td', { class: 'it-name' }, el('button', { type: 'button', class: 'mv-link' }, icon(item, 30), item.nome)),
        el('td', { class: 'it-wrap', text: item.resumo }),
        el('td', { class: 'num', text: hit ? life(damage(hit.dano)) : '' }), el('td', { class: 'num', text: hit?.maximo ? life(total(hit)) : '' }),
        el('td', { class: 'it-wrap' }, item.efeitos.map((effect, index) => [index ? ', ' : '', el('span', { class: effects[effect.id].bom ? 'it-good' : 'it-bad', text: effects[effect.id].nome })])),
        el('td', { class: 'num', text: [...new Set(item.efeitos.map(effect => seconds(ticksOf(item, effect))))].join(' / ') }),
        el('td', { text: (item.personagens ?? []).map(code => people[code].name).join(', ') }));
    }) : el('tr', {}, el('td', { colspan: 7, text: 'Nenhum item corresponde a esses filtros.' }))));
}

// ---------- início
async function load(file) {
  const response = await fetch(file);
  if (!response.ok) throw new Error(file + ': ' + response.status);
  return response.json();
}
Promise.all([load('data/itens-jogo.json'), load('data/personagens.json')]).then(([data, characters]) => {
  items = data.itens;
  specials = data.especiais;
  effects = Object.fromEntries(data.efeitos.map(effect => [effect.id, effect]));
  people = Object.fromEntries(characters.records.map(person => [person.code, person]));
  owners = specials.flatMap(item => item.personagens).map(code => people[code]);
  $('#presets').append(...[['', 'Todos'], ...Object.entries(GROUPS), ['especial', 'Especiais']].map(([key, text]) => el('button', { type: 'button', 'data-group': key, text, onclick: () => { state.group = key; renderTable(); } })));
  for (const button of document.querySelectorAll('.mv-views button')) button.addEventListener('click', () => { state.view = button.dataset.view; writeUrl(true); render(); });
  $('#defense').addEventListener('change', render);
  $('#roster-search').addEventListener('input', renderRoster);
  $('#t-search').addEventListener('input', renderTable);
  $('#drawer').addEventListener('click', event => { if (event.target === $('#drawer')) $('#drawer').close(); });
  $('#drawer').addEventListener('close', () => { state.item = null; writeUrl(false); });
  addEventListener('popstate', readUrl);
  $('#status').hidden = true;
  readUrl();
}).catch(error => {
  console.error(error);
  $('#status').textContent = 'Não foi possível abrir os itens. Recarregue a página.';
});
