'use strict';

const $ = selector => document.querySelector(selector);
const FPS = 30;
const GROUPS = {
  combo: 'Combo', simples: 'Combo simples', aereo: 'Combo aéreo', outros: 'Outros golpes', jutsu: 'Jutsu', extra: 'Extra-hit',
};
const GROUP_NOTES = { outros: 'O Workshop não diz em que situação eles saem.' };
// Descrições só para as flags com efeito já documentado no projeto.
const FLAG_INFO = {
  'Break Defense': ['Quebra defesa', 'Quebra a guarda do oponente.'],
  'Damage on Defense': ['Dano na defesa', 'Causa dano mesmo defendido.'],
  'Unkawarimable': ['Sem Kawarimi', 'Não pode ser evitado com Kawarimi.'],
  'Hit Fallen': ['Acerta caído', 'Acerta o oponente no chão.'],
  'Without Wall KB': ['Sem recuo na parede', 'Não empurra o alvo contra a parede.'],
  'Undefendable': ['Indefensável'], 'Damage on Counter Attack': ['Dano no contra-ataque'], 'Anti Counter': ['Anticontra-ataque'],
  'Follow up': ['Continuação'], 'Side Extra-Hit': ['Extra-hit lateral'], 'Up Extra-Hit': ['Extra-hit para cima'], 'Down Extra-Hit': ['Extra-hit para baixo'],
  'Backdash': ['Recuo'], 'Ground': ['Chão'], 'Air': ['Ar'], 'Up': ['Cima'], 'Down': ['Baixo'], 'Front': ['Frente'], 'Back': ['Trás'],
  'Hit Stop Only on the Enemy': ['Pausa só no oponente'], 'Never Bounce off the Enemy': ['Nunca quica no oponente'],
  'Always Bounce off the Enemy': ['Sempre quica no oponente'], 'Hit Fainted': ['Acerta desmaiado'],
};
const FLAG_GROUPS = [
  ['Defesa', ['Break Defense', 'Damage on Defense', 'Undefendable', 'Unkawarimable', 'Damage on Counter Attack', 'Anti Counter']],
  ['Extra-hit e continuação', ['Side Extra-Hit', 'Up Extra-Hit', 'Down Extra-Hit', 'Follow up', 'Backdash']],
  ['Contato', ['Hit Fallen', 'Hit Fainted', 'Without Wall KB', 'Hit Stop Only on the Enemy', 'Never Bounce off the Enemy', 'Always Bounce off the Enemy']],
  ['Direção e posição', ['Ground', 'Air', 'Up', 'Down', 'Front', 'Back']],
];

let data;
let moves = [];
let actions = {};
let byCode = {};
let individual = [];
const state = { view: 'golpes', code: 'ANK', move: null, tab: 0, sort: 'damage', desc: true, limit: 100, stage: 0, anm: 0 };
const fileCache = new Map();

// ---------- utilidades
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter(child => child != null && child !== false));
  return node;
}
const plain = text => String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const number = (value, digits = 2) => value == null ? '—' : value.toLocaleString('pt-BR', { maximumFractionDigits: digits });
const plural = (count, one, many) => number(count) + ' ' + (count === 1 ? one : many);
const toMs = frames => frames == null ? null : Math.round(frames * 1000 / FPS);
const speedText = (frames, minimum) => frames == null ? '—' : frames === 0 ? 'imediato' : (minimum ? 'a partir de ' : '') + toMs(frames) + ' ms';

// Dano em unidades inteiras (10^-6 %) para a soma não acumular erro de arredondamento.
// O dano medido no jogo já inclui o ataque do personagem; a defesa muda o valor em linha reta (200 - defesa).
const targetDefense = () => 200 - Number($('#defense').value);
function stageUnits(move, index) {
  if (move.measured) return pctUnits(move.measured[index][1], index === move.stages.length - 1 ? move.test?.poison : 0);
  return Math.round((move.stages[index].damage ?? 0) * 10000) * (move.group === 'jutsu' ? 100 : byCode[move.code].strength) * targetDefense();
}
const stageHits = (move, index) => move.measured ? move.measured[index][0] : move.stages[index].hits ?? 0;
const moveHits = move => move.stages.reduce((total, _, index) => total + stageHits(move, index), 0);
const hitsText = (move, index) => {
  const landed = stageHits(move, index), stored = move.stages[index].hits;
  return move.measured && move.stages[index].damage && stored != null && landed !== stored ? number(landed) + ' (' + number(stored) + ' gravados)' : number(landed);
};
const unitsToPercent = units => Math.floor((units + 5000) / 10000) / 100;
function percent(units, digits = 2) {
  return unitsToPercent(units).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + '%';
}
const moveUnits = move => move.stages.reduce((total, _, index) => total + stageUnits(move, index), 0);
// Dano no mod: do golpe trocado (medido) ou o original com a mudança que o mod fez em cada ação. null = igual ao original.
function modDamage(move) {
  const swap = LabMod.swap(move.code, move.ids);
  if (swap) return { text: LabMod.r1Damage(swap).text, name: swap.name };
  if (!move.ids.some(id => LabMod.scale(move.code, id) !== 1)) return null;
  return { text: percent(move.stages.reduce((total, _, index) => total + stageUnits(move, index) * LabMod.scale(move.code, move.ids[index]), 0)) };
}
// O veneno é uma parte fixa do dano: não muda com a defesa.
const pctUnits = (value, poison = 0) => Math.round((value - poison) * 10000) * targetDefense() + Math.round(poison * 10000) * 100;
// test: low (menor total visto), button ([aperta|segura|carrega|contra, total com poucos toques]), awakening, charge ({ total, breaks }) e breaks (quebra sem carga).
const chargeText = move => move.test?.charge ? percent(pctUnits(move.test.charge.total, move.test.charge.poison)) + ' com a carga completa' : null;
function testNotes(move) {
  const test = move.test ?? {};
  return [
    move.measured ? null : 'Dano calculado pelo valor gravado: ' + (move.measured === null ? 'este golpe ainda não foi medido no jogo.' : 'esta ação não foi medida sozinha.'),
    test.poison ? 'Inclui ' + number(test.poison) + '% de veneno, que tira vida aos poucos e ignora a defesa.' : null,
    test.awakening ? 'Só sai com o awakening ativo, e foi medido assim.' : null,
    test.charge ? 'Jutsu com carga: segure ○ para encher a barra. ' + (test.charge.breaks ? (test.breaks ? 'Quebra a defesa com ou sem carga.' : 'Carregado por completo, quebra a defesa.') : test.breaks ? 'Só quebra a defesa sem carga.' : 'Não quebrou a defesa nos testes, nem carregado.') : null,
    test.button?.[0] === 'carrega' ? 'Golpe carregado: segure ○ e solte.' : test.button?.[0] === 'contra' ? 'Só acertou com o oponente atacando.' : test.button ? 'Dano ' + (test.button[0] === 'segura' ? 'segurando' : 'apertando') + ' ○ até o fim' + (test.button[1] ? '. Com poucos toques cai para ' + percent(pctUnits(test.button[1])) : '') + '.' : null,
    test.separate ? 'No ar, cada parte acertou em um teste diferente, porque depende da altura do alvo.' : null,
    test.low != null ? 'Nos testes foi de ' + percent(pctUnits(test.low, test.poison)) + ' a ' + percent(moveUnits(move)) + ', conforme a distância ou o sorteio do golpe.' : null,
  ].filter(Boolean);
}
const hasFlag = (action, flag) => action.flags.includes(flag);
const flagLabel = flag => FLAG_INFO[flag]?.[0] ?? flag;
const moveTitle = move => move.namePt ?? move.name;
function actionTitle(action) {
  if (action.namePt) return action.namePt;
  const special = action.name.match(/^\((.+)\)$/)?.[1];
  if (!special) return action.name;
  return special.replace('Base Combo', 'Golpe base').replace('Extra-Hit Side', 'Extra-hit lateral').replace('Extra-Hit Up', 'Extra-hit para cima')
    .replace('Extra-Hit Down', 'Extra-hit para baixo').replace(/Ultimate Jutsu (\d) Buff/, 'Ougi $1 (melhoria)').replace('Ultimate Jutsu', 'Ougi').replace('JanKenPon', 'Jan-ken-pon');
}

// ---------- comandos
function commandView(command) {
  const keys = command.replace(/ \(.*\)/, '');
  return keys ? LabPad.view(keys) : el('span', { class: 'muted', text: 'Sem comando' });
}
function moveNote(move) {
  if (move.group === 'jutsu') return 'Consome chakra' + (chakra(move) ? ' (' + number(chakra(move)) + ')' : '');
  return move.group === 'aereo' ? 'Pulando' : '';
}
const chakra = move => move.stages.reduce((total, action) => total + (action.chakra ?? 0), 0);
const breakStages = move => move.stages.flatMap((action, index) => hasFlag(action, 'Break Defense') ? [index + 1] : []);
const stageList = list => (list.length > 1 ? 'golpes ' : 'golpe ') + list.join(' e ').replace(/ e (?=.* e )/g, ', ');
const breakChip = text => el('span', { class: 'chip chip-break', title: 'Break Defense: quebra a guarda do oponente' }, text ?? 'Quebra defesa');
// Vale a regra do que acerta (a ação ou o objeto que ela lança), não só a flag da ação.
const noKawarimi = (move, index) => data.kawarimi[move.kawarimi[index]] === 'impossível';
const noKawarimiStages = move => move.stages.flatMap((_, index) => noKawarimi(move, index) ? [index + 1] : []);
const kawarimiChip = text => el('span', { class: 'chip chip-kaw', title: 'Não pode ser evitado com Kawarimi' }, text ?? 'Sem Kawarimi');
// Golpes que no jogo original não aceitam Kawarimi e no mod passaram a aceitar.
const freed = (move, index) => noKawarimi(move, index) && Boolean(LabMod.kawarimi(move.code, move.ids[index]));
const freedStages = move => move.stages.flatMap((_, index) => freed(move, index) ? [index + 1] : []);
const freedChip = (move, list) => {
  const blocked = noKawarimiStages(move).length;
  return LabMod.chip('mod', 'Mod: Kawarimi ativo' + (list && list.length < blocked ? ' no ' + stageList(list) : ''), 'No jogo original não dava para usar Kawarimi. No mod dá.');
};
const kawarimiPair = (chip, move, list, one) => list.length ? el('span', { class: 'mv-kaw-pair' }, chip, freedChip(move, one ? null : list)) : chip;
// Ação que agarra, pelo campo de arremesso do jogo. A Unk 4 sozinha não serve: jutsus e contra-ataques também têm.
const isThrow = (move, index) => Boolean(data.throws[move.code]?.includes(move.ids[index]));
const throwStages = move => move.stages.flatMap((_, index) => isThrow(move, index) ? [index + 1] : []);
const throwName = move => move.group === 'aereo' ? 'Throw aéreo' : 'Throw';
const throwChip = text => el('span', { class: 'chip chip-throw', title: 'Agarra o oponente' }, text ?? 'Throw');
const throwLabel = move => throwStages(move)[0] > 1 ? chipText(throwName(move), move, throwStages(move)) : throwName(move);
const throwInfo = (move, index) => move.group === 'aereo' ? 'Só completa com o oponente no ar.'
  : hasFlag(move.stages[index], 'Unk 4') ? 'Pega também quem está defendendo.' : 'A defesa segura: a ação não tem a Unk 4.';
// Quando só parte da sequência tem a marca, a tag diz quais golpes.
const chipText = (label, move, list) => list.length < move.stages.length ? label + ': ' + stageList(list) : label;
const unreadObject = (move, index) => hasFlag(move.stages[index], 'Unkawarimable') && data.kawarimi[move.kawarimi[index]].startsWith('objeto');
const flagInfo = (move, flag, indexes) => flag === 'Unkawarimable' && indexes.every(index => unreadObject(move, index))
  ? 'Marcada na ação, mas quem acerta é um objeto com regra ainda não lida.' : FLAG_INFO[flag]?.[1];

// ---------- navegação
function writeUrl(push) {
  const query = new URLSearchParams({ personagem: state.code });
  if (state.view !== 'golpes') query.set('ver', state.view);
  if (state.move) query.set('golpe', state.move.key);
  const url = '?' + query;
  if (url !== location.search) history[push ? 'pushState' : 'replaceState'](null, '', url);
}
function readUrl() {
  const query = new URLSearchParams(location.search);
  state.code = byCode[query.get('personagem')] ? query.get('personagem') : 'ANK';
  state.view = ['golpes', 'tabela', 'anm'].includes(query.get('ver')) ? query.get('ver') : 'golpes';
  state.move = findMove(state.code, query.get('golpe'));
  state.tab = 0;
  render();
}
function findMove(code, key) {
  if (!key) return null;
  return moves.find(move => move.code === code && move.key === key)
    ?? (actions[code]?.[key] ? singleMove(code, Number(key)) : null);
}
function singleMove(code, id) {
  const action = actions[code][id];
  return { code, group: action.condition === 'Extra-Hit' ? 'extra' : 'acao', namePt: actionTitle(action), name: action.name, command: action.command,
    ids: [id], key: String(id), stages: [action], first: action.first, kawarimi: [action.kawarimi], contacts: null, window: null };
}
function setView(view) {
  state.view = view;
  if (view === 'anm' && !state.move) state.move = moves.find(move => move.code === state.code);
  if (view !== 'anm') state.move = null;
  state.stage = state.anm = 0;
  writeUrl(true);
  render();
}
function selectCharacter(code) {
  state.code = code;
  state.move = state.view === 'anm' ? moves.find(move => move.code === code) : null;
  state.stage = state.anm = 0;
  writeUrl(true);
  render();
}
function openMove(move, tab = 0) {
  state.move = move;
  state.code = move.code;
  state.tab = tab;
  writeUrl();
  if (state.view === 'golpes') renderCharacter();
  renderPanel();
  $('#panel').focus({ preventScroll: true });
}
function closePanel() {
  const key = state.move?.key;
  state.move = null;
  writeUrl();
  if (state.view === 'golpes') renderCharacter();
  renderPanel();
  (document.querySelector(`#view-${state.view} [data-move="${state.code}:${key}"]`))?.focus({ preventScroll: true });
}
function render() {
  for (const button of document.querySelectorAll('.mv-views button')) {
    if (button.dataset.view === state.view) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  }
  for (const view of ['golpes', 'tabela', 'anm']) $('#view-' + view).hidden = view !== state.view;
  $('.mv-defense').hidden = state.view === 'anm';
  if (state.view === 'golpes') renderCharacter();
  if (state.view === 'tabela') renderTable();
  if (state.view === 'anm') renderAnm();
  renderPanel();
}

// ---------- tela 1: golpes do personagem
function renderRoster() {
  const needle = plain($('#roster-search').value).trim();
  LabRoster.render($('#roster'), data.characters.filter(c => plain(c.name + ' ' + c.form + ' ' + c.code).includes(needle)), state.code, code => {
    selectCharacter(code);
    if (matchMedia('(max-width: 760px)').matches) $('#hero').scrollIntoView({ block: 'start' });
  });
}
function renderCharacter() {
  for (const button of document.querySelectorAll('.mv-portrait')) button.setAttribute('aria-pressed', String(button.dataset.code === state.code));
  const character = byCode[state.code];
  const own = moves.filter(move => move.code === state.code);
  const attacks = own.filter(move => move.group !== 'jutsu');
  const strongest = attacks.reduce((best, move) => moveUnits(move) > moveUnits(best) ? move : best);
  const fastest = attacks.filter(move => move.first != null && move.group !== 'aereo').reduce((best, move) => !best || move.first < best.first ? move : best, null);
  const breakers = own.filter(move => breakStages(move).length);
  const unavoidable = own.filter(move => noKawarimiStages(move).length);
  const highlight = (label, value, name, action) => el('button', { type: 'button', class: 'mv-stat', onclick: action, disabled: !action }, el('span', { text: label }), el('strong', { text: value }), el('small', { text: name }));
  $('#hero').replaceChildren(
    el('img', { src: 'assets/portraits/' + state.code + '.png', alt: '', width: 84, height: 84 }),
    el('div', { class: 'mv-hero-name' }, el('h2', { text: character.name }), el('p', { text: (character.form === 'Base' ? 'Forma base' : 'Forma ' + character.form) + ' · Ataque ' + character.strength })),
    el('div', { class: 'mv-stats' },
      highlight('Maior dano', percent(moveUnits(strongest)), moveTitle(strongest), () => openMove(strongest)),
      fastest && highlight('Mais rápido no chão', speedText(fastest.first), moveTitle(fastest), () => openMove(fastest)),
      highlight('Quebram defesa', String(breakers.length), breakers.length ? 'Ver na tabela' : 'Nenhum golpe com a flag', breakers.length ? () => {
        resetFilters(); $('#f-char').value = state.code; $('#f-break').checked = true; setView('tabela');
      } : null),
      highlight('Sem Kawarimi', String(unavoidable.length), unavoidable.length ? 'Ver na tabela' : 'Nenhum golpe', unavoidable.length ? () => {
        resetFilters(); $('#f-char').value = state.code; $('#f-nokaw').checked = true; setView('tabela');
      } : null)));
  renderMod();
  let index = 0;
  $('#groups').replaceChildren(...['combo', 'simples', 'aereo', 'outros', 'jutsu'].map(group => {
    const list = own.filter(move => move.group === group);
    if (!list.length) return null;
    return el('section', { class: 'mv-group mv-group-' + group }, el('h3', { text: GROUPS[group] }),
      GROUP_NOTES[group] ? el('p', { class: 'muted', text: GROUP_NOTES[group] }) : null,
      el('ol', {}, list.map(move => moveRow(move, ++index))));
  }).filter(Boolean), ...r1Group(index + 1));
}
// O R1 com a aura ligada só existe no mod, então o dano dele não é o do jogo original.
function r1Group(index) {
  const { r1 } = LabMod.profile(state.code);
  if (!r1 || r1.review) return [];
  const { move: own, original } = r1, damage = LabMod.r1Damage(r1);
  const base = original && moves.find(move => move.code === original.code && move.key === original.key);
  const units = base ? base.stages.slice(0, original.stages).reduce((total, _, at) => total + stageUnits(base, at), 0) : 0;
  const owner = code => code === state.code ? '' : ' de ' + byCode[code].name + (byCode[code].form === 'Base' ? '' : ' LVL 2');
  return [el('section', { class: 'mv-group mv-group-r1' }, el('h3', { text: 'R1 no Awakening' }), el('p', { class: 'muted', text: 'Só existe no mod.' }),
    el('div', { class: 'mv-r1' }, el('span', { class: 'mv-index', text: index }),
      el('div', { class: 'mv-row-main' }, el('span', { class: 'mv-name', text: r1.name ?? actionTitle(actions[own.code][own.act]) }),
        el('span', { class: 'mv-row-command' }, LabPad.view('R1'), el('small', { text: 'Com a aura ligada' + (r1.uses ? ' · ' + plural(r1.uses, 'uso', 'usos') + ' por aura' : '') })),
        el('span', { class: 'mv-chips' }, LabMod.chip('aura', r1.type))),
      el('span', { class: 'mv-damage' }, el('small', { text: r1.damage && !r1.damage.none ? 'Dano no mod' : 'Dano' }), el('strong', { class: damage.short ? 'is-text' : null, text: damage.text })),
      el('div', { class: 'mv-r1-text' }, el('p', { text: r1.text }),
        damage.note ? el('p', { class: 'muted', text: damage.note }) : null,
        !r1.damage ? el('p', { class: 'muted', text: 'O dano no mod ainda não foi medido.' + (base ? ' No jogo original, o golpe' + owner(original.code) + ' tira ' + percent(units) + ', sem Awakening.' : '') }) : null,
        own ? el('button', { type: 'button', class: 'mv-link', onclick: () => openAct(own.code, own.act) }, 'Ver o golpe' + owner(own.code) + ' →') : null)))];
}
// O que o mod mudou no personagem, com o valor original ao lado.
const moveWith = (code, id) => moves.filter(move => move.code === code && move.ids.includes(id)).sort((a, b) => a.ids.length - b.ids.length)[0] ?? singleMove(code, id);
const openAct = (code, id) => {
  const move = moveWith(code, id);
  openMove(move, move.stages.length > 1 ? move.ids.indexOf(id) + 1 : 0);
  if (matchMedia('(max-width: 900px)').matches) $('#panel').scrollIntoView({ block: 'start' });
};
let modOpen = matchMedia('(min-width: 901px)').matches;
function renderMod() {
  const code = state.code, mod = LabMod.profile(code), changed = mod.moves.filter(LabMod.isChange), kaw = LabMod.kawarimiCount(code);
  const commands = mark => {
    const seen = new Map();
    for (const id of mark.acts) { const move = moveWith(code, id), command = actions[code][id].command, air = move.group === 'aereo'; if (command) seen.set(command + air, el('span', { class: 'mv-row-command' }, commandView(command), air ? el('small', { text: 'no ar' }) : null)); }
    const list = [...seen.values()];
    return list.length > 6 ? [el('span', { text: 'Vários golpes' })] : list;
  };
  const list = (title, marks) => marks.length ? el('div', {}, el('h4', { text: title }), el('ul', { class: 'mod-list' }, marks.map(mark => el('li', {}, el('button', { type: 'button', onclick: () => openAct(code, mark.acts[0]) },
    el('span', { class: 'mod-head' }, el('strong', { text: mark.label }), commands(mark)),
    el('span', { class: 'mod-was', text: 'Original: ' + mark.before }), el('span', { class: 'mod-now', text: 'Mod: ' + mark.after })))))) : null;
  const r1 = mod.r1, notes = mod.effects.filter(item => item.group !== 'Vida' && item.group !== 'Chakra');
  const own = r1?.move;
  $('#mod').replaceChildren(el('details', { class: 'mod-box', open: modOpen, ontoggle: event => { modOpen = event.target.open; } },
    el('summary', {}, el('h3', { text: 'O que mudou no mod' }), el('span', { text: [changed.length ? plural(changed.length, 'mudança em golpes', 'mudanças em golpes') : 'nenhum golpe trocado', kaw ? 'Kawarimi em ' + plural(kaw, 'ação', 'ações') : null, mod.auras.length ? null : 'não usa a barra de Awakening'].filter(Boolean).join(' · ') })),
    el('div', { class: 'mod-body' },
      el('div', {}, LabMod.auraTables(code), mod.base.length ? LabMod.table('Outras mudanças', mod.base) : null, !mod.auras.length && !mod.base.length ? el('p', { class: 'muted', text: 'Os valores gerais deste personagem são os do jogo original.' }) : null),
      el('div', {},
        r1 ? el('div', { class: 'mod-r1' }, el('h4', { text: 'R1 durante o Awakening' }), el('p', { text: r1.text }),
          r1.uses ? el('p', { class: 'muted', text: plural(r1.uses, 'uso', 'usos') + ' por aura' + (r1.spend ? r1.spend === 'nada' ? ', sem gastar a barra' : ' · cada uso gasta ' + r1.spend : '') }) : null,
          own ? el('p', {}, el('button', { type: 'button', class: 'mv-link', onclick: () => openAct(own.code, own.act) }, 'Ver o golpe' + (own.code === code ? '' : ' em ' + byCode[own.code].name + (byCode[own.code].form === 'Base' ? '' : ' LVL 2')) + ' →')) : null,
          el('p', {}, el('a', { href: 'r1.html?personagem=' + code, text: 'Como funciona o R1 →' }))) : null,
        list('Golpes que mudaram', changed.filter(mark => mark.when === 'sempre')), list('Golpes que mudam no Awakening', changed.filter(mark => mark.when === 'aura')),
        kaw ? el('p', { class: 'muted', text: 'O Kawarimi mudou em ' + plural(kaw, 'ação', 'ações') + '. Abra cada golpe para ver a regra original e a do mod.' }) : null,
        notes.length ? el('details', { class: 'mod-more' }, el('summary', { text: 'Explicação completa' }), el('ul', {}, notes.map(item => el('li', { text: (item.level ? item.level + ': ' : '') + item.text })))) : null))));
}
// No painel: cada mudança do golpe, original e mod.
function modSection(move, only) {
  const marks = LabMod.marks(move.code, only == null ? move.ids : [move.ids[only]]);
  if (!marks.length) return null;
  return el('section', { class: 'mv-sec' }, LabMod.table('Original × mod', marks.map(mark => [
    mark.label + (mark.when === 'aura' ? ' (Awakening)' : '') + (only == null && mark.stages.length < move.stages.length ? ', ' + stageList(mark.stages) : ''), mark.before, mark.native ? mark.before : mark.after])),
  marks.find(mark => mark.damage?.date) ? el('p', { class: 'muted', text: 'Dano no mod: ' + LabMod.r1Damage(marks.find(mark => mark.damage)).text + '. ' + LabMod.r1Damage(marks.find(mark => mark.damage)).note }) : null,
  marks.some(mark => mark.lab) ? el('p', { class: 'muted', text: 'Os dois valores de dano da tabela vêm do mesmo teste do Lab. O original pode ser diferente do que aparece nesta página, medido em outra situação.' }) : null,
  marks.some(mark => mark.label === 'Dano' && !mark.lab) ? el('p', { class: 'muted', text: 'O dano no mod é o original desta página com a mudança feita no golpe, sem Awakening. Os detalhes abaixo são do original.' }) :
  marks.some(mark => mark.name) ? el('p', { class: 'muted', text: 'Os números abaixo são do golpe original.' }) : marks.some(LabMod.isChange) ? el('p', { class: 'muted', text: 'O dano desta página continua sendo o do jogo original, sem Awakening.' }) : null);
}
const kawarimiRow = (move, index, label) => {
  const change = LabMod.kawarimi(move.code, move.ids[index]);
  return [label, change ? [el('span', { class: 'mod-kaw-old', text: change[0] }), el('span', { class: 'mod-kaw-new', text: 'mod: ' + change[1] })] : data.kawarimi[move.kawarimi[index]]];
};
function moveRow(move, index) {
  const open = state.move?.key === move.key;
  const breaks = breakStages(move), blocked = noKawarimiStages(move), grabs = throwStages(move), mod = LabMod.chips(move.code, move.ids), swap = modDamage(move);
  return el('li', {}, el('button', { type: 'button', class: 'mv-row', 'data-move': move.code + ':' + move.key, 'aria-expanded': String(open), 'aria-controls': 'panel', onclick: () => open ? closePanel() : openMove(move) },
    el('span', { class: 'mv-index', text: index }),
    el('span', { class: 'mv-row-main' }, el('span', { class: 'mv-name', text: moveTitle(move) }), swap?.name ? el('span', { class: 'mv-swap', text: 'No mod: ' + swap.name }) : null,
      el('span', { class: 'mv-row-command' }, commandView(move.command), moveNote(move) ? el('small', { text: moveNote(move) }) : null),
      breaks.length || blocked.length || grabs.length || mod.length ? el('span', { class: 'mv-chips' }, grabs.length ? throwChip(throwLabel(move)) : null, breaks.length ? breakChip(chipText('Quebra defesa', move, breaks)) : null,
        blocked.length ? kawarimiPair(kawarimiChip(chipText('Sem Kawarimi', move, blocked)), move, freedStages(move)) : null, mod) : null),
    swap ? el('span', { class: 'mv-damage' }, el('small', { text: 'Original' }), el('span', { class: 'mv-was', text: percent(moveUnits(move)) }), el('small', { text: 'Dano no mod' }), el('strong', { class: 'mv-now', text: swap.text }))
      : el('span', { class: 'mv-damage' }, el('small', { text: 'Dano' }), el('strong', { text: percent(moveUnits(move)) }), move.test?.charge ? el('small', { class: 'mv-charge', text: chargeText(move) }) : null),
    el('span', { class: 'mv-arrow', 'aria-hidden': 'true', text: '›' })));
}

// ---------- painel de detalhes
const section = (title, ...content) => el('section', { class: 'mv-sec' }, el('h4', { text: title }), ...content);
const facts = rows => el('dl', { class: 'mv-facts' }, rows.filter(Boolean).map(([label, value, hint]) => el('div', {}, el('dt', {}, label, hint ? el('small', { text: hint }) : null), el('dd', {}, value))));

function renderPanel() {
  const panel = $('#panel');
  const move = state.view === 'anm' ? null : state.move;
  panel.hidden = !move;
  $('#workspace').classList.toggle('is-open', Boolean(move) && state.view === 'golpes');
  document.body.classList.toggle('mv-panel-open', Boolean(move));
  if (!move) return;
  // Na tela de golpes o painel divide o espaço com a lista; na tabela ele abre por cima.
  (state.view === 'golpes' ? $('#workspace') : $('main')).append(panel);
  panel.classList.toggle('is-drawer', state.view !== 'golpes');
  const character = byCode[move.code];
  const many = move.stages.length > 1, swap = modDamage(move);
  const tabs = many ? [GROUPS[move.group] === 'Jutsu' ? 'Jutsu completo' : 'Combo completo', ...move.stages.map((_, index) => 'Golpe ' + (index + 1))] : null;
  const select = index => { state.tab = index; renderPanel(); $('#panel [aria-selected="true"]')?.focus(); };
  panel.replaceChildren(
    el('header', { class: 'mv-panel-head' },
      el('div', {}, el('p', { class: 'muted', text: character.name + (character.form === 'Base' ? '' : ' · ' + character.form) + ' · ' + (GROUPS[move.group] ?? 'Ação') }),
        el('h3', { id: 'panel-title', text: moveTitle(move) }),
        el('p', { class: 'mv-original', text: [move.namePt && move.name !== move.namePt && !move.name.startsWith('(') ? move.name : null, move.nameJp].filter(Boolean).join(' · ') }),
        el('div', { class: 'mv-row-command' }, commandView(move.command), moveNote(move) ? el('small', { text: moveNote(move) }) : null)),
      el('button', { type: 'button', class: 'mv-close', 'aria-label': 'Fechar detalhes', onclick: closePanel, text: '×' }),
      swap ? el('div', { class: 'mv-total mv-total-mod' }, el('strong', { text: swap.text }), el('span', { text: swap.name ? 'no mod: ' + swap.name : 'de dano no mod' })) : '',
      swap ? el('div', { class: 'mv-total mv-total-was' }, el('strong', { text: percent(moveUnits(move)) }), el('span', { text: 'de dano no jogo original' })) :
      el('div', { class: 'mv-total' }, el('strong', { text: percent(moveUnits(move)) }), el('span', { text: move.test?.charge ? 'de dano na vida, sem carga' : 'de dano na vida' })),
      move.test?.charge ? el('div', { class: 'mv-total mv-total-charge' }, el('strong', { text: percent(pctUnits(move.test.charge.total, move.test.charge.poison)) }), el('span', { text: 'com a carga completa' })) : '',
      ...testNotes(move).map(text => el('p', { class: 'mv-damage-note', text }))),
    tabs ? el('div', { class: 'mv-tabs', role: 'tablist', 'aria-label': 'Partes do golpe' }, tabs.map((label, index) => el('button', {
      type: 'button', role: 'tab', id: 'tab-' + index, 'aria-controls': 'tab-body', 'aria-selected': String(index === state.tab), tabindex: index === state.tab ? 0 : -1, onclick: () => select(index),
      onkeydown: event => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (step) { event.preventDefault(); select((state.tab + step + tabs.length) % tabs.length); }
      },
    }, label, index && hasFlag(move.stages[index - 1], 'Break Defense') ? el('i', { class: 'dot', title: 'Quebra defesa' }) : null,
    index && noKawarimi(move, index - 1) ? el('i', { class: 'dot dot-kaw', title: 'Sem Kawarimi' }) : null,
    index && isThrow(move, index - 1) ? el('i', { class: 'dot dot-throw', title: 'Throw' }) : null))) : '',
    el('div', { class: 'mv-panel-body', id: 'tab-body', role: tabs ? 'tabpanel' : null, 'aria-labelledby': tabs ? 'tab-' + state.tab : null },
      many && state.tab === 0 ? comboDetails(move) : stageDetails(move, many ? state.tab - 1 : 0),
      el('button', { type: 'button', class: 'secondary mv-anm-link', onclick: () => openAnm(move, Math.max(0, state.tab - 1)), text: 'Ver animação (ANM) →' })));
}
function openAnm(move, stage) {
  state.view = 'anm'; state.move = move; state.code = move.code; state.stage = stage; state.anm = 0;
  writeUrl(true); render(); scrollTo({ top: $('.mv-bar').offsetTop });
}
function comboDetails(move) {
  const units = move.stages.map((_, index) => stageUnits(move, index));
  const peak = Math.max(...units, 1);
  const hits = moveHits(move);
  const active = data.flags.filter(flag => move.stages.some(action => hasFlag(action, flag)));
  const known = FLAG_GROUPS.flatMap(([, flags]) => flags).filter(flag => active.includes(flag));
  const where = flag => stageList(move.stages.flatMap((action, index) => hasFlag(action, flag) ? [index + 1] : []));
  return [
    throwStages(move).length ? el('p', { class: 'mv-callout' }, throwChip(throwName(move)), ' no ' + stageList(throwStages(move)) + ' da sequência. ' + throwInfo(move, throwStages(move)[0] - 1)) : null,
    breakStages(move).length ? el('p', { class: 'mv-callout' }, breakChip(), ' no ' + stageList(breakStages(move)) + ' da sequência.') : null,
    noKawarimiStages(move).length ? el('p', { class: 'mv-callout' }, kawarimiPair(kawarimiChip(), move, freedStages(move)), ' no ' + stageList(noKawarimiStages(move)) + ' da sequência.') : null,
    modSection(move),
    section('Dano por golpe', el('table', { class: 'mv-mini' },
      el('thead', {}, el('tr', {}, ['Golpe', 'Hits', 'Por hit', 'Dano'].map(text => el('th', { scope: 'col', text })))),
      el('tbody', {}, move.stages.map((action, index) => el('tr', {},
        el('th', { scope: 'row' }, String(index + 1), isThrow(move, index) ? throwChip() : null, hasFlag(action, 'Break Defense') ? breakChip() : null, noKawarimi(move, index) ? kawarimiPair(kawarimiChip(), move, freed(move, index) ? [index + 1] : [], true) : null),
        el('td', { text: hitsText(move, index) }), el('td', { text: perHit(move, index) }),
        el('td', {}, percent(units[index]), el('i', { class: 'bar', style: 'width:' + units[index] / peak * 100 + '%' }))))),
      el('tfoot', {}, el('tr', {}, el('th', { scope: 'row', text: 'Total' }), el('td', { text: number(hits) }), el('td'), el('td', { text: percent(moveUnits(move)) }))))),
    section('Ritmo', facts([
      ['Golpes na sequência', number(move.stages.length)], ['Hits somados', number(hits)],
      ['Primeiro acerto', move.first == null ? '—' : speedText(move.first, move.stages[0].minimum) + ' (' + plural(move.first, 'quadro', 'quadros') + ')', move.first == null ? 'O primeiro golpe não tem caixa de acerto própria.' : null],
      chakra(move) ? ['Chakra', number(chakra(move))] : null])),
    kawarimiSection(move),
    section('Attack Flags', facts(known.map(flag => [flagLabel(flag), where(flag), flagInfo(move, flag, move.stages.flatMap((action, index) => hasFlag(action, flag) ? [index] : []))]))),
    move.unlisted ? el('p', { class: 'muted', text: 'Este golpe existe no Workshop, mas não está na lista de combos conferida do projeto.' }) : null,
  ].filter(Boolean);
}
const perHit = (move, index) => stageHits(move, index) && stageUnits(move, index) ? percent(stageUnits(move, index) / stageHits(move, index)) : '—';
function kawarimiSection(move) {
  return section('Kawarimi', facts([
    ...move.kawarimi.map((_, index) => kawarimiRow(move, index, move.stages.length > 1 ? 'Golpe ' + (index + 1) : 'Regra')),
    move.contacts != null ? ['Contatos medidos', number(move.contacts), 'Cada contato é uma nova chance de Kawarimi.'] : null,
    move.window != null ? ['Janela somada', number(move.window) + ' ms'] : null]),
  el('p', {}, el('a', { href: 'kawarimi.html', text: 'Entender a chance de Kawarimi →' })));
}
function stageDetails(move, index) {
  const action = move.stages[index];
  const active = FLAG_GROUPS.map(([title, flags]) => [title, flags.filter(flag => hasFlag(action, flag))]).filter(([, flags]) => flags.length);
  const unknown = action.flags.filter(flag => flag.startsWith('Unk ') );
  return [
    el('p', { class: 'mv-callout' }, el('strong', { text: actionTitle(action) }), el('span', { class: 'muted', text: 'ação #' + move.ids[index] }), isThrow(move, index) ? throwChip(throwName(move)) : null, hasFlag(action, 'Break Defense') ? breakChip() : null, noKawarimi(move, index) ? kawarimiPair(kawarimiChip(), move, freed(move, index) ? [index + 1] : [], true) : null,
      isThrow(move, index) ? el('span', { text: throwInfo(move, index) }) : null),
    modSection(move, index),
    section('Dano', facts([
      ['Dano do golpe', percent(stageUnits(move, index))], ['Hits que acertam', hitsText(move, index)], ['Dano por hit', perHit(move, index), 'Média, quando os hits têm danos diferentes.'],
      ['Valor gravado no golpe', number(action.damage * 100, 3) + '%', 'É o que o Modding Workshop mostra. Objetos, explosões e jutsus usam outro valor no jogo.']])),
    section('Acerto', facts([
      ['Primeiro acerto', action.first == null ? '—' : speedText(action.first, action.minimum) + ' (' + plural(action.first, 'quadro', 'quadros') + ')'],
      action.active != null ? ['Caixa ativa', plural(action.active, 'quadro', 'quadros')] : null,
      action.hitStop != null ? ['Pausa no impacto (Hit Stop)', number(action.hitStop)] : null,
      action.hitInterval != null ? ['Intervalo entre hits', number(action.hitInterval)] : null,
      action.chakra ? ['Chakra', number(action.chakra)] : null])),
    section('Reação do oponente', facts([
      ['Ao ser atingido', action.reaction ?? '—'], ['Ao defender', action.guard ?? '—'], ['Knockback', number(action.knockback)], ['Direção do knockback', number(action.direction)]])),
    section('Kawarimi', facts([kawarimiRow(move, index, 'Regra')])),
    section('Attack Flags', ...active.map(([title, flags]) => el('div', { class: 'mv-gems' }, el('h5', { text: title }),
      el('ul', {}, flags.map(flag => el('li', { class: flag === 'Break Defense' ? 'is-break' : flag === 'Unkawarimable' && !unreadObject(move, index) ? 'is-kaw' : null }, el('strong', { text: flagLabel(flag) }), el('small', { text: flagInfo(move, flag, [index]) ?? flag })))))),
    unknown.length ? el('p', { class: 'muted', text: 'Marcadas sem significado conhecido: ' + unknown.join(', ') + '.' + (unknown.includes('Unk 4') ? ' No Throw, a Unk 4 é o que pega quem está defendendo.' : '') }) : null,
    action.flags.length ? null : el('p', { class: 'muted', text: 'Nenhuma flag marcada.' })),
  ];
}

// ---------- tela 2: tabela geral
const character = row => byCode[row.code];
const kawarimiCell = row => el('span', { class: 'mv-kaw' }, row.kawarimi.map((rule, index) => (index ? ' › ' : '') + data.kawarimi[rule].replace(' (regra não lida)', '')).join(''));
const COLUMNS = {
  name: { label: 'Personagem', value: row => character(row).name + character(row).form, cell: row => el('span', { class: 'mv-who' }, el('img', { src: 'assets/portraits/' + row.code + '.png', alt: '', width: 30, height: 30, loading: 'lazy' }), character(row).name, character(row).form === 'Base' ? null : el('span', { class: 'chip', text: 'LVL 2' })) },
  move: { label: 'Golpe', value: moveTitle, cell: row => el('button', { type: 'button', class: 'mv-link', 'data-move': row.code + ':' + row.key, onclick: () => openRow(row) }, moveTitle(row), row.parent?.stages.length > 1 ? el('small', { text: 'golpe ' + (row.parent.ids.indexOf(row.ids[0]) + 1) + ' de ' + row.parent.stages.length }) : null) },
  command: { label: 'Comando', value: row => row.command, cell: row => el('span', { class: 'mv-row-command' }, commandView(row.command), row.group === 'aereo' ? el('small', { text: 'ar' }) : null) },
  group: { label: 'Tipo', value: row => GROUPS[row.group], cell: row => GROUPS[row.group] },
  damage: { label: 'Dano', num: true, desc: true, value: moveUnits, cell: row => modDamage(row) ? [el('strong', { text: percent(moveUnits(row)) }), el('small', { class: 'mv-charge mv-now', text: 'no mod: ' + modDamage(row).text.toLowerCase() })] : row.test?.charge ? [el('strong', { text: percent(moveUnits(row)) }), el('small', { class: 'mv-charge', text: chargeText(row) })] : el('strong', { text: percent(moveUnits(row)) }) },
  mod: { label: 'No mod', desc: true, value: row => LabMod.marks(row.code, row.ids).filter(LabMod.isChange).length, cell: row => { const chips = LabMod.chips(row.code, row.ids); return chips.length ? el('span', { class: 'mv-chips' }, chips) : el('span', { class: 'muted', text: row.ids.some(id => LabMod.kawarimi(row.code, id)) ? 'só o Kawarimi' : '—' }); } },
  breaks: { label: 'Quebra defesa', desc: true, value: row => breakStages(row).length ? 1 : 0, cell: row => breakStages(row).length ? breakChip(row.stages.length > 1 ? 'Sim, ' + stageList(breakStages(row)) : 'Sim') : el('span', { class: 'muted', text: '—' }) },
  noKaw: { label: 'Sem Kawarimi', desc: true, value: row => noKawarimiStages(row).length ? 1 : 0, cell: row => noKawarimiStages(row).length ? kawarimiPair(kawarimiChip(row.stages.length > 1 ? 'Sim, ' + stageList(noKawarimiStages(row)) : 'Sim'), row, freedStages(row)) : el('span', { class: 'muted', text: '—' }) },
  throws: { label: 'Throw', desc: true, value: row => throwStages(row).length ? 1 : 0, cell: row => throwStages(row).length ? throwChip(throwStages(row)[0] > 1 ? 'Sim, ' + stageList(throwStages(row)) : 'Sim') : el('span', { class: 'muted', text: '—' }) },
  perHit: { label: 'Por hit', num: true, desc: true, only: 'act', value: row => stageHits(row, 0) ? moveUnits(row) / stageHits(row, 0) : null, cell: row => perHit(row, 0) },
  first: { label: '1º acerto', num: true, value: row => row.first, cell: row => speedText(row.first, row.stages[0].minimum) },
  active: { label: 'Ativo', num: true, desc: true, only: 'act', value: row => row.stages[0].active, cell: row => row.stages[0].active == null ? '—' : toMs(row.stages[0].active) + ' ms' },
  stages: { label: 'Golpes', num: true, desc: true, only: 'seq', value: row => row.stages.length, cell: row => row.stages.length },
  hits: { label: 'Hits', num: true, desc: true, value: moveHits, cell: row => number(moveHits(row)) },
  kawarimi: { label: 'Kawarimi', value: row => row.kawarimi.map(rule => data.kawarimi[rule]).join(), cell: kawarimiCell },
  contacts: { label: 'Contatos', num: true, desc: true, only: 'seq', value: row => row.contacts, cell: row => number(row.contacts) },
  window: { label: 'Janela', num: true, only: 'seq', value: row => row.window, cell: row => row.window == null ? '—' : number(row.window) + ' ms' },
  flags: { label: 'Outras flags', only: 'act', value: row => otherFlags(row), cell: row => el('span', { class: 'mv-kaw', text: otherFlags(row) || '—' }) },
  chakra: { label: 'Chakra', num: true, desc: true, value: row => chakra(row) || null, cell: row => chakra(row) ? number(chakra(row)) : '—' },
  ids: { label: 'Ações', value: row => row.ids[0], cell: row => el('span', { class: 'muted', text: row.ids.join(' › ') }) },
};
const otherFlags = row => row.stages[0].flags.filter(flag => !['Break Defense', 'Unkawarimable'].includes(flag) && !flag.startsWith('Unk ') && !['Ground', 'Air'].includes(flag)).map(flagLabel).join(', ');
const PRESETS = [
  ['Maior dano', () => sortBy('damage', true)],
  ['Mais rápidos', () => sortBy('first', false)],
  ['Quebram defesa', () => { $('#f-break').checked = true; sortBy('damage', true); }],
  ['Sem Kawarimi', () => { $('#f-nokaw').checked = true; sortBy('damage', true); }],
  ['Throws', () => { $('#f-throw').checked = true; sortBy('damage', true); }],
  ['Modificados no mod', () => { $('#f-mod').checked = true; sortBy('name', false); }],
  ['Combo de chão mais forte', () => { $('#f-group').value = 'combo'; sortBy('damage', true); }],
  ['Menor janela de Kawarimi', () => sortBy('window', false)],
];
function openRow(row) {
  const parent = row.parent;
  if (parent) openMove(parent, parent.stages.length > 1 ? parent.ids.indexOf(row.ids[0]) + 1 : 0);
  else openMove(row);
}
function sortBy(key, desc) { state.sort = key; state.desc = desc; state.limit = 100; renderTable(); }
function resetFilters() {
  $('#f-mode').value = 'seq';
  for (const id of ['#f-text', '#f-char', '#f-form', '#f-group', '#f-kaw']) $(id).value = '';
  $('#f-break').checked = $('#f-nokaw').checked = $('#f-throw').checked = $('#f-mod').checked = $('#f-aura').checked = false;
  Object.assign(state, { sort: 'damage', desc: true, limit: 100 });
}
function renderTable() {
  const mode = $('#f-mode').value;
  const columns = Object.entries(COLUMNS).filter(([, column]) => !column.only || column.only === mode);
  if (!columns.some(([key]) => key === state.sort)) Object.assign(state, { sort: 'damage', desc: true });
  const words = plain($('#f-text').value).split(/\s+/).filter(Boolean);
  const [code, form, group, kaw] = ['#f-char', '#f-form', '#f-group', '#f-kaw'].map(id => $(id).value);
  const source = mode === 'seq' ? moves : individual;
  const rows = source.filter(row => (!code || row.code === code) && (!form || character(row).form === form) && (!group || row.group === group)
    && (!kaw || row.kawarimi.includes(Number(kaw))) && (!$('#f-break').checked || breakStages(row).length) && (!$('#f-nokaw').checked || noKawarimiStages(row).length) && (!$('#f-throw').checked || throwStages(row).length)
    && (!$('#f-mod').checked || LabMod.marks(row.code, row.ids).some(LabMod.isChange)) && (!$('#f-aura').checked || LabMod.marks(row.code, row.ids).some(mark => mark.when === 'aura'))
    && words.every(word => (row.search ??= plain([character(row).name, row.code, row.namePt, row.name, row.nameJp, row.command].join(' '))).includes(word)));
  const { value } = COLUMNS[state.sort];
  const keyed = rows.map(row => [value(row), row]);
  keyed.sort(([a, first], [b, second]) => {
    if (a == null || b == null) return (a == null) - (b == null) || 0; // vazios sempre no fim
    const order = typeof a === 'string' ? a.localeCompare(b, 'pt-BR') : a - b;
    return (state.desc ? -order : order) || moveUnits(second) - moveUnits(first);
  });
  $('#table thead').replaceChildren(el('tr', {}, columns.map(([key, column]) => el('th', { scope: 'col', class: column.num ? 'num' : null, 'aria-sort': key === state.sort ? (state.desc ? 'descending' : 'ascending') : null },
    el('button', { type: 'button', 'data-sort': key, onclick: () => { sortBy(key, key === state.sort ? !state.desc : Boolean(column.desc)); $(`[data-sort="${key}"]`).focus(); } }, column.label, el('i', { 'aria-hidden': 'true', text: key === state.sort ? (state.desc ? '↓' : '↑') : '' }))))));
  $('#table tbody').replaceChildren(...keyed.slice(0, state.limit).map(([, row]) => el('tr', {
    onclick: event => { if (!event.target.closest('button')) openRow(row); },
  }, columns.map(([, column]) => el('td', { class: column.num ? 'num' : null }, column.cell(row))))));
  $('#table-status').textContent = rows.length ? number(rows.length) + ' de ' + number(source.length) + (mode === 'seq' ? ' combos e golpes' : ' golpes individuais') + ' · contra defesa ' + $('#defense').value : 'Nenhum golpe corresponde aos filtros.';
  $('#more').hidden = rows.length <= state.limit;
}

// ---------- tela 3: animação
async function readJSON(path) {
  if (!fileCache.has(path)) {
    fileCache.set(path, fetch(path).then(response => { if (!response.ok) throw Error('HTTP ' + response.status); return response.json(); })
      .catch(error => { fileCache.delete(path); throw error; }));
  }
  return fileCache.get(path);
}
async function renderAnm() {
  const move = state.move;
  $('#a-char').value = state.code;
  const own = moves.filter(item => item.code === state.code);
  const used = new Set(own.flatMap(item => item.ids));
  const rest = Object.keys(actions[state.code]).map(Number).filter(id => !used.has(id));
  const option = item => el('option', { value: item.key, text: moveTitle(item) + (item.command ? '  ' + item.command : '') });
  $('#a-move').replaceChildren(...['combo', 'simples', 'aereo', 'outros', 'jutsu'].map(group => {
    const list = own.filter(item => item.group === group);
    return list.length ? el('optgroup', { label: GROUPS[group] }, list.map(option)) : null;
  }).filter(Boolean), el('optgroup', { label: 'Extra-hit, Ougi, dash e outras ações' }, rest.map(id => option(singleMove(state.code, id)))));
  $('#a-move').value = move.key;
  const area = $('#anm');
  area.replaceChildren(el('p', { class: 'muted', text: 'Carregando animações…' }));
  let profile, timing;
  try {
    [profile, timing] = await Promise.all([readJSON('data/movesets/' + move.code + '.json'), readJSON('data/anm-tempo.json')]);
  } catch {
    if (state.move === move) area.replaceChildren(el('p', { text: 'Não foi possível carregar as animações.' }));
    return;
  }
  if (state.move !== move || state.view !== 'anm') return;
  const id = move.ids[state.stage];
  const action = move.stages[state.stage];
  const attack = profile.attacks.find(item => item.id === id);
  const times = new Map((timing.actions[move.code]?.[id] ?? []).map(([anm, frames, speed, a1, a2, b1, b2, advance]) => [anm, { frames, speed: speed / 100 || 1, /* 0 = pose parada */ boxes: [[a1, a2], [b1, b2]], advance }]));
  let clock = 0;
  const clips = attack.animations.filter(item => !item.empty).map(item => {
    const time = times.get(item.id);
    // Duração 0, ou menor que o início do acerto, quer dizer que o trecho depende da luta (alvo, queda, repetição).
    const marks = time ? time.boxes.flat().filter(value => value != null && value < 1000) : [];
    const variable = !time || time.frames === 0 || time.boxes.some(([from]) => from != null && from < 1000 && from >= time.frames);
    const frames = variable ? Math.max(6, time?.frames ?? 0, ...marks.map(value => value + 1)) : time.frames;
    const clip = { item, time, variable, frames, start: clock, length: frames / (time?.speed ?? 1) };
    clock += clip.length;
    return clip;
  });
  const changing = clips.filter(clip => clip.variable).length;
  const fixed = clips.reduce((sum, clip) => sum + (clip.variable ? 0 : clip.length), 0);
  const again = change => { Object.assign(state, change); renderAnm(); };
  const frame = value => number(value, 1);
  area.replaceChildren(
    move.ids.length > 1 ? el('ol', { class: 'mv-steps' }, move.ids.map((step, index) => el('li', {}, el('button', { type: 'button', 'aria-pressed': String(index === state.stage), onclick: () => again({ stage: index, anm: 0 }) },
      el('small', { text: 'Golpe ' + (index + 1) }), el('strong', { text: percent(stageUnits(move, index)) }))))) : '',
    el('div', { class: 'mv-anm-head' }, el('h2', { text: actionTitle(action) }), el('span', { class: 'muted', text: 'ação #' + id }), hasFlag(action, 'Break Defense') ? breakChip() : null, noKawarimi(move, state.stage) ? kawarimiChip() : null, isThrow(move, state.stage) ? throwChip(throwName(move)) : null),
    ...(clips.length ? [
      el('p', { text: 'O golpe toca ' + plural(clips.length, 'animação', 'animações em sequência') + ', com ' + frame(fixed) + ' quadros' + (changing ? ' fixos e ' + plural(changing, 'trecho', 'trechos') + ' de duração variável. ' : ' no total (' + number(fixed / FPS) + ' s). ') + (action.first == null ? 'Nenhuma delas tem caixa de acerto própria.' : 'O primeiro acerto fica ativo ' + (action.first ? 'depois de ' + (action.minimum ? 'pelo menos ' : '') + plural(action.first, 'quadro', 'quadros') : 'logo no primeiro quadro') + '.') }),
      timeline(clips, clock, again), clipTable(clips, again), clipDetails(clips[Math.min(state.anm, clips.length - 1)], Math.min(state.anm, clips.length - 1)),
      el('p', { class: 'muted mv-foot', text: 'O jogo roda a 30 quadros por segundo. ' + (changing ? 'Os trechos listrados não têm duração fixa, e o tamanho deles na linha é só ilustrativo. ' : '') + 'Os tempos vêm dos arquivos do jogo e não contam a pausa de impacto nem o atraso do comando.' }),
    ] : [el('p', { class: 'muted', text: 'Este golpe não tem animação registrada.' })]));
}
function boxSpan(clip, box) {
  let [start, end] = clip.time?.boxes[box] ?? [];
  if (start == null || start >= clip.frames) return null;
  const last = Math.max(clip.frames - 1, start); // o jogo grava 32767 quando a caixa fica ligada até o fim
  start = Math.max(0, start);
  return { start, end: Math.min(Math.max(end ?? start, start), last), open: end > last };
}
function timeline(clips, total, again) {
  const place = (start, length) => `left:${start / total * 100}%;width:${length / total * 100}%`;
  const step = [1, 2, 5, 10, 20, 50, 100].find(size => total / size <= 10) ?? 200;
  const lanes = [0, 1].filter(box => clips.some(clip => boxSpan(clip, box)));
  return el('div', { class: 'mv-timeline', role: 'group', 'aria-label': 'Linha do tempo das animações' },
    el('span', { text: 'Animação' }), el('div', { class: 'mv-track' }, clips.map((clip, index) => el('button', { type: 'button', class: 'mv-clip' + (clip.variable ? ' is-variable' : ''), style: place(clip.start, clip.length), 'aria-pressed': String(index === state.anm), title: clip.item.name, 'aria-label': 'Animação ' + (index + 1) + ', ' + clipLength(clip), onclick: () => again({ anm: index }) }, String(index + 1)))),
    lanes.map(box => [el('span', { text: 'Acerto ' + (box + 1) }), el('div', { class: 'mv-track mv-lane' }, clips.map(clip => {
      const span = boxSpan(clip, box);
      return span ? el('i', { class: 'mv-hit', style: place(clip.start + span.start / clip.time.speed, (span.end - span.start + 1) / clip.time.speed), title: 'Quadros ' + span.start + ' a ' + span.end + ' da animação' }) : null;
    }))]).flat(),
    el('span', { text: 'Quadros' }), el('div', { class: 'mv-axis', 'aria-hidden': 'true' }, Array.from({ length: Math.floor(total / step) + 1 }, (_, index) => el('i', { style: `left:${index * step / total * 100}%`, text: index * step }))));
}
const clipLength = clip => clip.variable ? 'variável' : plural(clip.time.frames, 'quadro', 'quadros');
const boxText = (clip, box) => { const span = boxSpan(clip, box); return !span ? '—' : span.open ? 'do quadro ' + span.start + ' ao fim' : span.start === span.end ? 'quadro ' + span.start : 'quadros ' + span.start + ' a ' + span.end; };
function clipTable(clips, again) {
  return el('div', { class: 'mv-table-wrap', tabindex: 0, role: 'region', 'aria-label': 'Animações do golpe' }, el('table', { class: 'mv-table mv-clips' },
    el('thead', {}, el('tr', {}, ['Nº', 'Animação', 'Duração', 'Velocidade', 'Acerto 1', 'Acerto 2', 'Avanço'].map(text => el('th', { scope: 'col', text })))),
    el('tbody', {}, clips.map((clip, index) => el('tr', { class: index === state.anm ? 'is-on' : null, onclick: () => again({ anm: index }) },
      el('td', { text: index + 1 }), el('td', {}, el('button', { type: 'button', class: 'mv-link', text: clip.item.name ?? 'Sem nome' })),
      el('td', { text: clipLength(clip) }), el('td', { text: number(clip.item.general.speed) + '×' }),
      el('td', { text: boxText(clip, 0) }), el('td', { text: boxText(clip, 1) }), el('td', { text: number(clip.time?.advance) }))))));
}
function clipDetails(clip, index) {
  const { general, hitboxes = [] } = clip.item;
  const box = (fields, position) => {
    if (!fields || fields.none) return section('Caixa de acerto ' + (position + 1), el('p', { class: 'muted', text: 'Não usada nesta animação.' }));
    const marked = fields.flags_marcadas ?? Object.keys(fields.flags ?? {}).filter(flag => fields.flags[flag]);
    return section('Caixa de acerto ' + (position + 1), facts([
      ['Fica ativa', boxText(clip, position)], ['Presa em', fields.base_bone ? fields.base_bone.replace(/^OBJ_\w+ /, '') : 'Posição do personagem', fields.base_bone || null],
      ['Tamanho', number(fields.scale)], ['Posição X / Y', number(fields.x_pos) + ' / ' + number(fields.y_pos)], ['Flags da caixa', marked.length ? marked.join(', ') : 'Nenhuma']]));
  };
  return el('div', { class: 'mv-clip-detail' }, el('h3', { text: 'Animação ' + (index + 1) + ' · ' + (clip.item.name ?? 'Sem nome') }),
    el('div', { class: 'mv-clip-grid' },
      section('Reprodução', facts([['Quadros tocados', clipLength(clip), clip.variable ? 'O arquivo não fixa a duração deste trecho.' : null], ['Começa no quadro', number(general.start_frame)], ['Velocidade', number(general.speed) + '×'], ['Duração no editor', general.duration_length_exibida + (general.duration_kind === 'customized' ? ' (' + number(general.duration_value) + ')' : '')]])),
      section('Movimento do personagem', facts([['Avanço calculado', number(clip.time?.advance), 'Em unidades do jogo.'], ['Começa a andar no quadro', general.char_start_move_frame_none ? '—' : number(general.char_start_move_frame), general.char_start_move_frame < 0 ? 'Negativo conta a partir do fim.' : null], ['Distância X / Y', number(general.char_x_distance) + ' / ' + number(general.char_y_distance)], ['Deslize X / Y', number(general.char_x_slide) + ' / ' + number(general.char_y_slide)]])),
      box(hitboxes[0], 0), box(hitboxes[1], 1)));
}

// ---------- início
async function start() {
  [data] = await Promise.all([readJSON('data/golpes.json'), LabMod.load()]);
  byCode = Object.fromEntries(data.characters.map(item => [item.code, item]));
  const text = index => index < 0 ? null : data.texts[index];
  for (const [code, list] of Object.entries(data.actions)) {
    actions[code] = Object.fromEntries(Object.entries(list).map(([id, [name, namePt, command, damage, hits, chakraCost, flags, first, active, reaction, knockback, direction, hitStop, hitInterval, kawarimi, condition, guard, minimum]]) =>
      [id, { name, namePt, command, damage, hits, chakra: chakraCost, flags: flags.map(flag => data.flags[flag]), first, active, reaction: text(reaction), knockback, direction, hitStop, hitInterval, kawarimi, condition: text(condition), guard: text(guard), minimum }]));
  }
  moves = data.moves.map(([code, group, namePt, name, command, ids, first, kawarimi, contacts, window, nameJp, unlisted, measured, test]) =>
    ({ code, group, namePt, name, command, ids, key: ids.join('-'), first, kawarimi, contacts, window, nameJp, unlisted, measured, test, stages: ids.map(id => actions[code][id]) }));
  // As etapas iniciais só têm o nome em inglês; quando é o mesmo golpe, usam o nome em português da sequência.
  for (const move of moves) for (const action of move.stages) if (action.name === move.name) action.namePt ??= move.namePt;
  const seen = new Set();
  for (const move of moves) {
    move.ids.forEach((id, index) => {
      if (seen.has(move.code + id)) return;
      seen.add(move.code + id);
      individual.push({ ...singleMove(move.code, id), group: move.group, nameJp: null, command: move.stages[index].command + (move.group === 'aereo' ? ' (ar)' : ''), kawarimi: [move.kawarimi[index]], measured: move.measured && [move.measured[index]], test: move.stages.length > 1 ? move.test?.awakening ? { awakening: true } : null : move.test, parent: move });
    });
  }
  for (const code of Object.keys(actions)) for (const [id, action] of Object.entries(actions[code])) if (action.condition === 'Extra-Hit' && !seen.has(code + id)) individual.push(singleMove(code, Number(id)));

  const label = c => c.name + (c.form === 'Base' ? '' : ' (' + c.form + ')');
  for (const id of ['#f-char', '#a-char']) $(id).append(...data.characters.map(c => el('option', { value: c.code, text: label(c) })));
  $('#f-group').append(...Object.entries(GROUPS).map(([value, name]) => el('option', { value, text: name })));
  $('#f-kaw').append(...data.kawarimi.map((rule, value) => el('option', { value, text: rule })));
  $('#presets').append(...PRESETS.map(([name, apply]) => el('button', { type: 'button', onclick: () => { const code = $('#f-char').value, mode = $('#f-mode').value; resetFilters(); $('#f-char').value = code; $('#f-mode').value = name.startsWith('Menor') ? 'seq' : mode; apply(); }, text: name })));

  for (const button of document.querySelectorAll('.mv-views button')) button.addEventListener('click', () => setView(button.dataset.view));
  $('#roster-search').addEventListener('input', renderRoster);
  $('#defense').addEventListener('change', render);
  $('.mv-filters').addEventListener('input', () => { state.limit = 100; renderTable(); });
  $('#f-clear').addEventListener('click', () => { resetFilters(); renderTable(); });
  $('#more').addEventListener('click', () => { state.limit += 200; renderTable(); });
  $('#a-char').addEventListener('change', event => selectCharacter(event.target.value));
  $('#a-move').addEventListener('change', event => { state.move = findMove(state.code, event.target.value); state.stage = state.anm = 0; writeUrl(); renderAnm(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !$('#panel').hidden) closePanel(); });
  addEventListener('popstate', readUrl);
  $('#status').hidden = true;
  renderRoster();
  readUrl();
}

start().catch(error => { console.error(error); $('#status').hidden = false; $('#status').textContent = 'Não foi possível carregar os golpes.'; });
