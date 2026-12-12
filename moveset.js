
'use strict';

const characterRoster = document.querySelector('#character-roster');
const search = document.querySelector('#move-search');
const viewMode = document.querySelector('#view-mode');
const defenseSelect = document.querySelector('#defense-select');
const commandFilter = document.querySelector('#command-filter');
const status = document.querySelector('#move-status');
const list = document.querySelector('#move-list');
const cache = new Map();
const confirmedChains = {
  ANK: [{ ids: [0, 1], labels: ['Acerto inicial', 'Animação após o acerto'] }],
};
let current;
let currentStrength = null;
let selection = 0;

const labels = {
  'Damage': 'Dano', 'Chakra': 'Chakra', 'Kawarimi Window': 'Kawarimi',
  'Knockback': 'Knockback', 'Knockback Direction': 'Direção do knockback',
};
const icons = {
  '□': 'square', '▢': 'square', '△': 'triangle', '×': 'cross', '✕': 'cross',
  '○': 'circle', '◯': 'circle', '↑': 'up', '↓': 'down', '←': 'left', '→': 'right',
};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function valueText(value) {
  if (value == null || value === '') return '—';
  if (Array.isArray(value)) return value.length ? value.map(valueText).join(', ') : '—';
  if (typeof value === 'object') return Object.entries(value).map(([key, item]) => key + ' ' + valueText(item)).join(' · ');
  return String(value);
}

function properties(data, className = 'property-list') {
  const result = element('dl', null, className);
  for (const [key, value] of Object.entries(data ?? {})) {
    const pair = element('div');
    pair.append(element('dt', labels[key] ?? key.replaceAll('_', ' ')), element('dd', valueText(value)));
    result.append(pair);
  }
  return result;
}

function commandView(command) {
  const area = element('div', null, 'move-command');
  const sequence = element('span', null, 'move-command');
  sequence.setAttribute('role', 'img');
  sequence.setAttribute('aria-label', 'Comando: ' + command.text);
  for (const token of command.text.match(/[□▢△×✕○◯↑↓←→]|[^□▢△×✕○◯↑↓←→]+/gu) ?? []) {
    const icon = icons[token];
    if (!icon) {
      if (token.trim()) sequence.append(document.createTextNode(token));
      continue;
    }
    const group = '↑↓←→'.includes(token) ? 'direction' : 'face';
    const glyph = element('span', group === 'direction' ? token : null, 'ps2 ps2-' + group + ' ps2-' + icon);
    glyph.setAttribute('aria-hidden', 'true');
    sequence.append(glyph);
  }
  const origin = element('small', command.origin ?? (/candidato|revisar|pendente/i.test(command.status) ? 'Candidato JP' : 'Catálogo JP'));
  if (command.source) origin.title = command.source + ' · ' + command.status;
  if (command.condition) origin.textContent += ' · ' + command.condition;
  area.append(sequence, origin);
  return area;
}

function renderDetails(container, attack) {
  const remaining = Object.fromEntries(Object.entries(attack.params ?? {}).filter(([key]) => !(key in labels)));

  container.append(element('h4', 'Entradas ANM (' + attack.animations.length + ')'));
  if (!attack.animations.length) container.append(element('p', 'Nenhuma entrada ANM registrada.', 'muted'));
  for (const animation of attack.animations) {
    const section = element('section', null, 'anm');
    section.append(element('h4', '#' + animation.id + ' · ' + (animation.empty ? 'Slot vazio' : animation.name ?? 'Nome indisponível')));
    section.append(properties({ 'Play Anm': animation.play, ...animation.general }));
    const boxes = element('div', null, 'anm-boxes');
    for (const [index, fields] of (animation.hitboxes ?? []).entries()) {
      const column = element('section');
      column.append(element('h4', 'Caixa de hit ' + (index + 1)), properties(fields));
      boxes.append(column);
    }
    section.append(boxes);
    container.append(section);
  }
  container.append(element('h4', 'Outros parâmetros do golpe'), properties(remaining));
  container.append(element('h4', 'Estados das 32 Attack Flags'), properties(attack.flags));
}

function renderAttack(attack, group) {
  const row = element('li', null, 'move');
  const head = element('div', null, 'move-head');
  const title = element('h3');
  title.append(element('span', '#' + attack.id, 'move-index'), ' ', attack.name);
  head.append(title);
  const command = group?.command ?? attack.command;
  if (command) head.append(commandView(command));
  const metrics = Object.fromEntries(Object.keys(labels).map(key => [key, attack.params?.[key]]));
  metrics.Damage = formatDamage(baseDamage(attack));
  metrics['Dano simulado'] = formatSimulatedDamage(simulatedDamageUnits(attack));
  const active = Object.entries(attack.flags).filter(([, checked]) => checked).map(([name]) => name);
  const flags = element('p', null, 'move-flags');
  flags.append(element('strong', 'Attack Flags '), active.length ? active.join(' · ') : 'Nenhuma marcada');
  const details = element('details', null, 'move-details');
  const summary = element('summary', 'Show Stats for Nerds');
  details.append(summary);
  details.addEventListener('toggle', () => {
    summary.textContent = details.open ? 'Hide Stats for Nerds' : 'Show Stats for Nerds';
    if (details.open && details.childElementCount === 1) renderDetails(details, attack);
  });
  if (!group) {
    row.append(head, properties(metrics, 'move-metrics'), flags, details);
    return row;
  }
  title.firstChild.textContent = group.stages.map(stage => '#' + stage.id).join(' → ');
  row.append(head, element('p', 'A segunda etapa acontece após o acerto inicial.', 'chain-note'));
  const stages = element('div', null, 'move-stages');
  for (const [index, stage] of group.stages.entries()) {
    const item = renderAttack(stage);
    item.firstChild.replaceChildren(element('h4', '#' + stage.id + ' · ' + group.labels[index]));
    const panel = element('section', null, 'move-stage');
    panel.append(...item.childNodes);
    stages.append(panel);
  }
  row.append(stages);
  return row;
}

function searchable(text) {
  return String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}


const ankoComboNames = {
  24: 'Combo para cima', 25: 'Combo para frente',
  26: 'Combo para baixo', 28: 'Combo para trás',
};

function comboRoutes(profile) {
  const byId = new Map(profile.attacks.map(attack => [attack.id, attack]));
  const parents = new Set(profile.attacks.map(attack => attack.previous));
  return profile.attacks.filter(attack => attack.previous != null && !parents.has(attack.id)).flatMap(end => {
    const stages = [end];
    const visited = new Set([end.id]);
    while (stages[0].previous != null) {
      const parent = byId.get(stages[0].previous);
      if (!parent || visited.has(parent.id)) return [];
      stages.unshift(parent);
      visited.add(parent.id);
    }
    const base = stages[0].name === '(Base Combo)';
    const title = profile.code === 'ANK' && ankoComboNames[end.id]
      ? ankoComboNames[end.id] : base ? 'Combo · ' + end.name : end.name;
    return [{ title, stages, command: end.command ?? stages.findLast(stage => stage.command)?.command }];
  });
}


const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2,
});

function baseDamage(attack) {
  const value = String(attack.params?.Damage ?? '').replace(',', '.').trim();
  return /^-?\d+(?:\.\d+)?$/.test(value) ? Number(value) : null;
}

function simulatedDamageUnits(attack) {
  const value = baseDamage(attack);
  if (value == null || !Number.isFinite(currentStrength)) return null;
  const defense = Number(defenseSelect.value);
  // Quatro casas no dano e dois atributos em porcentagem: escala exata de 10^8.
  const nominalUnits = Math.round(value * 10000);
  // 100000 / 10^8 = 0,001 (0,10 ponto percentual de ajuste empírico).
  return Math.max(0, nominalUnits * currentStrength * (200 - defense) - 100000);
}

function formatDamage(value) {
  return value == null ? '—' : percent.format(value);
}

function formatSimulatedDamage(units) {
  if (units == null) return '—';
  // Arredonda para centésimos de porcentagem antes de montar o texto.
  const hundredths = Math.floor((units + 5000) / 10000);
  return Math.floor(hundredths / 100).toLocaleString('pt-BR') + ',' + String(hundredths % 100).padStart(2, '0') + '%';
}

function sumKnown(values) {
  return values.every(Number.isFinite) ? values.reduce((total, value) => total + value, 0) : null;
}

function renderCombo(route) {
  const row = element('li', null, 'move combo-card');
  const head = element('div', null, 'move-head');
  head.append(element('h3', route.title));
  if (route.command) head.append(commandView(route.command));
  const wrapper = element('div', null, 'combo-table-scroll');
  wrapper.tabIndex = 0;
  wrapper.setAttribute('role', 'region');
  wrapper.setAttribute('aria-label', 'Etapas do combo ' + route.title);
  const table = element('table', null, 'combo-table');
  const header = table.createTHead().insertRow();
  for (const text of ['Etapa', ...route.stages.map(stage => '#' + stage.id), 'Total']) {
    const cell = element('th', text);
    cell.scope = 'col';
    header.append(cell);
  }
  const body = table.createTBody();
  function addMetric(label, values, total = '—') {
    const tr = body.insertRow();
    const title = element('th', label);
    title.scope = 'row';
    tr.append(title, ...values.map(value => element('td', value)), element('td', total, 'combo-total'));
  }
  const nominal = route.stages.map(baseDamage);
  const estimated = route.stages.map(simulatedDamageUnits);
  const hits = route.stages.map(stage => {
    if (stage.params?.Infinite) return '∞';
    const value = stage.params?.['Hit Count'];
    return /^\d+$/.test(String(value)) ? Number(value) : null;
  });
  addMetric('Golpe', route.stages.map(stage => stage.name));
  addMetric('Dano nominal', nominal.map(formatDamage), formatDamage(sumKnown(nominal)));
  addMetric('Dano simulado', estimated.map(formatSimulatedDamage), formatSimulatedDamage(sumKnown(estimated)));
  addMetric('Hit Count', hits.map(value => value ?? '—'), hits.includes('∞') ? '∞' : sumKnown(hits) ?? '—');
  addMetric('Kawarimi', route.stages.map(stage => stage.params?.['Kawarimi Window'] ?? '—'));
  const flags = [...new Set(route.stages.flatMap(stage => Object.keys(stage.flags).filter(key => stage.flags[key])))];
  for (const flag of flags) addMetric(flag, route.stages.map(stage => stage.flags[flag] ? '✓' : '—'));
  wrapper.append(table);
  row.append(head, wrapper);
  return row;
}

function renderCombos() {
  const needle = searchable(search.value).trim();
  const routes = comboRoutes(current);
  const visible = routes.filter(route => {
    const terms = [route.title, route.command?.text, ...route.stages.flatMap(stage => [
      stage.id, stage.name, ...Object.keys(stage.flags).filter(key => stage.flags[key]),
    ])];
    return (commandFilter.value !== 'with' || route.command) && searchable(terms.join(' ')).includes(needle);
  });
  status.textContent = visible.length ? visible.length + ' de ' + routes.length + ' sequências' : 'Nenhuma sequência corresponde aos filtros.';
  list.replaceChildren(...visible.map(renderCombo));
}

function render() {
  if (!current) return;
  const comboMode = viewMode.value === 'combos';
  if (comboMode) { renderCombos(); return; }
  const needle = searchable(search.value).trim();
  const filter = commandFilter.value;
  const groups = (confirmedChains[current.code] ?? []).map(chain => ({
    ...chain, stages: chain.ids.map(id => current.attacks.find(attack => attack.id === id)),
  })).filter(chain => chain.stages.every(Boolean));
  const grouped = new Map(groups.flatMap(group => group.ids.map(id => [id, group])));
  const cards = current.attacks.filter(attack => !grouped.has(attack.id) || grouped.get(attack.id).ids[0] === attack.id);
  const visible = cards.filter(attack => {
    const group = grouped.get(attack.id);
    const command = group?.command ?? attack.command;
    if (filter === 'with' && !command) return false;
    const terms = (group?.stages ?? [attack]).flatMap(stage => [
      stage.id, stage.name, ...Object.keys(stage.flags).filter(key => stage.flags[key]),
    ]);
    return searchable([command?.text, ...terms].join(' ')).includes(needle);
  });
  status.textContent = visible.length ? visible.length + ' de ' + cards.length + ' fichas · ' + current.attacks.length + ' registros do Workshop' : 'Nenhum golpe corresponde aos filtros.';
  list.replaceChildren(...visible.map(attack => renderAttack(attack, grouped.get(attack.id))));
}

async function readJSON(path) {
  const response = await fetch(path);
  if (!response.ok) throw Error('HTTP ' + response.status);
  return response.json();
}

async function selectCharacter(roster, code) {
  const profile = roster.find(entry => entry.code === code);
  if (!profile) return;
  const request = ++selection;
  for (const button of characterRoster.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.code === code));
  }
  current = null;
  list.replaceChildren();
  search.value = '';
  search.disabled = commandFilter.disabled = true;
  commandFilter.value = 'all';
  status.textContent = 'Carregando golpes…';
  document.querySelector('#character-title').textContent = profile.name;
  document.querySelector('#character-meta').textContent = profile.code + ' · ' + profile.form;
  try {
    if (!cache.has(code)) cache.set(code, await readJSON('data/movesets/' + profile.file));
    if (request !== selection) return;
    if (!Number.isFinite(profile.strength) || profile.strength <= 0) throw Error('Ataque base indisponível');
    current = cache.get(code);
    currentStrength = profile.strength;
    document.querySelector('#character-meta').textContent += ' · Char ID ' + current.editorId + ' · Ataque base ' + currentStrength;
    search.disabled = commandFilter.disabled = false;
    const url = new URL(location.href);
    url.searchParams.set('personagem', code);
    history.replaceState(null, '', url);
    render();
  } catch {
    if (request === selection) status.textContent = 'Não foi possível carregar os golpes deste personagem.';
  }
}

async function start() {
  const { characters } = await readJSON('data/movesets/index.json');
  const roster = [...characters].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  for (const profile of roster) {
    const button = element('button', null, 'portrait-choice');
    button.type = 'button';
    button.dataset.code = profile.code;
    button.setAttribute('aria-pressed', 'false');
    const portrait = element('img');
    portrait.src = 'assets/portraits/' + profile.code + '.png';
    portrait.alt = '';
    portrait.width = portrait.height = 52;
    button.setAttribute('aria-label', profile.name);
    button.title = profile.name;
    button.append(portrait);
    button.addEventListener('click', () => {
      selectCharacter(roster, profile.code);
      if (matchMedia('(max-width: 760px)').matches) {
        const heading = document.querySelector('#character-title');
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({ block: 'start' });
      }
    });
    characterRoster.append(button);
  }
  document.querySelector('#roster-count').textContent = roster.length + ' listas catalogadas';
  const requested = new URLSearchParams(location.search).get('personagem');
  const initial = roster.some(profile => profile.code === requested) ? requested : roster[0].code;
  search.addEventListener('input', render);
  commandFilter.addEventListener('change', render);
  viewMode.addEventListener('change', render);
  defenseSelect.addEventListener('change', render);
  await selectCharacter(roster, initial);
}

start().catch(() => { status.textContent = 'Não foi possível carregar o catálogo de movesets.'; });
