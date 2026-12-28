'use strict';
// O que a regra geral mudou em um personagem, golpe por golpe. Usado por sugestoes.html e sugestao.html.
// Os golpes vêm de data/golpes.json; as mudanças, de data/mudancas-mod.json (veja LabMod em mudancas.js);
// como o Awakening ligava no jogo original e as medidas à parte, de data/regra-extra.json.
const LabRegra = (() => {
  const { el } = LabMod;
  const GROUPS = [['combo', 'Combos'], ['simples', 'Golpes simples'], ['aereo', 'Golpes aéreos'], ['jutsu', 'Jutsus'], ['outros', 'Outros golpes']];
  // Mudanças de golpe que mexem no dano que ele tira.
  const DAMAGE = new Set(['Dano', 'Dano na defesa', 'Tinta mais forte', 'Golpe trocado', 'Jutsu trocado', 'Acerta menos vezes']);
  const CHARGE = 'Carrega mais rápido';
  const BASE_AURA = 'Quantos Awakenings', BASE_DAMAGE = 'Dano da kunai comum';
  let extra = {};
  const plural = (count, one, many) => count + ' ' + (count === 1 ? one : many);
  const own = code => extra[code] ?? {};
  const changes = code => [...LabMod.profile(code).moves.filter(LabMod.isChange), ...(own(code).moves ?? [])];

  /** Carrega tudo o que as páginas usam e devolve [golpes, personagens]. */
  async function load() {
    const [golpes, cast, more] = await Promise.all(['golpes', 'personagens', 'regra-extra'].map(async name => {
      const response = await fetch('data/' + name + '.json');
      if (!response.ok) throw Error(name + ': HTTP ' + response.status);
      return response.json();
    }).concat(LabMod.load()));
    extra = more.characters;
    return [golpes, cast];
  }
  function movesOf(golpes, code) {
    const at = name => golpes.move_fields.indexOf(name);
    return golpes.moves.filter(row => row[at('code')] === code)
      .map(row => ({ group: row[at('group')], name: row[at('name_pt')] ?? row[at('name')], command: row[at('command')], ids: row[at('actions')] }));
  }
  const hits = (mark, move) => move.ids.some(id => mark.acts.includes(id));
  /** Separa as mudanças: as que valem para quase todos os golpes e as de cada golpe. */
  function analyze(golpes, code) {
    const all = movesOf(golpes, code), every = changes(code);
    // Golpes que o mod tirou do jogo ficam numa lista à parte.
    const out = every.filter(mark => mark.removed), marks = every.filter(mark => !mark.removed);
    const gone = all.filter(move => out.some(mark => move.ids.every(id => mark.acts.includes(id)))), moves = all.filter(move => !gone.includes(move));
    const wide = marks.filter(mark => mark.when === 'aura' && moves.length > 4 && moves.filter(move => hits(mark, move)).length >= moves.length * .7);
    const rest = marks.filter(mark => !wide.includes(mark));
    const first = (mark, move) => move.ids.findIndex(id => mark.acts.includes(id));
    const groups = GROUPS.map(([id, title]) => ({ id, title, moves: moves.filter(move => move.group === id)
      .map(move => ({ ...move, aura: wide.filter(mark => hits(mark, move)), marks: rest.filter(mark => hits(mark, move)).sort((a, b) => first(a, move) - first(b, move)) })) })).filter(group => group.moves.length);
    return { moves, marks, gone, out, wide, groups, loose: rest.filter(mark => !moves.some(move => hits(mark, move))) };
  }

  /** Tabela de antes e depois. Cada linha: { name, note, before, after, same }. */
  const table = (first, list) => el('table', { class: 'mod-table sg-table rg-table' },
    el('thead', {}, el('tr', {}, [first, 'Antes', 'Depois'].map(text => el('th', { scope: 'col', text })))),
    el('tbody', {}, list.map(row => el('tr', {}, el('th', { scope: 'row' }, row.name, row.note ? el('small', { text: row.note }) : null),
      el('td', { class: 'mod-old', 'data-label': 'Antes', text: row.before }), el('td', { class: row.before === row.after ? null : row.worse ? 'sg-worse' : 'mod-new', 'data-label': 'Depois', text: row.before === row.after ? 'igual' : row.after })))));
  /** Em que golpe da sequência a mudança cai. */
  function stage(mark, ids) {
    const at = ids.flatMap((id, index) => mark.acts.includes(id) ? [index + 1 + 'º'] : []);
    return ids.length < 2 ? null : at.length === ids.length ? 'golpe todo' : at.join(' e ').replace(/ e (?=.* e )/g, ', ') + (at.length > 1 ? ' golpes' : ' golpe');
  }
  const markRows = (marks, ids) => table('O que mudou', marks.map(mark => ({ name: mark.label, before: mark.before, after: mark.after, worse: mark.worse,
    note: [ids ? stage(mark, ids) : null, mark.when === 'aura' ? 'só com Awakening' : null].filter(Boolean).join(' · ') })));
  const command = text => text && text !== '???' ? el('span', { class: 'sg-command' }, text.includes('L') || text.includes('R') ? LabPad.view(text) : text) : null;
  const card = (code, move, number) => el('article', { class: 'rg-move' },
    el('header', {}, el('h3', { text: number ? `Combo ${number}: ${move.name}` : move.name }), command(move.command), el('span', { class: 'sg-acts', text: move.ids.map(id => '#' + id).join(' ') }),
      move.marks.length ? el('a', { href: `moveset.html?personagem=${code}&golpe=${move.marks[0].acts.find(id => move.ids.includes(id)) ?? move.ids[0]}`, text: 'Ver no Moveset →' }) : null),
    move.marks.length ? markRows(move.marks, move.ids) : el('p', { class: 'rg-none', text: move.aura.length ? 'Só muda com Awakening: ' + move.aura.map(mark => mark.label.toLowerCase()).join(', ') + '.' : 'Sem mudança.' }));

  function kawarimiTable(golpes, code, moves) {
    const list = Object.entries(LabMod.kawarimi_all(code)).map(([id, change]) => {
      const move = moves.find(item => item.ids.includes(+id));
      return { id: +id, change, move, stage: move ? move.ids.indexOf(+id) + 1 : 0 };
    });
    return el('details', { class: 'rg-more' }, el('summary', { text: `Kawarimi: ${plural(list.length, 'ação mudou', 'ações mudaram')}` }),
      el('table', { class: 'mod-table sg-table rg-table' }, el('thead', {}, el('tr', {}, ['Golpe', 'Antes', 'Depois'].map(text => el('th', { scope: 'col', text })))),
        el('tbody', {}, list.map(({ id, change, move, stage }) => el('tr', {},
          el('th', { scope: 'row' }, move ? move.name : 'Ação', el('small', { text: [move && move.ids.length > 1 ? 'golpe ' + stage : null, '#' + id].filter(Boolean).join(' · ') })),
          el('td', { class: 'mod-old', 'data-label': 'Antes', text: change[0] }), el('td', { class: 'mod-new', 'data-label': 'Depois', text: change[1] }))))));
  }
  /** O que o personagem ganhou, mudou ou perdeu no Awakening. */
  function auraInfo(code) {
    const mod = LabMod.profile(code), more = own(code);
    return mod.auras.map((aura, index) => {
      const old = more.auras?.[index] ?? {}, isNew = !aura.duration0;
      const seconds = value => value == null ? 'sem fim' : value + ' s';
      const penalty = mod.fee?.split('; ').filter(text => !/vez/.test(text) && !/barra fica apagada/.test(text)).join('; ');
      const count = mod.base.find(row => row[0] === BASE_AURA);
      const row = (name, before, after) => ({ name, before, after });
      const main = [
        isNew ? row('Awakening', 'não tinha', 'tem') : null,
// O jogo original não tem barra de pontos: a linha mostra como cada um ligava e não conta para o filtro.
        { ...row('Pontuação para ativar', isNew ? '—' : old.trigger0 ? 'sem pontos: ' + old.trigger0 : 'sem barra de pontos', aura.free ? 'nenhuma, liga quando quiser' : aura.cost + ' pontos'), trigger: true },
        row('Duração', aura.duration0 ?? '—', seconds(aura.duration)),
        // O debuff e o limite do jogo original ainda não foram conferidos.
        penalty ? row('Debuff ou custo', isNew ? '—' : 'não conferido', penalty) : null,
        aura.limit ? row('Vezes por luta', isNew ? '—' : 'não conferido', String(aura.limit)) : null,
        count && !index ? row(...count) : null,
      ].filter(Boolean);
      const attrs = aura.attrs.map(item => row(...item));
      return { label: aura.label, isNew, main, changed: attrs.filter(item => item.before !== item.after), same: attrs.filter(item => item.before === item.after) };
    });
  }
  const auraChanged = code => auraInfo(code).some(aura => aura.changed.length || aura.main.some(row => !row.trigger && row.before !== row.after));

  function awakening(code, wide) {
    const auras = auraInfo(code), mod = LabMod.profile(code), { effects } = mod;
    if (!auras.length && !wide.length) return null;
    const lower = text => text[0].toLowerCase() + text.slice(1);
    return el('section', { class: 'sg-section', id: 'awakening' }, el('h2', { text: 'Awakening' }),
      auras.map(aura => el('div', { class: 'rg-block' }, aura.label ? el('h3', { text: 'Awakening ' + lower(aura.label) }) : null,
        table('Ativação e atributos', [...aura.main, ...aura.changed]),
        !mod.fee ? el('p', { class: 'rg-same', text: 'Sem debuff nem custo na versão atual.' }) : null,
        aura.same.length ? el('p', { class: 'rg-same' }, el('strong', { text: 'Sem mudança: ' }), aura.same.map(row => lower(row.name) + ' ' + row.after).join('; ') + '.') : null)),
      wide.length ? el('div', { class: 'rg-block' }, el('h3', { text: 'Em quase todos os golpes' }), markRows(wide)) : null,
      effects.length ? el('details', { class: 'rg-more' }, el('summary', { text: 'Todos os efeitos na versão atual' }), el('ul', { class: 'rg-effects' }, effects.map(effect => el('li', { text: (effect.level ? effect.level + ': ' : '') + effect.text })))) : null);
  }
  function r1Section(code, title = 'R1 no Awakening') {
    const { r1 } = LabMod.profile(code);
    if (!r1) return null;
    const damage = LabMod.r1Damage(r1);
    const facts = [['Tipo', r1.type], ['Usos por Awakening', r1.uses ? String(r1.uses) : null], ['Quanto gasta', r1.spend], ['Dano', damage.text, damage.note]].filter(item => item[1]);
    return el('section', { class: 'sg-section', id: 'mecanica-r1' }, el('h2', { text: title }),
      el('div', { class: 'rg-r1' }, el('div', {}, r1.name ? el('h3', { text: r1.name }) : null, el('p', { text: r1.text }),
        el('p', { class: 'rg-same' }, 'Não existia no jogo original. ', el('a', { href: 'mod.html?ver=r1&personagem=' + code, text: 'Como funciona o R1 →' }))),
        el('dl', {}, facts.flatMap(([name, value, note]) => [el('dt', { text: name }), el('dd', {}, value, note ? el('small', { text: note }) : null)]))));
  }
  function attributes(code) {
    const list = [...LabMod.profile(code).base, ...(own(code).base ?? [])].filter(row => row[0] !== BASE_AURA);
    return list.length ? el('section', { class: 'sg-section', id: 'atributos' }, el('h2', { text: 'Atributos' }), table('Atributo', list.map(([name, before, after]) => ({ name, before, after })))) : null;
  }
  /** R1, Awakening e atributos: o que muda fora dos golpes. */
  const outside = (code, wide = [], title) => [r1Section(code, title), awakening(code, wide), attributes(code)].filter(Boolean);

  function view(golpes, code) {
    const found = analyze(golpes, code), wideNames = found.wide.map(mark => mark.label.toLowerCase()).join(' e ');
    const sections = found.groups.map(group => {
      const combo = group.id === 'combo', shown = combo ? group.moves : group.moves.filter(move => move.marks.length), rest = group.moves.filter(move => !shown.includes(move));
      const line = (label, list) => list.length ? el('p', { class: 'rg-same' }, el('strong', { text: label }), list.map(move => move.name + (move.command && move.command !== '???' ? ' ' + move.command : '')).join(', ')) : null;
      return el('section', { class: 'sg-section', id: group.id }, el('h2', { text: group.title }),
        combo && wideNames ? el('p', { class: 'sg-lead' }, `Com Awakening, quase todos os golpes também mudam: ${wideNames}. `, el('a', { href: '#awakening', text: 'Ver no Awakening' })) : null,
        shown.map((move, index) => card(code, move, combo ? index + 1 : 0)),
        line('Só mudam com Awakening: ', rest.filter(move => move.aura.length)), line('Sem mudança: ', rest.filter(move => !move.aura.length)));
    });
    const kawarimi = LabMod.kawarimiCount(code), other = found.gone.length || found.loose.length || kawarimi;
    return { found, nodes: [...sections, ...outside(code, found.wide),
      other ? el('section', { class: 'sg-section', id: 'outras' }, el('h2', { text: 'Outras mudanças' }),
        found.loose.length ? markRows(found.loose) : null,
        found.gone.length ? el('p', { class: 'rg-same' }, el('strong', { text: 'Não saem mais no mod: ' }), found.gone.map(move => move.name).join(', ') + '. ' + found.out[0].after) : null,
        kawarimi ? kawarimiTable(golpes, code, [...found.moves, ...found.gone]) : null) : null].filter(Boolean) };
  }
  /** Resumo para o botão do personagem e para os filtros. */
  function summary(golpes, code) {
    const found = analyze(golpes, code), mod = LabMod.profile(code), hit = found.moves.filter(move => found.marks.some(mark => hits(mark, move))).length;
    const names = [...new Set(found.marks.map(mark => /^R1/.test(mark.label) ? mark.label : mark.label[0].toLowerCase() + mark.label.slice(1)))];
    return { hit, total: found.moves.length, count: found.marks.length, kawarimi: LabMod.kawarimiCount(code), names,
      damage: found.marks.some(mark => DAMAGE.has(mark.label)) || mod.base.some(row => row[0] === BASE_DAMAGE), charge: found.marks.some(mark => mark.label === CHARGE), awakening: auraChanged(code), r1: Boolean(mod.r1), attributes: Boolean(attributes(code)) };
  }
  return { load, view, summary, analyze, outside, plural };
})();
