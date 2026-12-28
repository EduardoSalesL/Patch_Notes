'use strict';

const $ = selector => document.querySelector(selector);
const { plain, byOrder } = LabRoster;
const number = value => value == null ? '—' : Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

// nome no editor: [nome em português, sigla da coluna]
const FIELDS = {
  'Strength': ['Ataque', 'ATQ'], 'Defense': ['Defesa', 'DEF'], 'Item Status Multiplier': ['Multiplicador de item', 'ITM'],
  'Healing Multiplier': ['Cura', 'REGH'], 'Chakra Recovery Speed': ['Recarga de Chakra', 'REGC'],
  'Damage Knockback': ['Recuo ao receber dano', 'DMG KB'], 'Attack Knockback': ['Empurrão ao atacar', 'ATQ KB'],
  'Number of Projectiles': ['Quantidade de projéteis', 'N PROJ'], 'Collision Box Width': ['Largura da colisão', 'COL W'], 'Collision Box Height': ['Altura da colisão', 'COL H'], 'Weight': ['Peso', 'WEIGHT'],
  'Running Speed': ['Velocidade de corrida', 'MS'], 'Running Start Speed': ['Velocidade inicial', 'MS START'], 'Running Slide': ['Deslizamento', 'MS SLIDE'],
  'BackDash Distance': ['Distância do recuo', 'BD DIST'], 'BackDash Weight': ['Peso no recuo', 'BD WGHT'], 'BackDash Height': ['Altura do recuo 1', 'BD H1'], 'BackDash Height2': ['Altura do recuo 2', 'BD H2'],
  'First Jump Delay': ['Atraso do primeiro salto', 'JUMP DLY'], 'First Jump Height': ['Altura do primeiro salto', 'JUMP H1'], 'Second Jump Height': ['Altura do segundo salto', 'JUMP H2'],
  'Dash Speed': ['Velocidade do avanço', 'DASH SPD'], 'Dash Distance': ['Distância do avanço', 'DASH DIST'], 'Dash Duration': ['Duração do avanço', 'DASH DUR'], 'Dash Delay': ['Atraso do avanço', 'DASH DLY'], 'Gliding Speed': ['Velocidade ao planar', 'GLIDE SPD'],
  'Char Gravity': ['Gravidade', 'GRAVITY'], 'Wall Jump Recoil Distance': ['Recuo no salto da parede', 'WJ RECOIL'], 'Wall Jump Distance Limit': ['Limite de distância na parede', 'WJ LIMIT'],
  'Atk X Adjust Limit': ['Ajuste horizontal do ataque', 'ATK X LIM'], 'Atk Y Adjust Limit': ['Ajuste vertical do ataque', 'ATK Y LIM'],
};
const BASE_100 = new Set(['Strength', 'Defense', 'Item Status Multiplier', 'Healing Multiplier', 'Chakra Recovery Speed', 'Damage Knockback', 'Attack Knockback', 'Weight',
  'Running Start Speed', 'Running Slide', 'BackDash Distance', 'Wall Jump Recoil Distance', 'Wall Jump Distance Limit']);
const SECTIONS = [
  ['base', 'Atributos base', [
    ['Combate e itens', ['Strength', 'Defense', 'Item Status Multiplier']],
    ['Regeneração', ['Healing Multiplier', 'Chakra Recovery Speed']],
    ['Recuo e empurrão', ['Damage Knockback', 'Attack Knockback']],
    ['Corpo e projéteis', ['Number of Projectiles', 'Collision Box Width', 'Collision Box Height', 'Weight']]]],
  ['solo', 'Mobilidade no solo', [
    ['Corrida', ['Running Speed', 'Running Start Speed', 'Running Slide']],
    ['Recuo', ['BackDash Distance', 'BackDash Weight', 'BackDash Height', 'BackDash Height2']]]],
  ['ar', 'Mobilidade no ar', [
    ['Pulo', ['First Jump Delay', 'First Jump Height', 'Second Jump Height']],
    ['Avanço e planar', ['Dash Speed', 'Dash Distance', 'Dash Duration', 'Dash Delay', 'Gliding Speed']],
    ['Gravidade e parede', ['Char Gravity', 'Wall Jump Recoil Distance', 'Wall Jump Distance Limit']],
    ['Ajuste em ataque', ['Atk X Adjust Limit', 'Atk Y Adjust Limit']]]],
];
const scale = (field, value) => value == null ? null : BASE_100.has(field) ? Number((value * 100).toFixed(3)) : value;
const fieldColumn = group => field => ({ key: field, group, label: FIELDS[field][1], name: FIELDS[field][0], title: field,
  value: p => scale(field, p.attributes[field]), elf: p => scale(field, p.elf[field]) });
const COLUMNS = SECTIONS.flatMap(([section, , groups]) => groups.flatMap(([group, fields]) => fields.map(fieldColumn(group)).map(column => ({ ...column, section }))));
const columnOf = field => COLUMNS.find(column => column.key === field);
const plainColumn = (key, label, name, value) => ({ key, label, name, title: name, section: 'resumo', group: 'Resumo', value, elf: () => null });
const SUMMARY = [
  ...['Strength', 'Defense', 'Item Status Multiplier'].map(field => ({ ...columnOf(field), group: 'Resumo' })),
  { ...columnOf('Running Speed'), group: 'Resumo' },
  plainColumn('chakraTotal', 'CHAKRA', 'Índice de Chakra', p => p.chakraTotal),
  plainColumn('kawarimiCharges', 'KAWARIMI', 'Cargas de Kawarimi', p => p.kawarimiCharges),
  plainColumn('hp', 'HP', 'Vida', p => p.hp),
];
const CATEGORIES = [...SECTIONS.map(([key, name]) => [key, name]), ['todos', 'Todos os 31'], ['resumo', 'Resumo e Awakening']];

let profiles = [];
let byCode = {};
const state = { view: 'ficha', code: 'ANK', category: 'base', group: '', sort: null, direction: -1, compare: new Set() };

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
const portrait = (code, size) => el('img', { src: 'assets/portraits/' + code + '.png', alt: '', width: size, height: size, loading: size < 40 ? 'lazy' : null });
const formText = p => p.form === 'Base' ? 'Forma base' : 'Forma LVL 2';
// A cor some quando o extremo é o valor mais comum: aí ele não ajuda a achar quem foge do padrão.
function extremes(column, list, share = 0.5) {
  const values = list.map(column.value).filter(value => value != null);
  const max = Math.max(...values), min = Math.min(...values);
  const rare = target => max !== min && values.filter(value => value === target).length <= values.length * share;
  return { max: rare(max) ? max : null, min: rare(min) ? min : null };
}

// ---------- endereço da página
function writeUrl(push) {
  const query = new URLSearchParams();
  if (state.view === 'tabela') {
    query.set('ver', 'tabela');
    if ($('#t-search').value.trim()) query.set('personagem', $('#t-search').value.trim());
  } else query.set('personagem', state.code);
  const url = '?' + query;
  if (url !== location.search) history[push ? 'pushState' : 'replaceState'](null, '', url);
}
function readUrl() {
  const query = new URLSearchParams(location.search);
  const wanted = (query.get('personagem') ?? '').trim();
  const code = wanted.toUpperCase();
  state.view = query.get('ver') === 'tabela' ? 'tabela' : 'ficha';
  if (byCode[code]) state.code = code;
  if (state.view === 'tabela') $('#t-search').value = wanted;
  else if (wanted && !byCode[code]) $('#roster-search').value = wanted;
  render();
}
function render() {
  for (const button of document.querySelectorAll('.mv-views button')) {
    if (button.dataset.view === state.view) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  }
  $('#view-ficha').hidden = state.view !== 'ficha';
  $('#view-tabela').hidden = state.view !== 'tabela';
  if (state.view === 'ficha') { renderRoster(); renderSheet(); } else renderTable();
}

// ---------- ficha
function renderRoster() {
  const query = plain($('#roster-search').value).trim(), form = $('#roster-form').value, cost = $('#roster-aura').value;
  const exact = byCode[query.toUpperCase()];
  const found = profiles.filter(p => (!query || (exact ? p === exact : /^\d+$/.test(query) ? p.id === Number(query) : plain(p.name + ' ' + p.code).includes(query)))
    && (!form || p.form === form)
    && (!cost || (cost === 'none' ? !p.awakening : cost === 'free' ? p.awakening?.free : p.awakening?.auras.some(aura => aura.cost === Number(cost)))));
  $('#roster-count').textContent = found.length + ' de ' + profiles.length;
  LabRoster.render($('#roster'), found, state.code, code => {
    state.code = code;
    writeUrl(true);
    LabRoster.mark($('#roster'), code);
    renderSheet();
    if (matchMedia('(max-width: 760px)').matches) $('#hero').scrollIntoView({ block: 'start' });
  });
}
function stat(label, value, patch, note) {
  return el('div', { class: 'mv-stat' }, el('span', { text: label }),
    el('strong', {}, number(value), patch == null ? null : el('b', { class: 'pg-patch', title: 'Valor na regra geral do patch', text: ' → ' + number(patch) })), el('small', { text: note }));
}
function renderSheet() {
  const p = byCode[state.code];
  const times100 = value => value == null ? null : Number((value * 100).toFixed(2));
  $('#hero').replaceChildren(portrait(p.code, 76),
    el('div', {}, el('h2', { text: p.name }), el('p', { text: [formText(p), p.status, p.code, 'ID ' + p.id].filter(Boolean).join(' · ') }), archetypes(p)),
    el('div', { class: 'mv-stats' },
      stat('Ataque', times100(p.game.strength)), stat('Defesa', times100(p.game.defense), times100(p.game.defense_patch)),
      stat('Corrida', p.game.speed), stat('Chakra', times100(p.game.chakra)), stat('Item', times100(p.game.item), times100(p.game.item_patch))));
  const query = '?personagem=' + p.code;
  $('#links').replaceChildren(...[
    ['Awakening', 'mod.html' + query + '&ver=awakening'], ['Ougi (' + p.game.ougi_count + ')', 'mod.html' + query + '&ver=ougi'], p.game.moveset ? ['Moveset', 'moveset.html' + query] : null,
    ['Kawarimi', 'relatorios.html' + query + '#kawarimi'], ['Mudanças do patch', 'index.html' + query + '#personagens'],
  ].filter(Boolean).map(([text, href]) => el('a', { href, text })));
  $('#sheet').replaceChildren(awakening(p), el('div', { class: 'mv-groups pg-sections' }, attributeSections(p)), original(p));
}
function archetypes(p) {
  if (!p.archetype) return null;
  return el('div', { class: 'pg-tags' }, el('span', { class: 'chip pg-main', text: p.archetype }), p.archetypes.map(name => el('span', { class: 'chip', text: name })));
}
function awakening(p) {
  const aura = p.awakening;
  const items = !aura ? [el('span', { class: 'muted', text: 'Transformação por Ougi, sem barra própria.' })]
    : aura.free ? [el('strong', { text: 'R1 livre' }), el('span', { class: 'muted', text: 'sem limite de tempo' })]
    : aura.auras.map(item => el('span', {}, el('strong', { text: item.cost + ' pontos' }), ' · ' + item.duration + ' s', aura.auras.length > 1 ? el('small', { text: ' ' + item.label }) : null));
  return el('a', { class: 'pg-awakening', href: 'mod.html?ver=awakening&personagem=' + p.code }, el('h3', { text: 'Awakening' }), ...items, el('span', { class: 'mv-arrow', 'aria-hidden': 'true', text: '›' }));
}
function attributeSections(p) {
  return SECTIONS.map(([key, name, groups]) => el('section', { class: 'mv-group' }, el('h3', { text: name }), groups.map(([group, fields]) => [
    el('h4', { text: group }),
    el('dl', { class: 'mv-facts' }, fields.map(field => {
      const column = columnOf(field), value = column.value(p), limits = extremes(column, profiles, 0.1), elf = column.elf(p);
      const badge = value === limits.max ? ['is-max', 'Maior do elenco'] : value === limits.min ? ['is-min', 'Menor do elenco'] : null;
      return el('div', {}, el('dt', { title: field }, FIELDS[field][0], elf == null ? null : el('small', { text: 'No ELF japonês: ' + number(elf) })),
        el('dd', {}, badge && el('span', { class: 'pg-badge ' + badge[0], text: badge[1] }), number(value)));
    }))])));
}
const percent = factor => { const delta = Math.round(factor * 100) - 100; return Math.round(factor * 100) + '% (' + (delta > 0 ? '+' : delta < 0 ? '−' : '±') + Math.abs(delta) + '%)'; };
function original(p) {
  const effects = p.effects.map(effect => el('article', {}, el('h4', { text: 'E' + effect.id }), el('p', { class: 'muted', text: effect.reference || 'Ougi de origem não especificado' }),
    [['attack', 'Ataque'], ['defense', 'Defesa'], ['damageTaken', 'Dano recebido']].some(([key]) => effect[key] != null)
      ? el('dl', { class: 'mv-facts' }, [['attack', 'Ataque'], ['defense', 'Defesa'], ['damageTaken', 'Dano recebido']].filter(([key]) => effect[key] != null).map(([key, label]) => el('div', {}, el('dt', { text: label }), el('dd', { text: percent(effect[key]) }))))
      : el('p', { class: 'muted', text: 'Multiplicadores sem rótulo disponível.' })));
  const modes = p.faq.map(mode => el('article', {}, el('h4', { text: mode.name }), el('p', { class: 'muted', text: 'Descrição da FAQ' }),
    el('dl', { class: 'pg-faq' }, [['Ativação', mode.activation], ['Duração', mode.duration], ['Ougi', mode.level]].filter(([, text]) => text).flatMap(([label, text]) => [el('dt', { text: label }), el('dd', { text })])),
    el('ul', {}, (mode.effects ?? []).map(text => el('li', { text })))));
  return el('section', { class: 'pg-original' }, el('h3', { text: 'Efeitos do jogo original' }),
    el('p', { class: 'muted', text: 'Multiplicadores catalogados antes do patch. A aplicação em luta ainda não foi validada.' }),
    effects.length || modes.length ? el('div', { class: 'pg-effects' }, effects, modes) : el('p', { text: 'Nenhum efeito catalogado.' }),
    modes.length ? el('p', { class: 'muted' }, 'FAQ da comunidade: ', el('a', { href: 'https://gamefaqs.gamespot.com/ps2/943122-naruto-shippuden-ultimate-ninja-5/faqs/51150', target: '_blank', rel: 'noopener noreferrer', text: 'GameFAQs 51150' }), '. Sem validação no ELF.') : null,
    el('p', { class: 'muted pg-source', text: 'Fonte dos atributos: ' + (p.source || 'não registrada') + '. ' + (p.sourceStatus || 'Validação em luta pendente.') }));
}

// ---------- tabela
function categoryColumns() {
  return state.category === 'resumo' ? SUMMARY : COLUMNS.filter(column => state.category === 'todos' || column.section === state.category);
}
const visibleColumns = () => categoryColumns().filter(column => !state.group || column.group === state.group);
function tableRows() {
  const query = plain($('#t-search').value).trim(), form = $('#t-form').value, exact = byCode[query.toUpperCase()];
  const rows = profiles.filter(p => (!form || p.form === form) && (!state.compare.size || state.compare.has(p.code))
    && (!query || (exact ? p === exact : plain([p.code, p.name, p.form, p.status, p.archetype, ...p.archetypes, ...p.effects.map(effect => 'E' + effect.id + ' ' + (effect.reference ?? ''))].join(' ')).includes(query))));
  const column = [...COLUMNS, ...SUMMARY].find(item => item.key === state.sort);
  if (state.sort === 'name') rows.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') * state.direction);
  else if (column) rows.sort((a, b) => (column.value(a) - column.value(b)) * state.direction);
  return rows;
}
function heading(key, label, note, title, className) {
  const active = state.sort === key;
  return el('th', { scope: 'col', class: className, title, 'aria-sort': active ? (state.direction > 0 ? 'ascending' : 'descending') : null },
    el('button', { type: 'button', 'data-sort': key, onclick: () => {
      state.direction = active ? -state.direction : key === 'name' ? 1 : -1;
      state.sort = key;
      renderTable();
      $(`#table [data-sort="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
    } }, label, active ? el('i', { text: state.direction > 0 ? '↑' : '↓' }) : null, note ? el('small', { text: note }) : null));
}
function renderTable() {
  const columns = visibleColumns(), rows = tableRows(), summary = state.category === 'resumo';
  for (const button of document.querySelectorAll('#categories button')) button.setAttribute('aria-pressed', String(button.dataset.category === state.category));
  const groups = [...new Set(categoryColumns().map(column => column.group))];
  $('#t-group').replaceChildren(el('option', { value: '', text: 'Todos da categoria' }), ...groups.map(name => el('option', { value: name, text: name })));
  $('#t-group').value = state.group;
  $('#t-group').disabled = groups.length < 2;
  $('#t-chips').replaceChildren(...[...state.compare].map(code => el('button', { type: 'button', 'aria-label': 'Remover ' + byCode[code].name + ' da comparação', onclick: () => { state.compare.delete(code); renderTable(); } }, portrait(code, 24), byCode[code].name, el('span', { 'aria-hidden': 'true', text: '×' }))));
  $('#t-count').textContent = rows.length + ' de ' + profiles.length + ' personagens' + (state.compare.size ? ' · comparação ativa' : '') + ' · ' + columns.length + (columns.length === 1 ? ' atributo' : ' atributos');

  const spans = [];
  for (const column of columns) {
    if (spans.at(-1)?.name === column.group) spans.at(-1).count++; else spans.push({ name: column.group, count: 1 });
  }
  const limits = new Map(columns.map(column => [column, extremes(column, rows)]));
  $('#table').replaceChildren(
    el('thead', {},
      el('tr', { class: 'pg-group-row' }, el('th'), spans.map(span => el('th', { scope: 'colgroup', colspan: span.count, text: span.name })), el('th')),
      el('tr', {}, heading('name', 'Personagem'), columns.map(column => heading(column.key, column.label, column.name, column.title, 'num')), el('th', { scope: 'col', text: summary ? 'Efeitos de Awakening' : 'Arquétipo' }))),
    el('tbody', {}, rows.length ? rows.map(p => el('tr', { onclick: () => openDrawer(p) },
      el('td', {}, el('button', { type: 'button', class: 'mv-link mv-who', 'data-code': p.code }, portrait(p.code, 34), el('span', {}, p.name, el('small', { text: [p.code, 'ID ' + p.id, p.form === 'Base' ? p.status : 'LVL 2'].filter(Boolean).join(' · ') })))),
      columns.map(column => {
        const value = column.value(p), elf = column.elf(p), limit = limits.get(column);
        return el('td', { class: 'num' + (value === limit.max ? ' is-max' : value === limit.min ? ' is-min' : ''), title: elf == null ? null : 'Editor: ' + number(value) + ' · ELF japonês: ' + number(elf) }, number(value), elf == null ? null : el('sup', { text: '*' }));
      }),
      el('td', { class: 'pg-last' }, summary ? effectSummary(p) : archetypes(p) ?? el('span', { class: 'muted', text: 'Aguarda classificação' }))))
      : el('tr', { class: 'pg-empty' }, el('td', { colspan: columns.length + 2, text: 'Nenhum personagem corresponde a esses filtros.' }))));
}
function effectSummary(p) {
  const count = p.effects.length, modes = p.faq.length;
  return [count && count + (count === 1 ? ' efeito' : ' efeitos') + ' (' + p.effects.map(effect => 'E' + effect.id).join(', ') + ')', modes && modes + ' da FAQ'].filter(Boolean).join(' · ') || 'Nenhum catalogado';
}
function openDrawer(p) {
  const drawer = $('#drawer');
  drawer.replaceChildren(
    el('header', { class: 'mv-panel-head' }, el('div', { class: 'pg-drawer-who' }, portrait(p.code, 64), el('div', {}, el('h3', { id: 'drawer-title', text: p.name }), el('p', { class: 'muted', text: [formText(p), p.status, p.code, 'ID ' + p.id, 'HP ' + number(p.hp)].filter(Boolean).join(' · ') }))),
      el('button', { type: 'button', class: 'mv-close', 'aria-label': 'Fechar ficha', onclick: () => drawer.close(), text: '×' })),
    el('div', { class: 'mv-panel-body' }, archetypes(p), el('a', { href: '?personagem=' + p.code, text: 'Abrir ficha completa →' }), attributeSections(p), original(p)));
  drawer.showModal();
  drawer.scrollTop = 0;
}
function clearTable() {
  $('#t-search').value = $('#t-form').value = $('#t-picker').value = '';
  state.compare.clear();
  state.sort = null;
  state.group = '';
  writeUrl();
  renderTable();
}
function addToCompare(event) {
  event.preventDefault();
  const picker = $('#t-picker'), query = plain(picker.value).trim();
  if (!query) return;
  const p = byCode[query.split(' ')[0].toUpperCase()] ?? profiles.find(item => plain(item.code + ' ' + item.name).includes(query));
  picker.setCustomValidity(p ? '' : 'Escolha um personagem da lista.');
  if (!p) return picker.reportValidity();
  state.compare.add(p.code);
  picker.value = $('#t-search').value = '';
  if ($('#t-form').value !== p.form) $('#t-form').value = '';
  writeUrl();
  renderTable();
  picker.focus();
}

// ---------- início
async function start() {
  const load = async name => { const response = await fetch('data/' + name); if (!response.ok) throw new Error(name + ': ' + response.status); return response.json(); };
  const [attributes, characters] = await Promise.all([load('atributos.json'), load('personagens.json')]);
  const game = Object.fromEntries(characters.records.map(record => [record.code, record]));
  profiles = attributes.profiles.map(p => ({ ...p, name: game[p.code].name, game: game[p.code], awakening: game[p.code].awakening })).sort(byOrder);
  byCode = Object.fromEntries(profiles.map(p => [p.code, p]));

  const costs = [...new Set(profiles.flatMap(p => p.awakening && !p.awakening.free ? p.awakening.auras.map(aura => aura.cost) : []))].sort((a, b) => a - b);
  $('#roster-aura').append(el('option', { value: 'free', text: 'Livre (Chiyo)' }), ...costs.map(cost => el('option', { value: cost, text: cost + ' pontos' })), el('option', { value: 'none', text: 'Sem barra própria' }));
  $('#t-characters').append(...profiles.map(p => el('option', { value: p.code + ' ' + p.name })));
  $('#categories').append(...CATEGORIES.map(([key, name]) => el('button', { type: 'button', 'data-category': key, text: name, onclick: () => { state.category = key; state.group = ''; renderTable(); } })));

  for (const button of document.querySelectorAll('.mv-views button')) button.addEventListener('click', () => { state.view = button.dataset.view; writeUrl(true); render(); });
  $('#roster-search').addEventListener('input', renderRoster);
  $('#roster-form').addEventListener('change', renderRoster);
  $('#roster-aura').addEventListener('change', renderRoster);
  $('#t-search').addEventListener('input', () => { writeUrl(); renderTable(); });
  $('#t-form').addEventListener('change', renderTable);
  $('#t-group').addEventListener('change', event => { state.group = event.target.value; renderTable(); });
  $('#t-picker').addEventListener('input', event => event.target.setCustomValidity(''));
  $('#t-compare').addEventListener('submit', addToCompare);
  $('#t-clear').addEventListener('click', clearTable);
  $('#drawer').addEventListener('click', event => { if (event.target === $('#drawer')) $('#drawer').close(); });
  addEventListener('popstate', readUrl);
  $('#status').hidden = true;
  readUrl();
}
start().catch(error => { console.error(error); $('#status').hidden = false; $('#status').textContent = 'Não foi possível carregar os personagens. Recarregue a página.'; });
