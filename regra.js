'use strict';
// O que a regra geral mudou em um personagem, golpe por golpe. Usado por sugestoes.html e sugestao.html.
// Os golpes vêm de data/golpes.json e as mudanças, de data/mudancas-mod.json (veja LabMod em mudancas.js).
const LabRegra = (() => {
  const { el } = LabMod;
  const GROUPS = [['combo', 'Combos', 'Em todos os combos'], ['simples', 'Golpes simples', 'Em todos os golpes simples'], ['aereo', 'Golpes aéreos', 'Em todos os golpes aéreos'], ['jutsu', 'Jutsus', 'Nos dois jutsus'], ['outros', 'Outros golpes', 'Em todos estes golpes']];
  const plural = (count, one, many) => count + ' ' + (count === 1 ? one : many);
  const stages = list => (list.length > 1 ? 'golpes ' : 'golpe ') + list.join(' e ').replace(/ e (?=.* e )/g, ', ');
  const changes = code => LabMod.profile(code).moves.filter(LabMod.isChange);

  // A regra geral voltou estes jutsus à ordem original, e golpes.json ainda traz os comandos trocados no Zabuza. Falta conferir os outros.
  const SWAPPED = ['ROC', 'SKR', 'ZBZ', 'KNK', 'TMR'];
  function movesOf(golpes, code) {
    const at = name => golpes.move_fields.indexOf(name);
    return golpes.moves.filter(row => row[at('code')] === code)
      .map(row => ({ group: row[at('group')], name: row[at('name_pt')] ?? row[at('name')], command: row[at('group')] === 'jutsu' && SWAPPED.includes(code) ? null : row[at('command')], ids: row[at('actions')] }));
  }
  /** Separa as mudanças: as que valem para o personagem todo, para um grupo inteiro ou para golpes específicos. */
  function analyze(golpes, code) {
    const all = movesOf(golpes, code), every = changes(code);
    // Golpes que o mod tirou do jogo ficam numa lista à parte.
    const out = every.filter(mark => mark.removed), marks = every.filter(mark => !mark.removed);
    const gone = all.filter(move => out.some(mark => move.ids.every(id => mark.acts.includes(id)))), moves = all.filter(move => !gone.includes(move));
    const hits = (mark, move) => move.ids.some(id => mark.acts.includes(id));
    const wide = marks.filter(mark => moves.length > 4 && moves.filter(move => hits(mark, move)).length >= moves.length * .7);
    const rest = marks.filter(mark => !wide.includes(mark)), placed = new Set(wide);
    const groups = GROUPS.map(([id, title, sharedTitle]) => {
      const own = moves.filter(move => move.group === id);
      const shared = rest.filter(mark => own.length > 1 && own.every(move => hits(mark, move)));
      const changed = own.map(move => ({ ...move, marks: rest.filter(mark => !shared.includes(mark) && hits(mark, move)) })).filter(move => move.marks.length);
      for (const mark of [...shared, ...changed.flatMap(move => move.marks)]) placed.add(mark);
      return { id, title, sharedTitle, shared, changed, same: shared.length ? [] : own.filter(move => !changed.some(item => item.ids === move.ids)), total: own.length, sharedStages: own };
    }).filter(group => group.total);
    return { moves, marks, gone, out, wide, groups, loose: marks.filter(mark => !placed.has(mark)), kawarimi: LabMod.kawarimiCount(code) };
  }

  /** Em que golpe da sequência a mudança cai, quando é o mesmo em todos os golpes do grupo. */
  const sameStage = (mark, moves) => {
    const found = moves.map(move => move.ids.flatMap((id, index) => mark.acts.includes(id) ? [index + 1] : []).join());
    return found.every(item => item === found[0]) && moves.some(move => found[0].split(',').length < move.ids.length) ? stages(found[0].split(',')) : null;
  };
  function rows(marks, ids, whereOf) {
    return el('table', { class: 'mod-table sg-table rg-table' },
      el('thead', {}, el('tr', {}, ['O que mudou', 'Antes', 'Depois'].map(text => el('th', { scope: 'col', text })))),
      el('tbody', {}, marks.map(mark => {
        const at = ids ? ids.flatMap((id, index) => mark.acts.includes(id) ? [index + 1] : []) : [];
        const where = ids && ids.length > 1 && at.length < ids.length ? stages(at) : whereOf?.(mark) ?? null;
        const notes = [where, mark.when === 'aura' ? 'só com Awakening' : null].filter(Boolean).join(' · ');
        return el('tr', {}, el('th', { scope: 'row' }, mark.label, notes ? el('small', { text: notes }) : null),
          el('td', { class: 'mod-old', 'data-label': 'Antes', text: mark.before }), el('td', { class: 'mod-new', 'data-label': 'Depois', text: mark.after }));
      })));
  }
  const acts = ids => el('span', { class: 'sg-acts', text: ids.map(id => '#' + id).join(' ') });
  const command = text => text && text !== '???' ? el('span', { class: 'sg-command' }, text.includes('L') || text.includes('R') ? LabPad.view(text) : text) : null;
  const card = (code, move) => el('article', { class: 'rg-move' },
    el('header', {}, el('h3', { text: move.name }), command(move.command), acts(move.ids),
      el('a', { href: `moveset.html?personagem=${code}&golpe=${move.marks[0].acts.find(id => move.ids.includes(id))}`, text: 'Ver no Moveset →' })),
    rows(move.marks, move.ids));
  const block = (title, marks, moves) => el('article', { class: 'rg-move rg-shared' }, el('header', {}, el('h3', { text: title })), rows(marks, null, mark => sameStage(mark, moves)));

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
  function awakening(code) {
    const mod = LabMod.profile(code), { r1 } = mod;
    if (!mod.auras.length && !mod.base.length) return null;
    return el('details', { class: 'rg-more' }, el('summary', { text: mod.auras.length ? 'Awakening' + (r1 ? ' e R1' : '') : 'Valores gerais' }),
      el('div', { class: 'rg-aura' }, LabMod.auraTables(code), mod.base.length ? LabMod.table('Outras mudanças', mod.base) : null,
        r1 ? el('div', { class: 'mod-r1' }, el('h4', { text: 'R1 durante o Awakening' }), el('p', { text: r1.text }), el('p', {}, el('a', { href: 'r1.html?personagem=' + code, text: 'Como funciona o R1 →' }))) : null));
  }
  function view(golpes, code) {
    const found = analyze(golpes, code);
    const sections = found.groups.map(group => el('section', { class: 'sg-section', id: group.id },
      el('h2', { text: group.title }),
      group.shared.length ? block(group.sharedTitle, group.shared, group.sharedStages) : null,
      group.changed.map(move => card(code, move)),
      group.same.length ? el('p', { class: 'rg-same' }, el('strong', { text: 'Sem mudança: ' }), group.same.map((move, index) => el('span', {}, move.name + ' ', move.command && move.command !== '???' ? move.command : '', index < group.same.length - 1 ? ', ' : ''))) : null));
    return { found, nodes: [
      found.wide.length || found.loose.length ? el('section', { class: 'sg-section', id: 'todos' }, el('h2', { text: 'No personagem todo' }),
        found.wide.length ? rows(found.wide) : null, found.loose.length ? rows(found.loose) : null) : null,
      ...sections,
      el('section', { class: 'sg-section', id: 'geral' }, el('h2', { text: 'Fora do moveset' }),
        found.gone.length ? el('p', { class: 'rg-same' }, el('strong', { text: 'Não saem mais no mod: ' }), found.gone.map(move => move.name).join(', ') + '. ' + found.out[0].after) : null,
        found.kawarimi ? kawarimiTable(golpes, code, [...found.moves, ...found.gone]) : null, awakening(code)),
    ].filter(Boolean) };
  }
  /** Resumo de uma linha para o botão do personagem. */
  function summary(golpes, code) {
    const found = analyze(golpes, code), hit = found.moves.filter(move => found.marks.some(mark => move.ids.some(id => mark.acts.includes(id)))).length;
    const names = [...new Set(found.marks.map(mark => /^R1/.test(mark.label) ? mark.label : mark.label[0].toLowerCase() + mark.label.slice(1)))];
    return { hit, total: found.moves.length, count: found.marks.length, kawarimi: found.kawarimi, names };
  }
  return { view, summary, analyze, plural };
})();
