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
const state = { view: 'golpes', code: 'ANK', move: null, tab: 0, sort: 'damage', desc: true, limit: 100, stage: 0, anm: 0, version: 'original', picked: [] };
let anmMod = {};
const VERSIONS = ['original', 'mod', 'comparar'];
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
  return Math.round((move.stages[index].damage ?? 0) * 10000) * (move.group === 'jutsu' || jutsuActs.has(move.code + ':' + move.ids[index]) ? 100 : byCode[move.code].strength) * targetDefense();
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
// Colisão na parede ou no chão e extra-hit: vêm depois do golpe e ficam separados do dano dele. crash é o dano extra por colisão, sempre 2%; extra.total é o combo inteiro com o extra-hit; wall é o total com o oponente encostado na parede, onde mais hits acertam.
const crashText = move => move.test?.crash ? '+' + percent(pctUnits(move.test.crash), targetDefense() % 50 ? 1 : 0) : null;
const extraUnits = move => move.test?.extra ? pctUnits(move.test.extra.total) : null;
const wallUnits = move => move.test?.wall ? pctUnits(move.test.wall) : null;
const afterTexts = move => [wallUnits(move) && 'Na parede ' + percent(wallUnits(move)), crashText(move) && 'Colisão ' + crashText(move), extraUnits(move) && 'Extra-hit ' + percent(extraUnits(move))].filter(Boolean);
const afterLines = move => afterTexts(move).map(text => el('small', { class: 'mv-charge', text }));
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
// ---------- jutsus com cutscene e com charge
// Cutscene: o acerto da 1ª ação chama a 2ª sozinha, e é nela que a cena roda. Os contra-ataques têm a mesma forma,
// mas ainda não foi conferido se abrem cena.
const COUNTERS = new Set(['HAK:0-1', 'SIK:0-1', 'SIW:0-1', 'KNK:2-3', 'ROV:2-3', 'NEW:1', 'HNB:3']);
// Jutsus que carregam e que o mod não acelerou. Os acelerados vêm de data/mudancas-mod.json.
const CHARGE = new Set(['INO:3', 'KNK:1', 'SIN:3', 'TEN:3']);
const CHARGE_LABEL = 'Carrega mais rápido';
const jutsuActs = new Map(); // 'código:ação' -> sequência do jutsu
const jutsuOf = row => row.group === 'jutsu' ? row.parent ?? row : jutsuActs.get(row.code + ':' + row.ids[0]);
const isCounter = row => { const jutsu = jutsuOf(row); return Boolean(jutsu) && COUNTERS.has(jutsu.code + ':' + jutsu.key); };
const hasCutscene = row => (jutsuOf(row)?.ids.length ?? 0) > 1 && !isCounter(row);
const chargeFaster = row => LabMod.marks(row.code, row.ids).some(mark => mark.label === CHARGE_LABEL);
const hasCharge = row => CHARGE.has(row.code + ':' + row.key) || chargeFaster(row);
const chargeChip = row => hasCharge(row) ? el('span', { class: 'chip chip-charge', title: 'Segure ○ para encher a barra.' + (chargeFaster(row) ? '' : ' O mod não mudou a velocidade desta carga.') }, 'Charge') : null;
const cutsceneChip = row => hasCutscene(row) ? el('span', { class: 'chip chip-scene', title: 'O acerto abre uma cena' }, 'Cutscene') : null;
const counterChip = row => isCounter(row) ? el('span', { class: 'chip', title: 'Responde ao golpe do rival. Ainda não foi conferido se abre cena.' }, 'Contra-ataque') : null;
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
  if (state.view === 'anm' && state.version !== 'original') query.set('versao', state.version);
  if (state.view === 'tabela' && state.picked.length) query.set('comparar', state.picked.join(','));
  const url = '?' + query;
  if (url !== location.search) history[push ? 'pushState' : 'replaceState'](null, '', url);
}
function readUrl() {
  const query = new URLSearchParams(location.search);
  state.code = byCode[query.get('personagem')] ? query.get('personagem') : 'ANK';
  state.view = ['golpes', 'anm', 'tabela'].includes(query.get('ver')) ? query.get('ver') : 'golpes';
  state.move = findMove(state.code, query.get('golpe'));
  if (state.view === 'anm' && !state.move) state.move = moves.find(move => move.code === state.code);
  state.version = VERSIONS.includes(query.get('versao')) ? query.get('versao') : 'original';
  state.picked = [...new Set((query.get('comparar') ?? '').split(','))].filter(code => byCode[code]);
  state.tab = state.stage = state.anm = 0;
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
  for (const view of ['golpes', 'anm', 'tabela']) $('#view-' + view).hidden = view !== state.view;
  const hadPicker = !$('#picker').hidden;
  $('#picker').hidden = state.view === 'tabela';
  if (!hadPicker && state.view !== 'tabela') renderRoster(); else LabRoster.mark($('#roster'), state.code);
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
    if (matchMedia('(max-width: 760px)').matches) $(state.view === 'anm' ? '#view-anm' : '#hero').scrollIntoView({ block: 'start' });
  });
}
function renderCharacter() {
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
        resetFilters(); state.picked = [state.code]; $('#f-break').checked = true; setView('tabela');
      } : null),
      highlight('Sem Kawarimi', String(unavoidable.length), unavoidable.length ? 'Ver na tabela' : 'Nenhum golpe', unavoidable.length ? () => {
        resetFilters(); state.picked = [state.code]; $('#f-nokaw').checked = true; setView('tabela');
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
          el('p', {}, el('a', { href: 'mod.html?ver=r1&personagem=' + code, text: 'Como funciona o R1 →' }))) : null,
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
  const breaks = breakStages(move), blocked = noKawarimiStages(move), grabs = throwStages(move), mod = [chargeFaster(move) ? null : chargeChip(move), ...LabMod.chips(move.code, move.ids)].filter(Boolean), swap = modDamage(move);
  return el('li', {}, el('button', { type: 'button', class: 'mv-row', 'data-move': move.code + ':' + move.key, 'aria-expanded': String(open), 'aria-controls': 'panel', onclick: () => open ? closePanel() : openMove(move) },
    el('span', { class: 'mv-index', text: index }),
    el('span', { class: 'mv-row-main' }, el('span', { class: 'mv-name', text: moveTitle(move) }), swap?.name ? el('span', { class: 'mv-swap', text: 'No mod: ' + swap.name }) : null,
      el('span', { class: 'mv-row-command' }, commandView(move.command), moveNote(move) ? el('small', { text: moveNote(move) }) : null),
      breaks.length || blocked.length || grabs.length || mod.length ? el('span', { class: 'mv-chips' }, grabs.length ? throwChip(throwLabel(move)) : null, breaks.length ? breakChip(chipText('Quebra defesa', move, breaks)) : null,
        blocked.length ? kawarimiPair(kawarimiChip(chipText('Sem Kawarimi', move, blocked)), move, freedStages(move)) : null, mod) : null),
    swap ? el('span', { class: 'mv-damage' }, el('small', { text: 'Original' }), el('span', { class: 'mv-was', text: percent(moveUnits(move)) }), el('small', { text: 'Dano no mod' }), el('strong', { class: 'mv-now', text: swap.text }), crashText(move) ? el('small', { class: 'mv-charge', text: 'Colisão ' + crashText(move) }) : null)
      : el('span', { class: 'mv-damage' }, el('small', { text: 'Dano' }), el('strong', { text: percent(moveUnits(move)) }), move.test?.charge ? el('small', { class: 'mv-charge', text: chargeText(move) }) : null, ...afterLines(move)),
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
        el('div', { class: 'mv-row-command' }, commandView(move.command), moveNote(move) ? el('small', { text: moveNote(move) }) : null, hasCharge(move) ? chargeFaster(move) ? LabMod.chip('mod', 'Mod: Charge Speed') : chargeChip(move) : null)),
      el('button', { type: 'button', class: 'mv-close', 'aria-label': 'Fechar detalhes', onclick: closePanel, text: '×' }),
      swap ? el('div', { class: 'mv-total mv-total-mod' }, el('strong', { text: swap.text }), el('span', { text: swap.name ? 'no mod: ' + swap.name : 'de dano no mod' })) : '',
      swap ? el('div', { class: 'mv-total mv-total-was' }, el('strong', { text: percent(moveUnits(move)) }), el('span', { text: 'de dano no jogo original' })) :
      el('div', { class: 'mv-total' }, el('strong', { text: percent(moveUnits(move)) }), el('span', { text: move.test?.charge ? 'de dano na vida, sem carga' : 'de dano na vida' })),
      move.test?.charge ? el('div', { class: 'mv-total mv-total-charge' }, el('strong', { text: percent(pctUnits(move.test.charge.total, move.test.charge.poison)) }), el('span', { text: 'com a carga completa' })) : '',
      wallUnits(move) ? el('div', { class: 'mv-total mv-total-extra' }, el('strong', { text: percent(wallUnits(move)) }), el('span', { text: 'com o oponente encostado na parede: ele não recua e mais hits acertam' })) : '',
      crashText(move) ? el('div', { class: 'mv-total mv-total-extra' }, el('strong', { text: crashText(move) }), el('span', {}, el('b', { text: 'Dano Extra por Colisão' }), ', caso o oponente bata na parede ou no chão')) : '',
      extraUnits(move) ? el('div', { class: 'mv-total mv-total-extra' }, el('strong', { text: percent(extraUnits(move)) }), el('span', {}, 'com o extra-hit: ', commandView(move.test.extra.dir + '+○'), ' logo depois' + (move.test.extra.crash ? ', já com a colisão' : ''))) : '',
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
  el('p', {}, el('a', { href: 'mod.html?ver=kawarimi', text: 'Entender a chance de Kawarimi →' })));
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

// ---------- tela 3: tabela geral
const character = row => byCode[row.code];
const kawarimiCell = row => el('span', { class: 'mv-kaw' }, row.kawarimi.map((rule, index) => (index ? ' › ' : '') + data.kawarimi[rule].replace(' (regra não lida)', '')).join(''));
const COLUMNS = {
  name: { label: 'Personagem', value: row => character(row).name + character(row).form, cell: row => el('span', { class: 'mv-who' }, el('img', { src: 'assets/portraits/' + row.code + '.png', alt: '', width: 30, height: 30, loading: 'lazy' }), character(row).name, character(row).form === 'Base' ? null : el('span', { class: 'chip', text: 'LVL 2' })) },
  move: { label: 'Golpe', value: moveTitle, cell: row => el('button', { type: 'button', class: 'mv-link', 'data-move': row.code + ':' + row.key, onclick: () => openRow(row) }, moveTitle(row), row.parent?.stages.length > 1 ? el('small', { text: 'golpe ' + (row.parent.ids.indexOf(row.ids[0]) + 1) + ' de ' + row.parent.stages.length }) : null) },
  command: { label: 'Comando', value: row => row.command, cell: row => el('span', { class: 'mv-row-command' }, commandView(row.command), row.group === 'aereo' ? el('small', { text: 'ar' }) : null) },
  group: { label: 'Tipo', value: row => GROUPS[row.group], cell: row => GROUPS[row.group] },
  damage: { label: 'Dano', num: true, desc: true, value: moveUnits, cell: row => modDamage(row) ? [el('strong', { text: percent(moveUnits(row)) }), el('small', { class: 'mv-charge mv-now', text: 'no mod: ' + modDamage(row).text.toLowerCase() })] : row.test?.charge ? [el('strong', { text: percent(moveUnits(row)) }), el('small', { class: 'mv-charge', text: chargeText(row) })] : el('strong', { text: percent(moveUnits(row)) }) },
  mod: { label: 'No mod', desc: true, value: row => LabMod.marks(row.code, row.ids).filter(LabMod.isChange).length, cell: row => { const chips = LabMod.chips(row.code, row.ids); return chips.length ? el('span', { class: 'mv-chips' }, chips) : el('span', { class: 'muted', text: row.ids.some(id => LabMod.kawarimi(row.code, id)) ? 'só o Kawarimi' : '—' }); } },
  jutsu: { label: 'Jutsu', desc: true, value: row => hasCutscene(row) ? 3 : hasCharge(row) ? 2 : isCounter(row) ? 1 : 0, cell: row => cutsceneChip(row) ?? chargeChip(row) ?? counterChip(row) ?? el('span', { class: 'muted', text: '—' }) },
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
  ['Combo de chão mais forte', () => { $('#f-group').value = 'combo'; sortBy('damage', true); }],
  ['Jutsu mais forte', () => { $('#f-group').value = 'jutsu'; sortBy('damage', true); }],
  ['Menor janela de Kawarimi', () => { setMode('seq'); sortBy('window', false); }],
];
// Filtros de marcar. Os do mesmo jutsu (cutscene e charge) se somam, porque nenhum jutsu tem os dois.
const TOGGLES = [
  ['Golpe', [
    ['f-break', 'Quebra defesa', row => breakStages(row).length],
    ['f-nokaw', 'Sem Kawarimi', row => noKawarimiStages(row).length],
    ['f-throw', 'Throw', row => throwStages(row).length]]],
  ['Jutsu', [
    ['f-scene', 'Com cutscene', hasCutscene],
    ['f-charge', 'Com charge', hasCharge]], true],
  ['Mod', [
    ['f-mod', 'Modificado no mod', row => LabMod.marks(row.code, row.ids).some(LabMod.isChange)],
    ['f-aura', 'Muda no Awakening', row => LabMod.marks(row.code, row.ids).some(mark => mark.when === 'aura')]]],
];
const SELECTS = [['#f-form', 'Forma'], ['#f-group', 'Tipo'], ['#f-kaw', 'Kawarimi']];
const fullName = code => byCode[code].name + (byCode[code].form === 'Base' || byCode[code].name.includes('(') ? '' : ' LVL 2');
const listMode = () => $('[name="f-mode"]:checked').value;
const setMode = mode => { $(`[name="f-mode"][value="${mode}"]`).checked = true; };
function openRow(row) {
  const parent = row.parent;
  if (parent) openMove(parent, parent.stages.length > 1 ? parent.ids.indexOf(row.ids[0]) + 1 : 0);
  else openMove(row);
}
function sortBy(key, desc) { state.sort = key; state.desc = desc; state.limit = 100; renderTable(); }
function resetFilters() {
  setMode('seq');
  for (const id of ['#f-text', '#f-form', '#f-group', '#f-kaw']) $(id).value = '';
  for (const box of document.querySelectorAll('#toggles input')) box.checked = false;
  Object.assign(state, { sort: 'damage', desc: true, limit: 100, picked: [] });
}
function setPicked(codes) {
  state.picked = codes;
  state.limit = 100;
  writeUrl();
  renderTable();
}
function renderTable() {
  const mode = listMode();
  const columns = Object.entries(COLUMNS).filter(([, column]) => !column.only || column.only === mode);
  if (!columns.some(([key]) => key === state.sort)) Object.assign(state, { sort: 'damage', desc: true });
  const words = plain($('#f-text').value).split(/\s+/).filter(Boolean);
  const [form, group, kaw] = SELECTS.map(([id]) => $(id).value);
  const source = mode === 'seq' ? moves : individual;
  const tests = TOGGLES.flatMap(([, items, either]) => {
    const active = items.filter(([id]) => $('#' + id).checked).map(([, , test]) => test);
    return either && active.length ? [row => active.some(test => test(row))] : active;
  });
  const rows = source.filter(row => (!state.picked.length || state.picked.includes(row.code)) && (!form || character(row).form === form) && (!group || row.group === group)
    && (!kaw || row.kawarimi.includes(Number(kaw))) && tests.every(test => test(row))
    && words.every(word => (row.search ??= plain([character(row).name, row.code, row.namePt, row.name, row.nameJp, row.command].join(' '))).includes(word)));
  const { value } = COLUMNS[state.sort];
  const keyed = rows.map(row => [value(row), row]);
  keyed.sort(([a, first], [b, second]) => {
    if (a == null || b == null) return (a == null) - (b == null) || 0; // vazios sempre no fim
    const order = typeof a === 'string' ? a.localeCompare(b, 'pt-BR') : a - b;
    return (state.desc ? -order : order) || moveUnits(second) - moveUnits(first);
  });
  $('#table thead').replaceChildren(el('tr', {}, columns.map(([key, column]) => el('th', { scope: 'col', class: column.num ? 'num' : null, 'aria-sort': key === state.sort ? (state.desc ? 'descending' : 'ascending') : null },
    el('button', { type: 'button', 'data-sort': key, onclick: () => { sortBy(key, key === state.sort ? !state.desc : Boolean(column.desc)); $(`#table [data-sort="${key}"]`).focus({ preventScroll: true }); } }, column.label, el('i', { 'aria-hidden': 'true', text: key === state.sort ? (state.desc ? '↓' : '↑') : '' }))))));
  $('#table tbody').replaceChildren(...keyed.slice(0, state.limit).map(([, row]) => el('tr', {
    onclick: event => { if (!event.target.closest('button')) openRow(row); },
  }, columns.map(([key, column]) => el('td', { class: [column.num ? 'num' : '', key === state.sort ? 'is-sorted' : ''].join(' ').trim() || null }, column.cell(row))))));
  $('#table-status').textContent = rows.length ? number(rows.length) + ' de ' + number(source.length) + (mode === 'seq' ? ' combos e golpes' : ' golpes individuais') + ' · por ' + COLUMNS[state.sort].label.toLowerCase() + ' · contra defesa ' + $('#defense').value : 'Nenhum golpe corresponde aos filtros.';
  $('#more').hidden = rows.length <= state.limit;
  renderPicked();
  renderActive();
  renderVersus();
  tableScroll.refresh();
}
function renderPicked() {
  $('#pick-text').textContent = !state.picked.length ? 'Todos' : state.picked.length < 3 ? state.picked.map(fullName).join(' e ') : state.picked.length + ' personagens';
  for (const box of document.querySelectorAll('#pick-list input')) box.checked = state.picked.includes(box.value);
}
// Filtros ligados, cada um com o seu ×.
function renderActive() {
  const chip = (text, remove, image) => el('button', { type: 'button', 'aria-label': 'Tirar o filtro ' + text, onclick: () => { remove(); state.limit = 100; writeUrl(); renderTable(); } }, image ? el('img', { src: 'assets/portraits/' + image + '.png', alt: '', width: 22, height: 22 }) : null, text, el('i', { 'aria-hidden': 'true', text: '×' }));
  const list = [
    ...state.picked.map(code => chip(fullName(code), () => { state.picked = state.picked.filter(item => item !== code); }, code)),
    ...SELECTS.filter(([id]) => $(id).value).map(([id, label]) => chip(label + ': ' + $(id).selectedOptions[0].text, () => { $(id).value = ''; })),
    ...TOGGLES.flatMap(([, items]) => items).filter(([id]) => $('#' + id).checked).map(([id, label]) => chip(label, () => { $('#' + id).checked = false; })),
    $('#f-text').value.trim() ? chip('Busca: ' + $('#f-text').value.trim(), () => { $('#f-text').value = ''; }) : null,
  ].filter(Boolean);
  $('#active').replaceChildren(...list, ...(list.length ? [el('button', { type: 'button', class: 'mv-clear', onclick: () => { resetFilters(); writeUrl(); renderTable(); } }, 'Limpar tudo')] : []));
}
// Resumo lado a lado dos personagens escolhidos. Usa todos os golpes deles, não só os filtrados.
function renderVersus() {
  const codes = state.picked;
  if (codes.length < 2) { $('#versus').replaceChildren(); return; }
  const best = (list, value, less) => list.reduce((top, move) => value(move) != null && (!top || (less ? value(move) < value(top) : value(move) > value(top))) ? move : top, null);
  const people = codes.map(code => {
    const own = moves.filter(move => move.code === code), ground = own.filter(move => !['jutsu', 'aereo'].includes(move.group)), jutsus = own.filter(move => move.group === 'jutsu');
    return { code, own, jutsus, combo: best(own.filter(move => move.group !== 'jutsu'), moveUnits), fast: best(ground, move => move.first, true), jutsu: best(jutsus, moveUnits) };
  });
  const open = move => el('button', { type: 'button', class: 'mv-link', onclick: () => openMove(move) }, el('small', { text: moveTitle(move) }));
  const count = test => ({ value: person => person.own.filter(test).length });
  const rows = [
    ['Ataque', { value: person => byCode[person.code].strength }],
    ['Maior dano, sem jutsu', { value: person => moveUnits(person.combo), text: percent, move: person => person.combo }],
    ['Jutsu mais forte', { value: person => moveUnits(person.jutsu), text: percent, move: person => person.jutsu }],
    ['Golpe mais rápido no chão', { value: person => person.fast?.first, text: value => speedText(value), move: person => person.fast, less: true }],
    ['Golpes que quebram defesa', count(move => breakStages(move).length)],
    ['Golpes sem Kawarimi', count(move => noKawarimiStages(move).length)],
    ['Throws', count(move => throwStages(move).length)],
    ['Jutsus com cutscene', { ...count(hasCutscene), plain: true }],
    ['Jutsus com charge', { ...count(hasCharge), plain: true }],
    ['Mudanças do mod em golpes', { value: person => LabMod.profile(person.code).moves.filter(LabMod.isChange).length, plain: true }],
  ];
  $('#versus').replaceChildren(el('section', { class: 'mv-versus' }, el('h3', { text: 'Comparação' }), el('p', { class: 'muted', text: 'Dano do jogo original, contra defesa ' + $('#defense').value + '. O melhor de cada linha fica em laranja.' }),
    el('div', { class: 'mv-table-wrap', tabindex: 0, role: 'region', 'aria-label': 'Comparação de personagens' }, el('table', { class: 'mv-table' },
      el('thead', {}, el('tr', {}, el('td'), codes.map(code => el('th', { scope: 'col' }, el('span', { class: 'mv-who' }, el('img', { src: 'assets/portraits/' + code + '.png', alt: '', width: 36, height: 36 }), fullName(code)))))),
      el('tbody', {}, rows.map(([label, { value, text = number, move, less, plain: neutral }]) => {
        const values = people.map(value), known = values.filter(item => item != null), top = less ? Math.min(...known) : Math.max(...known);
        const marked = !neutral && known.some(item => item !== top);
        return el('tr', {}, el('th', { scope: 'row', text: label }), people.map((person, index) => el('td', { class: marked && values[index] === top ? 'is-best' : null },
          el('strong', { text: values[index] == null ? '—' : text(values[index]) }), move?.(person) ? open(move(person)) : null)));
      }))))));
}
// A barra de rolagem da tabela fica no fim dela, depois de cem linhas. Esta cópia acompanha a tela, e o cabeçalho também.
const tableScroll = {
  refresh() {
    const wrap = $('#table-wrap'), range = $('#table-scroll input'), extra = wrap.scrollWidth - wrap.clientWidth;
    $('#table-scroll').hidden = extra < 2;
    range.max = Math.max(extra, 0);
    range.style.setProperty('--thumb', Math.max(48, Math.round(range.clientWidth * wrap.clientWidth / wrap.scrollWidth)) + 'px');
    const head = $('#table thead').cloneNode(true), copy = $('#table-head table');
    head.querySelectorAll('button').forEach(button => { button.tabIndex = -1; });
    const real = [...$('#table thead tr').children];
    [...head.querySelectorAll('th')].forEach((cell, index) => { cell.style.minWidth = cell.style.width = real[index].getBoundingClientRect().width + 'px'; });
    copy.style.width = $('#table').offsetWidth + 'px';
    copy.replaceChildren(head);
    this.follow();
    this.sync();
  },
  sync() {
    const wrap = $('#table-wrap'), range = $('#table-scroll input'), [back, next] = document.querySelectorAll('#table-scroll button');
    range.value = wrap.scrollLeft;
    back.disabled = wrap.scrollLeft < 1;
    next.disabled = wrap.scrollLeft > range.max - 1;
    $('#table-head > div').scrollLeft = wrap.scrollLeft;
  },
  follow() {
    if (state.view !== 'tabela') return;
    const box = $('#table-wrap').getBoundingClientRect(), hidden = box.top >= 0 || box.bottom < 90;
    if ($('#table-head').hidden === hidden) return;
    $('#table-head').hidden = hidden;
    this.sync();
  },
  start() {
    const wrap = $('#table-wrap'), range = $('#table-scroll input');
    wrap.addEventListener('scroll', () => this.sync(), { passive: true });
    range.addEventListener('input', event => { event.stopPropagation(); wrap.scrollLeft = range.value; });
    for (const button of document.querySelectorAll('#table-scroll button')) button.addEventListener('click', () => wrap.scrollBy({ left: button.dataset.step * wrap.clientWidth * .7, behavior: 'smooth' }));
    addEventListener('scroll', () => this.follow(), { passive: true });
    new ResizeObserver(() => { if (state.view === 'tabela') this.refresh(); }).observe(wrap);
    $('#table-head').addEventListener('click', event => {
      const key = event.target.closest('[data-sort]')?.dataset.sort;
      if (!key) return;
      $(`#table [data-sort="${key}"]`).click();
      wrap.scrollIntoView({ block: 'start' });
    });
  },
};
function startTable() {
  $('#presets').append(...PRESETS.map(([name, apply]) => el('button', { type: 'button', onclick: () => { const { picked } = state, mode = listMode(); resetFilters(); state.picked = picked; setMode(mode); apply(); }, text: name })));
  $('#toggles').append(...TOGGLES.map(([title, items]) => el('fieldset', { class: 'mv-toggles' }, el('legend', { text: title }), items.map(([id, label]) => el('label', {}, el('input', { type: 'checkbox', id }), el('span', { text: label }))))));
  $('#pick-list').append(...[...data.characters].sort(LabRoster.byOrder).map(item => el('label', { 'data-name': plain(item.name + ' ' + item.form + ' ' + item.code) },
    el('input', { type: 'checkbox', value: item.code }), el('img', { src: 'assets/portraits/' + item.code + '.png', alt: '', width: 30, height: 30, loading: 'lazy' }), el('span', { text: fullName(item.code) }))));
  $('#pick-search').addEventListener('input', event => {
    const needle = plain(event.target.value).trim();
    for (const row of $('#pick-list').children) row.hidden = !row.dataset.name.includes(needle);
  });
  $('#pick').addEventListener('input', event => {
    event.stopPropagation();
    if (event.target.type === 'checkbox') setPicked(event.target.checked ? [...state.picked, event.target.value] : state.picked.filter(code => code !== event.target.value));
  });
  document.addEventListener('click', event => { if (!event.target.closest('#pick')) $('#pick').open = false; });
  $('#filters').addEventListener('input', () => { state.limit = 100; renderTable(); });
  $('#more').addEventListener('click', () => { state.limit += 200; renderTable(); });
  tableScroll.start();
}

// ---------- tela 2: animação
async function readJSON(path) {
  if (!fileCache.has(path)) {
    fileCache.set(path, fetch(path).then(response => { if (!response.ok) throw Error('HTTP ' + response.status); return response.json(); })
      .catch(error => { fileCache.delete(path); throw error; }));
  }
  return fileCache.get(path);
}
// Animações que o mod mudou nesta ação, no formato de anm-tempo.json (data/anm-mod.json).
const anmChange = (code, id) => anmMod[code]?.[id] ?? null;
const chargeMark = (code, id) => LabMod.marks(code, [id]).find(mark => mark.label === CHARGE_LABEL);
const stageChanged = (code, id) => Boolean(anmChange(code, id) || chargeMark(code, id));
function renderAnmTop() {
  const { code, move } = state, item = byCode[code];
  $('#anm-who').replaceChildren(el('img', { src: 'assets/portraits/' + code + '.png', alt: '', width: 64, height: 64 }), el('div', {}, el('h2', { text: item.name }), el('p', { class: 'muted', text: item.form === 'Base' ? 'Forma base' : 'Forma ' + item.form })));
  const own = moves.filter(other => other.code === code);
  const used = new Set(own.flatMap(other => other.ids));
  const rest = Object.keys(actions[code]).map(Number).filter(id => !used.has(id));
  const option = other => el('option', { value: other.key, text: moveTitle(other) + (other.command ? '  ' + other.command : '') + (other.ids.some(id => stageChanged(code, id)) ? '  · mudou no mod' : '') });
  $('#a-move').replaceChildren(...['combo', 'simples', 'aereo', 'outros', 'jutsu'].map(group => {
    const list = own.filter(other => other.group === group);
    return list.length ? el('optgroup', { label: GROUPS[group] }, list.map(option)) : null;
  }).filter(Boolean), el('optgroup', { label: 'Extra-hit, Ougi, dash e outras ações' }, rest.map(id => option(singleMove(code, id)))));
  $('#a-move').value = move.key;
  // Uma ação aberta sozinha pelo link pode já fazer parte de uma sequência e não estar na lista.
  if (!$('#a-move').value) { $('#a-move').append(option(move)); $('#a-move').value = move.key; }
  $(`#a-version [value="${state.version}"]`).checked = true;
  // Atalhos para o que mudou: cada ação aparece uma vez, mesmo quando abre vários combos.
  const changed = Object.keys(actions[code]).map(Number).filter(id => stageChanged(code, id));
  $('#anm-changed').replaceChildren(changed.length ? el('div', { class: 'mv-changed' }, el('span', { text: 'O mod mudou a velocidade em:' }), changed.map(id => {
    const target = move.ids.includes(id) ? move : moveWith(code, id), stage = target.ids.indexOf(id);
    return el('button', { type: 'button', 'aria-pressed': String(move.ids[state.stage] === id), onclick: () => {
      Object.assign(state, { move: target, stage, anm: 0, version: state.version === 'original' ? 'comparar' : state.version });
      writeUrl(); renderAnm();
    } }, el('span', { text: chargeMark(code, id) ? moveTitle(target) + ' (carga)' : target.ids.length > 1 ? 'Golpe ' + (stage + 1) : moveTitle(target) }), actions[code][id].command ? commandView(actions[code][id].command) : null, target.group === 'aereo' ? el('small', { text: 'no ar' }) : null);
  })) : el('p', { class: 'muted mv-changed', text: 'O mod não mudou a velocidade de nenhum golpe deste personagem.' }));
}
// Monta a linha do tempo de uma versão a partir das linhas de anm-tempo.json.
function buildClips(attack, rows) {
  const times = new Map(rows.map(([anm, frames, speed, a1, a2, b1, b2, advance]) => [anm, { frames, speed: speed / 100 || 1, /* 0 = pose parada */ boxes: [[a1, a2], [b1, b2]], advance }]));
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
  return { clips, total: clock, changing: clips.filter(clip => clip.variable).length, fixed: clips.reduce((sum, clip) => sum + (clip.variable ? 0 : clip.length), 0) };
}
// Quadro do primeiro acerto, com a mesma conta que gerou first_hit_frames em golpes.json.
function firstHit(rows) {
  let clock = 0;
  for (const [, frames, speed, a1, , b1] of rows) {
    const starts = [a1, b1].filter(value => value != null && value < 1000), rate = speed / 100 || 1;
    if (starts.length) return Math.round(clock + Math.max(0, Math.min(...starts)) / rate);
    clock += frames / rate;
  }
  return null;
}
// Tempo até acertar, original e mod, quando a mudança já traz os dois em segundos. Vale mais que a conta pelos quadros.
function hitTimes(code, id) {
  const seconds = text => text.match(/^Acerta em (\d+,\d+) s/)?.[1];
  const known = LabMod.marks(code, [id]).filter(mark => seconds(mark.before) && seconds(mark.after));
  const mark = known.find(item => item.when === 'sempre') ?? known[0];
  return mark ? [mark.before, mark.after].map(text => Number(seconds(text).replace(',', '.'))) : null;
}
const secondsText = value => value.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' s';
const frame = value => number(value, 1);
const signed = (value, text) => (value > 0 ? '+' : '−') + text;
const percentChange = (from, to) => { const change = Math.round((to / from - 1) * 100); return change ? signed(change, Math.abs(change) + '%') : 'igual'; };
const shift = (from, to) => Math.abs(to - from) < .05 ? 'igual' : signed(to - from, frame(Math.abs(to - from))) + ' (' + percentChange(from, to) + ')';
const wasNow = (was, now) => was === now ? now : el('span', { class: 'mv-was-now' }, el('s', { text: was }), ' ', el('b', { text: now }));
function compareCards(action, before, after, first, seconds) {
  const card = (label, was, now, note) => el('div', {}, el('span', { text: label }), el('strong', {}, el('s', { text: was }), el('b', { text: now })), el('small', { text: note }));
  const clips = after.clips.flatMap((clip, index) => clip.time?.speed !== before.clips[index].time?.speed ? [[index, before.clips[index].time.speed, clip.time.speed]] : []);
  return el('div', { class: 'mv-versus-cards' },
    seconds ? card('1º acerto', secondsText(seconds[0]), secondsText(seconds[1]), percentChange(...seconds)) :
    action.first != null && first != null ? card('1º acerto', plural(action.first, 'quadro', 'quadros'), plural(first, 'quadro', 'quadros'), action.first === first ? 'igual' : shift(action.first, first) + (action.minimum ? ', no mínimo' : '')) : null,
    before.fixed ? card(before.changing ? 'Trechos fixos' : 'Duração total', frame(before.fixed), frame(after.fixed) + ' quadros', shift(before.fixed, after.fixed)) : null,
    clips.map(([index, was, now]) => card('Velocidade' + (after.clips.length > 1 ? ' da animação ' + (index + 1) : ''), number(was) + '×', number(now) + '×', percentChange(was, now))));
}
// A carga não é uma animação: é o tempo que a barra leva para encher.
function chargeSection(mark) {
  const [was, now] = [mark.before, mark.after].map(text => Number(text.match(/(\d+),(\d+) s/)?.slice(1).join('.')));
  if (!was || !now) return null;
  const line = (label, value, mod) => [el('span', { text: label }), el('div', { class: 'mv-track mv-lane' }, el('i', { class: 'mv-charge-bar' + (mod ? ' is-mod' : ''), style: 'width:' + value / was * 100 + '%', text: number(value) + ' s' }))];
  return section('Tempo para encher a carga', el('div', { class: 'mv-timeline mv-charge-line' }, line('Original', was), line('Mod', now, true)),
    el('p', { class: 'muted', text: 'Segurando ○, a barra enche ' + number((1 - now / was) * 100, 0) + '% mais cedo no mod.' + (mark.after.includes('calculado') ? ' Tempo calculado, ainda não medido no jogo.' : '') }));
}
async function renderAnm() {
  const move = state.move;
  renderAnmTop();
  const area = $('#anm');
  if (!fileCache.has('data/movesets/' + move.code + '.json')) area.replaceChildren(el('p', { class: 'muted', text: 'Carregando animações…' }));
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
  const change = anmChange(move.code, id), charge = chargeMark(move.code, id);
  const rows = timing.actions[move.code]?.[id] ?? [], modRows = change ? rows.map(row => change.find(other => other[0] === row[0]) ?? row) : rows;
  const original = buildClips(attack, rows), mod = change ? buildClips(attack, modRows) : original;
  const comparing = state.version === 'comparar' && Boolean(change), showMod = state.version === 'mod' || comparing;
  const { clips, changing, fixed } = showMod ? mod : original;
  const first = showMod && change && action.first != null ? firstHit(modRows) : action.first;
  const seconds = change ? hitTimes(move.code, id) : null;
  const touched = clips.map(clip => Boolean(change?.some(row => row[0] === clip.item.id)));
  const again = next => { Object.assign(state, next); writeUrl(); renderAnm(); };
  const at = Math.min(state.anm, clips.length - 1);
  const scale = Math.max(original.total, mod.total);
  // Quando a única mudança é a carga, as barras dela já dizem tudo.
  const others = state.version === 'original' || charge && LabMod.marks(move.code, [id]).length === 1 ? null : modSection(move, state.stage);
  area.replaceChildren(...[
    move.ids.length > 1 ? el('ol', { class: 'mv-steps' }, move.ids.map((step, index) => el('li', {}, el('button', { type: 'button', 'aria-pressed': String(index === state.stage), onclick: () => again({ stage: index, anm: 0 }) },
      el('small', {}, 'Golpe ' + (index + 1), stageChanged(move.code, step) ? el('i', { class: 'dot dot-mod', title: 'Mudou no mod' }) : null), el('strong', { text: percent(stageUnits(move, index)) }))))) : null,
    el('div', { class: 'mv-anm-head' }, el('h2', { text: actionTitle(action) }), el('span', { class: 'muted', text: 'ação #' + id }), hasFlag(action, 'Break Defense') ? breakChip() : null, noKawarimi(move, state.stage) ? kawarimiChip() : null, isThrow(move, state.stage) ? throwChip(throwName(move)) : null,
      charge ? LabMod.chip('mod', charge.tag ?? 'Mod: Charge Speed') : null),
    state.version === 'original' ? change || charge ? el('p', { class: 'mv-mod-note' }, charge ? 'No mod, a carga deste jutsu enche mais rápido. ' : 'O mod mudou a animação deste golpe. ', el('button', { type: 'button', class: 'mv-link', onclick: () => again({ version: 'comparar' }) }, 'Comparar com o original →')) : null
      : !change && !charge ? el('p', { class: 'mv-mod-note is-same', text: 'O mod não mudou os dados de animação deste golpe, então a linha do tempo é a mesma nas duas versões.' + (others ? ' O que mudou está na tabela abaixo.' : '') }) : null,
    ...(clips.length ? [
      comparing ? compareCards(action, original, mod, first, seconds) : el('p', { text: 'O golpe toca ' + plural(clips.length, 'animação', 'animações em sequência') + ', com ' + frame(fixed) + ' quadros' + (changing ? ' fixos e ' + plural(changing, 'trecho', 'trechos') + ' de duração variável. ' : ' no total (' + number(fixed / FPS) + ' s). ') + (showMod && seconds ? 'O primeiro acerto sai em ' + secondsText(seconds[1]) + ', contra ' + secondsText(seconds[0]) + ' no original.' : first == null ? 'Nenhuma delas tem caixa de acerto própria.' : 'O primeiro acerto fica ativo ' + (first ? 'depois de ' + (action.minimum ? 'pelo menos ' : showMod && change ? 'cerca de ' : '') + plural(first, 'quadro', 'quadros') : 'logo no primeiro quadro') + '.') }),
      charge && state.version !== 'original' ? chargeSection(charge) : null,
      comparing ? [el('h3', { class: 'mv-lane-title', text: 'Original' }), timeline(original.clips, scale, again), el('h3', { class: 'mv-lane-title is-mod', text: 'Mod' }), timeline(mod.clips, scale, again, touched)] : timeline(clips, showMod ? mod.total : original.total, again, showMod ? touched : []),
      others, clipTable(clips, again, comparing ? original.clips : clips, showMod ? touched : []), clipDetails(clips[at], at, comparing ? original.clips[at] : clips[at], showMod && touched[at]),
      el('p', { class: 'muted mv-foot', text: 'O jogo roda a 30 quadros por segundo. ' + (changing ? 'Os trechos listrados não têm duração fixa, e o tamanho deles na linha é só ilustrativo. ' : '') + 'Os tempos vêm dos arquivos do jogo' + (showMod && change ? ' e da regra do mod' : '') + ' e não contam a pausa de impacto nem o atraso do comando.' + (others ? ' Os segundos até o acerto contam também o quadro em que ele encosta.' : '') }),
    ] : [charge && state.version !== 'original' ? chargeSection(charge) : null, others, el('p', { class: 'muted', text: 'Este golpe não tem animação registrada.' })]),
  ].flat().filter(Boolean));
}
function boxSpan(clip, box) {
  let [start, end] = clip.time?.boxes[box] ?? [];
  if (start == null || start >= clip.frames) return null;
  const last = Math.max(clip.frames - 1, start); // o jogo grava 32767 quando a caixa fica ligada até o fim
  start = Math.max(0, start);
  return { start, end: Math.min(Math.max(end ?? start, start), last), open: end > last };
}
function timeline(clips, total, again, touched = []) {
  const place = (start, length) => `left:${start / total * 100}%;width:${length / total * 100}%`;
  const step = [1, 2, 5, 10, 20, 50, 100].find(size => total / size <= 10) ?? 200;
  const lanes = [0, 1].filter(box => clips.some(clip => boxSpan(clip, box)));
  return el('div', { class: 'mv-timeline', role: 'group', 'aria-label': 'Linha do tempo das animações' },
    el('span', { text: 'Animação' }), el('div', { class: 'mv-track' }, clips.map((clip, index) => el('button', { type: 'button', class: 'mv-clip' + (clip.variable ? ' is-variable' : '') + (touched[index] ? ' is-mod' : ''), style: place(clip.start, clip.length), 'aria-pressed': String(index === state.anm), title: clip.item.name + (touched[index] ? ' (mudou no mod)' : ''), 'aria-label': 'Animação ' + (index + 1) + ', ' + clipLength(clip) + (touched[index] ? ', mudou no mod' : ''), onclick: () => again({ anm: index }) }, String(index + 1)))),
    lanes.map(box => [el('span', { text: 'Acerto ' + (box + 1) }), el('div', { class: 'mv-track mv-lane' }, clips.map(clip => {
      const span = boxSpan(clip, box);
      return span ? el('i', { class: 'mv-hit', style: place(clip.start + span.start / clip.time.speed, (span.end - span.start + 1) / clip.time.speed), title: 'Quadros ' + span.start + ' a ' + span.end + ' da animação' }) : null;
    }))]).flat(),
    el('span', { text: 'Quadros' }), el('div', { class: 'mv-axis', 'aria-hidden': 'true' }, Array.from({ length: Math.floor(total / step) + 1 }, (_, index) => el('i', { style: `left:${index * step / total * 100}%`, text: index * step }))));
}
const clipLength = clip => clip.variable ? 'variável' : plural(clip.time.frames, 'quadro', 'quadros');
const boxText = (clip, box) => { const span = boxSpan(clip, box); return !span ? '—' : span.open ? 'do quadro ' + span.start + ' ao fim' : span.start === span.end ? 'quadro ' + span.start : 'quadros ' + span.start + ' a ' + span.end; };
// O arquivo do personagem traz a velocidade original; a do mod vem do tempo da animação.
const clipSpeed = (clip, mod) => number(mod ? clip.time.speed : clip.item.general.speed) + '×';
function clipTable(clips, again, before, touched) {
  return el('div', { class: 'mv-table-wrap', tabindex: 0, role: 'region', 'aria-label': 'Animações do golpe' }, el('table', { class: 'mv-table mv-clips' },
    el('thead', {}, el('tr', {}, ['Nº', 'Animação', 'Duração', 'Velocidade', 'Acerto 1', 'Acerto 2', 'Avanço'].map(text => el('th', { scope: 'col', text })))),
    el('tbody', {}, clips.map((clip, index) => {
      const old = before[index], mod = Boolean(touched[index]), both = old !== clip;
      return el('tr', { class: index === state.anm ? 'is-on' : null, onclick: () => again({ anm: index }) },
        el('td', { text: index + 1 }), el('td', {}, el('button', { type: 'button', class: 'mv-link', text: clip.item.name ?? 'Sem nome' }), mod ? el('i', { class: 'dot dot-mod', title: 'Mudou no mod' }) : null),
        el('td', {}, wasNow(clipLength(old), clipLength(clip))), el('td', {}, wasNow(clipSpeed(old, !both && mod), clipSpeed(clip, mod))),
        el('td', {}, wasNow(boxText(old, 0), boxText(clip, 0))), el('td', {}, wasNow(boxText(old, 1), boxText(clip, 1))), el('td', { text: number(clip.time?.advance) }));
    }))));
}
function clipDetails(clip, index, before, mod) {
  const { general, hitboxes = [] } = clip.item, both = before !== clip;
  const box = (fields, position) => {
    if (!fields || fields.none) return section('Caixa de acerto ' + (position + 1), el('p', { class: 'muted', text: 'Não usada nesta animação.' }));
    const marked = fields.flags_marcadas ?? Object.keys(fields.flags ?? {}).filter(flag => fields.flags[flag]);
    return section('Caixa de acerto ' + (position + 1), facts([
      ['Fica ativa', wasNow(boxText(before, position), boxText(clip, position))], ['Presa em', fields.base_bone ? fields.base_bone.replace(/^OBJ_\w+ /, '') : 'Posição do personagem', fields.base_bone || null],
      ['Tamanho', number(fields.scale)], ['Posição X / Y', number(fields.x_pos) + ' / ' + number(fields.y_pos)], ['Flags da caixa', marked.length ? marked.join(', ') : 'Nenhuma']]));
  };
  return el('div', { class: 'mv-clip-detail' }, el('h3', { text: 'Animação ' + (index + 1) + ' · ' + (clip.item.name ?? 'Sem nome') }),
    el('div', { class: 'mv-clip-grid' },
      section('Reprodução', facts([['Quadros tocados', wasNow(clipLength(before), clipLength(clip)), clip.variable ? 'O arquivo não fixa a duração deste trecho.' : null], ['Começa no quadro', number(general.start_frame)], ['Velocidade', wasNow(clipSpeed(before, !both && mod), clipSpeed(clip, mod))], ['Duração no editor', general.duration_length_exibida + (general.duration_kind === 'customized' ? ' (' + number(general.duration_value) + ')' : ''), mod ? 'Valor do jogo original.' : null]])),
      section('Movimento do personagem', facts([['Avanço calculado', number(clip.time?.advance), 'Em unidades do jogo.'], ['Começa a andar no quadro', general.char_start_move_frame_none ? '—' : number(general.char_start_move_frame), general.char_start_move_frame < 0 ? 'Negativo conta a partir do fim.' : null], ['Distância X / Y', number(general.char_x_distance) + ' / ' + number(general.char_y_distance)], ['Deslize X / Y', number(general.char_x_slide) + ' / ' + number(general.char_y_slide)]])),
      box(hitboxes[0], 0), box(hitboxes[1], 1)));
}

// ---------- início
async function start() {
  [data] = await Promise.all([readJSON('data/golpes.json'), LabMod.load(), readJSON('data/anm-mod.json').then(file => { anmMod = file.actions; })]);
  byCode = Object.fromEntries(data.characters.map(item => [item.code, item]));
  const text = index => index < 0 ? null : data.texts[index];
  for (const [code, list] of Object.entries(data.actions)) {
    actions[code] = Object.fromEntries(Object.entries(list).map(([id, [name, namePt, command, damage, hits, chakraCost, flags, first, active, reaction, knockback, direction, hitStop, hitInterval, kawarimi, condition, guard, minimum]]) =>
      [id, { name, namePt, command, damage, hits, chakra: chakraCost, flags: flags.map(flag => data.flags[flag]), first, active, reaction: text(reaction), knockback, direction, hitStop, hitInterval, kawarimi, condition: text(condition), guard: text(guard), minimum }]));
  }
  moves = data.moves.map(([code, group, namePt, name, command, ids, first, kawarimi, contacts, window, nameJp, unlisted, measured, test]) =>
    ({ code, group, namePt, name, command, ids, key: ids.join('-'), first, kawarimi, contacts, window, nameJp, unlisted, measured, test, stages: ids.map(id => actions[code][id]) }));
  for (const move of moves) if (move.group === 'jutsu') for (const id of move.ids) jutsuActs.set(move.code + ':' + id, move);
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

  $('#f-group').append(...Object.entries(GROUPS).map(([value, name]) => el('option', { value, text: name })));
  $('#f-kaw').append(...data.kawarimi.map((rule, value) => el('option', { value, text: rule })));
  startTable();

  for (const button of document.querySelectorAll('.mv-views button')) button.addEventListener('click', () => setView(button.dataset.view));
  $('#roster-search').addEventListener('input', renderRoster);
  // Etiquetas do mod na lista de golpes: a escolha fica guardada no navegador.
  const tags = $('#show-tags'), showTags = () => $('#groups').classList.toggle('no-mod-tags', !tags.checked);
  try { tags.checked = localStorage.getItem('moveset-etiquetas') !== 'nao'; } catch { /* sem armazenamento, começa ligado */ }
  showTags();
  tags.addEventListener('change', () => { showTags(); try { localStorage.setItem('moveset-etiquetas', tags.checked ? 'sim' : 'nao'); } catch { /* vale só até sair da página */ } });
  $('#defense').addEventListener('change', render);
  $('#a-version').addEventListener('change', event => { state.version = event.target.value; writeUrl(); renderAnm(); });
  $('#a-move').addEventListener('change', event => { state.move = findMove(state.code, event.target.value); state.stage = state.anm = 0; writeUrl(); renderAnm(); });
  document.addEventListener('keydown', event => { if (event.key !== 'Escape') return; if ($('#pick').open) { $('#pick').open = false; $('#pick summary').focus(); } else if (!$('#panel').hidden) closePanel(); });
  addEventListener('popstate', readUrl);
  $('#status').hidden = true;
  readUrl();
}

start().catch(error => { console.error(error); $('#status').hidden = false; $('#status').textContent = 'Não foi possível carregar os golpes.'; });
