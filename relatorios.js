'use strict';
// Página Relatórios. As contas ficam em impacto.js; aqui só a apresentação.
(async () => {
  const { el } = LabMod, $ = id => document.getElementById(id);
  const plain = text => String(text).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const number = (value, digits = 1, least = 0) => value.toLocaleString('pt-BR', { minimumFractionDigits: least, maximumFractionDigits: digits });
  const plural = (count, one, many) => count + ' ' + (count === 1 ? one : many);
  const names = list => list.map(person => person.title).sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ');
  const face = person => el('img', { class: 'rl-face', src: 'assets/portraits/' + person.code + '.png', alt: '', width: 44, height: 44, loading: 'lazy' });
  const page = person => `sugestao.html?personagem=${person.code}&ver=regra`;

  const json = async name => { const response = await fetch('data/' + name + '.json'); if (!response.ok) throw Error(name + ': HTTP ' + response.status); return response.json(); };
  const [[golpes, cast], extra] = await Promise.all([LabRegra.load(), json('regra-extra')]);
  const people = LabImpacto.run({ golpes, cast, extra: extra.characters, mod: { characters: LabMod.characters, kawarimi: Object.fromEntries(cast.records.map(person => [person.code, LabMod.kawarimi_all(person.code)])) } })
    .map(person => ({ ...person, ...{ regra: LabRegra.summary(golpes, person.code) } })).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  const base = people.filter(person => person.base);

  // before e after do mesmo personagem; high e low dizem em palavras o que é ficar acima ou abaixo do padrão.
  const pct = value => number(value, 1, 1) + '%', times = value => '×' + number(value, 2, 2), sec = value => number(value, 2, 2) + ' s';
  const DAMAGE_NOTE = 'Usa o dano medido no jogo original, contra defesa 100, e a mudança que o mod fez. A equipe está conferindo de novo esses danos, então os valores podem mudar.';
  const METRICS = [
    { id: 'dano', name: 'Maior dano em uma sequência de ○', text: pct, get: p => [p.damage.before?.value, p.damage.after?.value], high: 'dano alto sem Awakening', low: 'dano baixo sem Awakening', about: 'A sequência de ○ que mais tira vida, sem Awakening. ' + DAMAGE_NOTE },
    { id: 'dano-aura', name: 'Maior dano de ○ com Awakening', text: pct, get: p => [p.damage.auraBefore, p.damage.auraAfter].map(item => item?.value), high: 'dano alto com Awakening', low: 'dano baixo com Awakening', about: 'A melhor sequência com o bônus de ataque do Awakening. É conta, não medição. ' + DAMAGE_NOTE },
    { id: 'defesa', name: 'Dano que leva', text: times, get: p => [p.hurt.before, p.hurt.after], high: 'leva dano demais', low: 'leva pouco dano', about: 'Quanto cada golpe do rival tira dele. ×1,00 é a defesa 100; acima disso, ele leva mais dano.' },
    { id: 'defesa-aura', name: 'Dano que leva com Awakening', text: times, get: p => [p.hurt.auraBefore, p.hurt.auraAfter], high: 'leva dano demais com Awakening', low: 'quase não leva dano com Awakening', about: 'Defesa do personagem vezes a proteção do Awakening. ×1,00 é a defesa 100 sem Awakening.' },
    { id: 'velocidade', name: 'Tempo do primeiro ○', text: sec, get: p => [p.start?.before, p.start?.after], high: 'primeiro ○ lento', low: 'primeiro ○ rápido', about: 'Tempo do botão até o primeiro acerto no chão. Menos tempo é melhor. Vem das tabelas do jogo.' },
    { id: 'chakra', name: 'Tempo para encher o Chakra', text: value => number(value, 1) + ' s', get: p => p.charge, high: 'recarga lenta', low: 'recarga rápida', about: 'Segurando a carga até encher tudo. O mod igualou o tempo de todos.' },
  ];
  for (const metric of METRICS) {
    metric.rows = base.map(person => { const [before, after] = metric.get(person); return { person, before: before ?? null, after: after ?? null }; }).filter(row => row.after != null);
    metric.limit = LabImpacto.fences(metric.rows.map(row => row.before).filter(value => value != null));
    for (const row of metric.rows) { row.was = row.before == null ? 0 : LabImpacto.side(row.before, metric.limit); row.now = LabImpacto.side(row.after, metric.limit); }
  }

  /* Resumo */
  const altered = people.filter(person => person.regra.count), withAura = base.filter(person => person.aura), withR1 = base.filter(person => person.r1), damaged = people.filter(person => person.regra.damage);
  const tile = (label, count, total, note) => el('div', {}, el('dt', { text: label }), el('dd', {}, String(count), el('small', { text: ' de ' + total })), el('dd', { text: note }));
  $('rl-tiles').append(
    tile('com golpes alterados', altered.length, people.length, (people.length - altered.length) + ' ainda sem mudança nos golpes'),
    tile('com dano alterado', damaged.length, people.length, 'para mais ou para menos'),
    tile('com ação própria no R1', withR1.length, withAura.length, 'nos outros, o R1 só liga o Awakening'),
    tile('com Kawarimi revisto', people.filter(person => person.kawarimi.actions).length, people.length, people.reduce((sum, person) => sum + person.kawarimi.actions, 0) + ' ações mudaram de regra'));
  const awake = base.filter(person => person.awakening), pushLimit = LabImpacto.fences(awake.map(person => person.awakening.push));
  const found = METRICS.flatMap(metric => metric.rows.filter(row => row.was || row.now).map(row => ({ metric, ...row })));
  const words = row => { const side = row.now || row.was, change = row.before == null || metricSame(row) ? row.metric.text(row.after) : row.metric.text(row.before) + ' → ' + row.metric.text(row.after); return row.metric[side > 0 ? 'high' : 'low'] + ': ' + change; };
  const metricSame = row => row.metric.text(row.before) === row.metric.text(row.after);
  const extraNew = awake.filter(person => LabImpacto.side(person.awakening.push, pushLimit) > 0).map(person => ({ person, text: `mais tempo com ataque extra: cerca de ${number(person.awakening.uptime, 0)} s por luta com +${number(person.awakening.attack * 100, 0)}%, por ${person.awakening.cost} pontos` }));
  const groups = [
    ['Novos com o mod', [...found.filter(row => !row.was && row.now).map(row => ({ person: row.person, text: words(row) })), ...extraNew], 'Nenhum personagem saiu do padrão por causa do mod.'],
    ['Já eram e continuam', found.filter(row => row.was && row.now).map(row => ({ person: row.person, text: words(row) })), 'Nenhum.'],
    ['Voltaram ao padrão', found.filter(row => row.was && !row.now).map(row => ({ person: row.person, text: words(row) })), 'Nenhum.'],
  ];
  $('rl-findings').append(...groups.map(([title, list, empty]) => {
    const merged = [...new Set(list.map(item => item.person))].map(person => ({ person, texts: list.filter(item => item.person === person).map(item => item.text) }));
    return el('div', {}, el('h4', { text: `${title} (${merged.length})` }), merged.length ? el('ul', {}, merged.map(({ person, texts }) => el('li', {}, face(person), el('span', {}, el('a', { href: page(person), text: person.title }), texts.map(text => el('small', { text: text[0].toUpperCase() + text.slice(1) })))))) : el('p', { class: 'rl-lead', text: empty }));
  }));

  /* Quem já foi alterado */
  const SPEED = new Set(['Sai mais rápido', 'Sai mais devagar', 'Carrega mais rápido', 'Counter mais rápido']);
  const speed = person => LabMod.profile(person.code).moves.some(mark => SPEED.has(mark.label));
  const SHOW = [
    ['', 'Todos', () => true], ['same', 'Golpes ainda sem mudança', person => !person.regra.count], ['moves', 'Com golpes alterados', person => person.regra.count], ['damage', 'Com dano alterado', person => person.regra.damage],
    ['speed', 'Com velocidade alterada', speed], ['r1', 'Com ação no R1', person => person.r1], ['nor1', 'Sem ação no R1', person => person.aura && !person.r1],
  ];
  $('rl-show').append(...SHOW.map(([value, label, test]) => el('option', { value, text: `${label} (${people.filter(test).length})` })));
  const cell = (yes, text = 'Sim', none = 'Não') => el('td', { class: yes ? 'rl-yes' : 'is-none', text: yes ? text : none });
  function matrix() {
    const query = plain($('rl-search').value.trim()), test = SHOW.find(item => item[0] === $('rl-show').value)[2];
    const list = people.filter(person => test(person) && plain(person.title + ' ' + person.code).includes(query));
    $('rl-count').textContent = `${list.length} de ${people.length}`;
    $('rl-matrix').replaceChildren(el('thead', {}, el('tr', {}, ['Personagem', 'Golpes', 'Dano', 'Velocidade', 'Awakening', 'R1', 'Atributos', 'Kawarimi', 'Ganhos', 'Perdas'].map(text => el('th', { scope: 'col', text })))),
      el('tbody', {}, list.length ? list.map(person => el('tr', {}, el('th', { scope: 'row' }, el('a', { href: page(person) }, face(person), el('span', { text: person.title }))),
        cell(person.regra.count, `${person.regra.hit} de ${person.regra.total}`), cell(person.regra.damage), cell(speed(person)),
        cell(person.regra.awakening, 'Sim', person.aura ? 'Só a ativação' : 'Não tem'), cell(person.r1, person.r1?.type, person.aura ? 'Só liga' : 'Não tem'), cell(person.regra.attributes),
        cell(person.kawarimi.actions, plural(person.kawarimi.actions, 'ação', 'ações')), el('td', { class: 'is-num', text: String(person.ledger.gain.length) }), el('td', { class: 'is-num', text: String(person.ledger.loss.length) })))
        : el('tr', {}, el('td', { colspan: 10, text: 'Nenhum personagem corresponde à busca.' }))));
  }
  for (const id of ['rl-search', 'rl-show']) $(id).addEventListener('input', matrix);
  matrix();

  /* Gráficos */
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, props = {}, ...children) => { const node = document.createElementNS(NS, tag); for (const [key, value] of Object.entries(props)) if (value != null) node.setAttribute(key, value); node.append(...children.flat().filter(child => child != null)); return node; };
  function ticks(low, high, count) {
    const raw = (high - low) / count, power = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(item => item * power >= raw) * power, list = [];
    for (let value = Math.ceil(low / step - 1e-9) * step; value <= high + step * 1e-6; value += step) list.push(Number(value.toFixed(6)));
    return list;
  }
  /** Dica do ponto mais próximo do ponteiro. points: [{ x, y, key, nodes, tip }] */
  function hover(host, image, points) {
    const tip = el('div', { class: 'rl-tip', hidden: true });
    host.append(tip);
    const clear = () => { tip.hidden = true; host.classList.remove('has-on'); host.querySelectorAll('.is-on').forEach(node => node.classList.remove('is-on')); };
    const move = event => {
      const box = image.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
      const near = points.reduce((top, point) => { const gap = Math.hypot(point.x - x, point.y - y); return gap < top.gap ? { gap, point } : top; }, { gap: 26 }).point;
      clear();
      if (!near) return;
      host.classList.add('has-on');
      points.filter(point => point.key === near.key).forEach(point => point.node.classList.add('is-on'));
      tip.replaceChildren(el('strong', { text: near.key.title }), ...near.tip.map(text => el('div', { text })));
      tip.hidden = false;
      tip.style.left = Math.max(0, Math.min(near.x + 14, box.width - tip.offsetWidth)) + 'px';
      tip.style.top = near.y + 16 + 'px';
    };
    image.addEventListener('pointermove', move); image.addEventListener('pointerdown', move); image.addEventListener('pointerleave', clear);
  }
  /** Rótulos sem sobreposição: descarta o que não couber. */
  function labels(list, width) {
    const placed = [];
    return list.flatMap(({ x, y, text, level = [-13, 24, -29] }) => {
      const wide = text.length * 7.2;
      for (const shift of level) {
        const left = Math.max(0, Math.min(x - wide / 2, width - wide)), box = [left, y + shift - 12, left + wide, y + shift + 3];
        if (placed.some(other => box[0] < other[2] + 4 && box[2] > other[0] - 4 && box[1] < other[3] && box[3] > other[1])) continue;
        placed.push(box);
        const label = svg('text', { class: 'rl-name', x: left, y: y + shift }); label.textContent = text;
        return [label];
      }
      return [];
    });
  }
  function swarm() {
    const metric = METRICS.find(item => item.id === $('rl-metric').value), host = $('rl-plot'), width = host.clientWidth, { limit, rows } = metric;
    $('rl-about').textContent = metric.about;
    const small = width < 600, size = small ? 4 : 5, values = rows.flatMap(row => [row.before, row.after]).filter(value => value != null);
    const low = Math.min(...values), high = Math.max(...values), pad = (high - low) * .04, scale = value => 10 + (value - low + pad) / (high - low + 2 * pad) * (width - 20);
    const lanes = [['before', 'Jogo original'], ['after', 'Mod']].map(([key, title]) => {
      const bins = new Map(), step = size * 2 + 1;
      const dots = rows.filter(row => row[key] != null).sort((a, b) => a[key] - b[key]).map(row => { const slot = Math.round(scale(row[key]) / step), at = bins.get(slot) ?? 0; bins.set(slot, at + 1); return { row, x: scale(row[key]), at }; });
      return { key, title, dots, step, tall: Math.max(...bins.values()) };
    });
    let top = 0;
    const points = [], nodes = [], tags = [];
    for (const lane of lanes) {
      // Pontos empilhados a partir da linha de base; se a pilha for alta demais, aperta o passo.
      const step = Math.min(lane.step, 230 / lane.tall), floor = top + 62 + lane.tall * step;
      const title = svg('text', { class: 'rl-row', x: 0, y: top + 16 }); title.textContent = lane.title;
      nodes.push(title);
      for (const dot of lane.dots) {
        const y = floor - size - dot.at * step, out = dot.row[lane.key === 'before' ? 'was' : 'now'];
        const node = svg('circle', { class: 'rl-dot' + (lane.key === 'after' ? ' is-mod' : '') + (out ? ' is-out' : ''), cx: dot.x, cy: y, r: size });
        nodes.push(node);
        points.push({ x: dot.x, y, node, key: dot.row.person, tip: [dot.row.before == null ? 'Não tinha Awakening' : 'Original: ' + metric.text(dot.row.before), 'Mod: ' + metric.text(dot.row.after)] });
        if (out) {
          // Pilha no mesmo ponto: os nomes vão um acima do outro, a partir do topo dela.
          const pile = tags.find(tag => tag.lane === lane.key && tag.x === dot.x);
          if (pile) { pile.y = y; pile.names.push(dot.row.person.title); } else tags.push({ lane: lane.key, x: dot.x, y, names: [dot.row.person.title] });
        }
      }
      nodes.push(svg('line', { x1: 0, x2: width, y1: floor + 1, y2: floor + 1 }));
      top = floor + 14;
    }
    const edge = value => Math.max(0, Math.min(width, scale(value))), left = edge(limit.low), right = edge(limit.high);
    const axis = ticks(low, high, small ? 4 : 8).flatMap(value => { const label = svg('text', { x: scale(value), y: top + 10, 'text-anchor': 'middle' }); label.textContent = metric.text(value); return [svg('line', { x1: scale(value), x2: scale(value), y1: top - 13, y2: top - 7 }), label]; });
    const image = svg('svg', { height: top + 18, viewBox: `0 0 ${width} ${top + 18}`, role: 'img', 'aria-label': `${metric.name}, jogo original e mod. Os valores estão na tabela abaixo.` },
      svg('rect', { class: 'rl-band', x: left, y: 26, width: Math.max(0, right - left), height: top - 39 }), svg('line', { class: 'rl-median', x1: scale(limit.median), x2: scale(limit.median), y1: 26, y2: top - 13 }), nodes, axis, labels(tags.flatMap(tag => tag.names.map((text, index) => ({ x: tag.x, y: tag.y - index * 15, text, level: [-10, -25, -40] }))), width));
    host.replaceChildren(image);
    hover(host, image, points);
    values_table(metric);
  }
  const table = (host, head, body) => host.replaceChildren(el('thead', {}, el('tr', {}, head.map((text, index) => el('th', { scope: 'col', class: index ? 'is-num' : null, text })))),
    el('tbody', {}, body.map(([name, ...cells]) => el('tr', {}, el('th', { scope: 'row', text: name }), cells.map(text => el('td', { class: 'is-num', text }))))));
  function values_table(metric) {
    const delta = row => row.before == null ? 0 : row.after - row.before, title = row => row.person.title;
    const order = { change: (a, b) => Math.abs(delta(b)) - Math.abs(delta(a)), high: (a, b) => b.after - a.after, low: (a, b) => a.after - b.after, name: () => 0 }[$('rl-sort').value];
    table($('rl-values'), ['Personagem', 'Original', 'Mod', 'Diferença'], [...metric.rows].sort((a, b) => order(a, b) || title(a).localeCompare(title(b), 'pt-BR')).map(row => {
      const gap = delta(row), same = row.before != null && metric.text(row.before) === metric.text(row.after);
      return [title(row), row.before == null ? 'não tinha' : metric.text(row.before), metric.text(row.after), row.before == null ? 'novo' : same ? 'igual' : (gap > 0 ? '+' : '−') + metric.text(Math.abs(gap)).replace('×', '')];
    }));
  }
  $('rl-metric').append(...METRICS.map(metric => el('option', { value: metric.id, text: metric.name })));
  $('rl-metric').addEventListener('input', swarm);
  $('rl-sort').addEventListener('input', () => values_table(METRICS.find(item => item.id === $('rl-metric').value)));

  /* Ganhos e perdas */
  const net = person => person.ledger.gain.length - person.ledger.loss.length, reach = Math.max(...base.flatMap(person => [person.ledger.gain.length, person.ledger.loss.length]));
  const bar = count => el('span', {}, el('i', { style: `width:${count / reach * 82}%` }), String(count));
  const balance = person => el('details', { class: 'rl-bar' }, el('summary', {}, el('span', { text: person.title }), el('span', { class: 'rl-both', 'aria-label': `${person.ledger.loss.length} perdas e ${person.ledger.gain.length} ganhos` }, bar(person.ledger.loss.length), bar(person.ledger.gain.length))),
    [['Ganhos', person.ledger.gain], ['Perdas', person.ledger.loss], ['Outras mudanças', person.ledger.other]].map(([title, list]) => list.length ? el('p', {}, el('strong', { text: title + ': ' }), list.join(', ') + '.') : null), el('p', {}, el('a', { href: page(person), text: 'Ver tudo →' })));
  const ranked = [...base].sort((a, b) => net(b) - net(a) || b.ledger.gain.length - a.ledger.gain.length);
  $('rl-balance').append(el('div', {}, el('h3', { text: 'Mais ganharam' }), ranked.slice(0, 10).map(balance)), el('div', {}, el('h3', { text: 'Mais perderam' }), ranked.slice(-10).reverse().map(balance)));

  /* Awakening */
  const seconds = person => number(person.awakening.push, 0);
  function cost() {
    const host = $('rl-cost'), width = host.clientWidth, height = width < 600 ? 300 : 360, left = 34, bottom = height - 40, small = width < 600;
    const maxX = Math.max(...awake.map(person => person.awakening.cost)), maxY = Math.max(...awake.map(person => person.awakening.push)), minX = Math.min(...awake.map(person => person.awakening.cost)) - 15;
    const x = value => left + (value - minX) / (maxX + 12 - minX) * (width - left - 8), y = value => bottom - value / (maxY * 1.08) * (bottom - 26);
    const word = (text, props) => { const node = svg('text', props); node.textContent = text; return node; };
    const stacks = new Map();
    const points = [...awake].sort((a, b) => b.awakening.push - a.awakening.push).map(person => {
      const { cost: price, push, uptime, attack, duration } = person.awakening, spot = price + ':' + Math.round(push), copy = stacks.get(spot) ?? 0; stacks.set(spot, copy + 1);
      const at = { x: x(price) + copy * 6, y: y(push) };
      return { ...at, key: person, node: svg('circle', { class: 'rl-dot is-mod' + (LabImpacto.side(push, pushLimit) > 0 ? ' is-out' : ''), cx: at.x, cy: at.y, r: small ? 4 : 5 }), tip: [`${price} pontos, ${duration} s`, `Cerca de ${number(uptime, 0)} s por luta`, attack ? `Ataque +${number(attack * 100, 0)}%` : 'Sem ataque extra'] };
    });
    const priciest = [...points].sort((a, b) => b.key.awakening.cost - a.key.awakening.cost).slice(0, 2);
    const tags = [...new Set([...points.slice(0, small ? 4 : 8), ...priciest])].map(point => ({ x: point.x, y: point.y, text: point.key.title, level: [-10, 20, -24] }));
    const image = svg('svg', { height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': 'Custo do Awakening e tempo com ataque extra. Os valores estão na tabela abaixo.' },
      ticks(0, maxY, 4).flatMap(value => [svg('line', { x1: left, x2: width, y1: y(value), y2: y(value) }), word(number(value, 0), { x: left - 8, y: y(value) + 4, 'text-anchor': 'end' })]),
      ticks(minX, maxX, small ? 4 : 7).map(value => word(number(value, 0), { x: x(value), y: bottom + 18, 'text-anchor': 'middle' })),
      word('Tempo com ataque extra (s)', { x: 0, y: 12 }), word('Pontos para ligar', { x: width, y: height - 2, 'text-anchor': 'end' }), points.map(point => point.node), labels(tags, width));
    host.replaceChildren(image);
    hover(host, image, points);
  }
  const none = awake.filter(person => person.awakening.push <= 0), free = base.filter(person => person.aura?.free);
  $('rl-cost-note').textContent = `O tempo é ajustado pela força do bônus: 20 significa 20 segundos com +100% de ataque, ou 40 com +50%. Metade do elenco fica abaixo de ${number(pushLimit.median, 0)}. Sem ataque extra no Awakening: ${names(none)}.` + (free.length ? ` ${names(free)} liga quando quiser e fica fora do gráfico.` : '');
  table($('rl-cost-table'), ['Personagem', 'Pontos', 'Duração', 'Vezes por luta', 'Ataque', 'Retorno'], [...awake].sort((a, b) => b.awakening.push - a.awakening.push).map(person => { const item = person.awakening; return [person.title, String(item.cost), item.duration + ' s', person.aura.perFight, item.attack ? '+' + number(item.attack * 100, 0) + '%' : 'normal', seconds(person)]; }));

  /* R1 */
  const hits = withR1.filter(person => person.r1.ceiling).sort((a, b) => b.r1.ceiling - a.r1.ceiling), most = hits[0]?.r1.ceiling;
  const span = ({ min, max }) => min === max ? number(max) + '%' : number(min) + ' a ' + number(max) + '%';
  $('rl-r1').append(...hits.map(person => el('div', { class: 'rl-r1' }, el('a', { href: 'r1.html?personagem=' + person.code, text: person.title }), el('div', {}, el('i', { style: `width:${person.r1.ceiling / most * 45}%` }), el('strong', { text: number(person.r1.ceiling, 0) + '%' }), el('small', { text: `${plural(person.r1.uses, 'uso', 'usos')} de ${span(person.r1.hit)}` })))));
  const harmless = withR1.filter(person => person.r1.damage?.none), unmeasured = withR1.filter(person => !person.r1.damage);
  $('rl-r1-note').textContent = `Não tiram vida: ${names(harmless)}.`;

  /* O que falta */
  const missing = people.filter(person => person.missing), total = missing.reduce((sum, person) => sum + person.missing, 0), equal = people.filter(person => person.equalCombos), rest = people.filter(person => !person.regra.count);
  const gap = (title, text) => el('div', { class: 'rl-gap' }, el('h3', { text: title }), el('p', { text }));
  $('rl-missing').append(
    gap(`${equal.length} personagens com todos os combos de mesmo dano`, `Conferido no jogo original: o dano do golpe é igual mesmo. A diferença entre os combos está na colisão e no extra-hit, que aparecem no Moveset. São eles: ${names(equal)}.`),
    gap(`${plural(total, 'sequência de ○', 'sequências de ○')} sem dano medido`, missing.sort((a, b) => b.missing - a.missing).map(person => `${person.title} (${person.missing})`).join(', ') + '. Ficam fora das contas de dano.'),
    gap(`${unmeasured.length} ações de R1 sem dano medido`, names(unmeasured) + '.'),
    gap(`${rest.length} personagens sem mudança nos golpes`, names(rest) + '. Awakening, atributos e Kawarimi podem ter mudado.'));

  $('rl-state').hidden = true; $('rl-reports').hidden = false;
  const draw = () => { swarm(); cost(); };
  draw();
  let wide = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; draw(); } });
  // O conteúdo entrou depois do carregamento: repete o salto para a âncora.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})().catch(error => { console.error(error); const state = document.getElementById('rl-state'); state.hidden = false; state.textContent = 'Não foi possível carregar os relatórios. Recarregue a página.'; });
