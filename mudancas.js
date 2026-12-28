'use strict';
// O que o mod mudou em cada personagem e golpe. Usado pelo Moveset, pelo Awakening e pela página do R1.
// Os dados vêm de data/mudancas-mod.json, gerado por tools/gerar_mudancas.py.
const LabMod = (() => {
  let data = { characters: {}, kawarimi: {} };
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value);
    }
    node.append(...children.flat().filter(child => child != null && child !== false));
    return node;
  }
  async function load() {
    const response = await fetch('data/mudancas-mod.json');
    if (!response.ok) throw Error('HTTP ' + response.status);
    return data = await response.json();
  }
  const profile = code => data.characters[code] ?? { auras: [], effects: [], moves: [], base: [] };
  /** Mudanças que atingem alguma das ações; stages diz em quais posições da sequência. */
  const marks = (code, ids) => profile(code).moves.map(mark => ({ ...mark, stages: ids.flatMap((id, index) => mark.acts.includes(id) ? [index + 1] : []) })).filter(mark => mark.stages.length);
  const isChange = mark => !mark.native;
  const kawarimi = (code, id) => data.kawarimi[code]?.[id] ?? null;
  const kawarimiCount = code => Object.keys(data.kawarimi[code] ?? {}).length;

  const pair = (before, after, same) => [el('td', { class: 'mod-old', 'data-label': 'Original', text: before }), el('td', { class: same ? null : 'mod-new', 'data-label': 'Mod', text: same ? 'igual' : after })];
  const table = (caption, rows) => el('table', { class: 'mod-table' }, el('caption', { text: caption }),
    el('thead', {}, el('tr', {}, el('td'), el('th', { scope: 'col', text: 'Original' }), el('th', { scope: 'col', text: 'Mod' }))),
    el('tbody', {}, rows.map(([label, before, after]) => el('tr', {}, el('th', { scope: 'row', text: label }), pair(before, after, before === after)))));
  function auraRows(aura, code) {
    const none = !aura.duration0;
    return [
      ['Como liga', none ? 'Não tinha Awakening' : 'Gatilho do jogo', aura.free ? 'R1, quando quiser' : 'R1 com ' + aura.cost + ' pontos na barra'],
      ['Duração', aura.duration0 ?? '—', aura.free ? 'sem fim' : aura.duration + ' s'],
      aura.limit ? ['Vezes por luta', 'sem limite', String(aura.limit)] : null,
      ...aura.attrs,
      profile(code).fee && !profile(code).fee.startsWith('Perde') ? ['Custo de usar', 'nenhum', profile(code).fee] : null,
    ].filter(Boolean);
  }
  const auraTables = code => profile(code).auras.map(aura => table(aura.label ? 'Awakening ' + aura.label.toLowerCase() : 'Awakening', auraRows(aura, code)));
  const chip = (kind, text, title) => el('span', { class: 'chip chip-' + kind, title }, text);
  /** Etiquetas curtas: uma do mod, uma do Awakening. */
  function chips(code, ids) {
    const list = marks(code, ids), always = list.filter(mark => isChange(mark) && !mark.tag && mark.when === 'sempre'), aura = list.filter(mark => mark.when === 'aura' && !mark.removed);
    const label = group => { const names = [...new Set(group.map(mark => mark.label))]; return names[0] + (names.length > 1 ? ' +' + (names.length - 1) : ''); };
    const tip = group => group.map(mark => mark.label + ': ' + mark.after).join('\n');
    const changed = aura.filter(isChange);
    return [
      always.length ? chip('mod', 'Mod · ' + label(always), tip(always)) : null,
      ...list.filter(mark => mark.tag).map(mark => chip('mod', mark.tag, 'Original: ' + mark.before + '\nMod: ' + mark.after)),
      changed.length ? chip('aura', 'AWK · ' + label(changed), 'Com o Awakening ligado\n' + tip(changed)) : aura.length ? chip('aura', 'Só no AWK', 'Só com o Awakening ligado. Já existia no jogo original') : null,
      list.some(mark => mark.removed) ? chip('off', 'Fora do mod', tip(list.filter(mark => mark.removed))) : null,
    ].filter(Boolean);
  }
  /** Golpe que o mod trocou por outro, com nome e dano próprios. */
  const swap = (code, ids) => marks(code, ids).find(mark => mark.name) ?? null;
  /** Quanto o mod multiplica o dano original da ação (1 = igual). */
  const scale = (code, id) => profile(code).scale?.[id] ?? 1;
  /** Dano no mod (R1 ou golpe trocado): só o que foi medido. */
  function r1Damage({ damage }) {
    const pct = value => value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + '%';
    if (!damage) return { text: 'Não medido', short: true };
    if (damage.none) return { text: 'Sem dano', short: true };
    return { text: damage.min === damage.max ? pct(damage.max) : pct(damage.min).replace('%', '') + ' a ' + pct(damage.max), note: 'Medido no mod em ' + damage.date + '.' + (damage.note ? ' ' + damage.note : '') };
  }
  const kawarimi_all = code => data.kawarimi[code] ?? {};
  return { load, el, r1Damage, kawarimi_all, swap, scale, profile, marks, isChange, kawarimi, kawarimiCount, table, auraTables, chips, chip, get source() { return data.source; }, get characters() { return data.characters; } };
})();
