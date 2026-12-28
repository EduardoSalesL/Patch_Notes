'use strict';
// Contas da página Relatórios: compara o jogo original com a regra geral em cada personagem.
// Não guarda nenhum número: tudo sai de data/*.json na hora, então os relatórios acompanham os dados.
const LabImpacto = (() => {
  const FPS = 30;
  // Para quem usa o golpe: ganho, perda ou só diferente (o que não está nas listas).
  const GAIN = new Set(['Acerta caído', 'Agarra quem defende', 'Alcança mais longe', 'Armadura', 'Cancela com □', 'Carrega mais rápido', 'Combo sem folga', 'Counter mais rápido', 'Custo de Chakra', 'Dano na defesa', 'Deixa o rival lento', 'Derruba', 'Dá para cancelar', 'Envenena', 'Garras azuis', 'Invencível no começo', 'Kawarimi na aura', 'Kawarimi no sono', 'Kunai explosiva no fim', 'Leva até o rival', 'Mais projéteis', 'Quebra a defesa', 'R1 corta o golpe', 'Repele projéteis', 'Sai com back dash', 'Sai de dentro dos combos', 'Sai mais rápido', 'Sem Kawarimi', 'Solta tinta', 'Tinta mais forte', 'Vantagem na defesa']);
  const LOSS = new Set(['Aceita Kawarimi', 'Acerta menos vezes', 'Counter com dano', 'Demora mais a defender', 'Fora do mod', 'Não derruba mais', 'Não emenda nele mesmo', 'Não pega quem levanta', 'Pássaro mais fraco', 'Quebra só na aura', 'Sai mais devagar', 'Veneno mais curto']);
  // Atributos da aura em que o valor menor é melhor para quem usa.
  const LOWER = new Set(['Dano que leva']);
  const NEUTRAL = new Set(['Lançamento', 'Tamanho do corpo']);
  // Do Kawarimi mais fácil para o rival ao mais difícil.
  const KAWARIMI = ['janela 3x maior', 'janela 2x maior', 'normal', 'sorteio de 1 em 3', 'sorteio de 1 em 5', 'sorteio de 1 em 7', 'impossível'];

  const toNumber = text => { const found = String(text ?? '').match(/[+-]?\d+(?:\.\d{3})*(?:,\d+)?/); return found ? Number(found[0].replace(/\.(?=\d{3})/g, '').replace(',', '.')) : null; };
  const level = text => ['normal', 'nada', 'não'].includes(text) ? 0 : toNumber(text);
  const attribute = (aura, name) => aura?.attrs.find(row => row[0] === name);
  const middle = list => { const sorted = [...list].sort((a, b) => a - b), half = sorted.length / 2; return sorted.length % 2 ? sorted[half - .5] : (sorted[half - 1] + sorted[half]) / 2; };
  /** Limites de Tukey: fica fora do padrão quem passa de 1,5 vez a distância entre o 1º e o 3º quartil. */
  function fences(values) {
    const sorted = [...values].sort((a, b) => a - b), at = q => { const pos = (sorted.length - 1) * q, low = Math.floor(pos); return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (pos - low); };
    const q1 = at(.25), q3 = at(.75), reach = 1.5 * (q3 - q1);
    return { low: q1 - reach, high: q3 + reach, median: at(.5), q1, q3 };
  }
  const side = (value, limit) => value > limit.high + 1e-9 ? 1 : value < limit.low - 1e-9 ? -1 : 0;

  /** Segundos até o primeiro acerto, pelo texto da mudança. */
  function seconds(text) {
    const direct = text.match(/^Acerta em ([\d,]+) s/), frames = text.match(/^Acerta (\d+) quadros/);
    return direct ? toNumber(direct[1]) : frames ? Number(frames[1]) / 60 : null;
  }

  /** Os textos arredondam o tempo: 0,17 s são 5 quadros. Volta ao quadro exato quando é esse o caso. */
  const toFrame = value => value != null && Math.abs(Math.round(value * FPS) / FPS - value) < .006 ? Math.round(value * FPS) / FPS : value;

  function character(person, { golpes, mod, extra }) {
    const code = person.code, profile = mod.characters[code], more = extra[code] ?? {};
    const moves = [...profile.moves, ...(more.moves ?? [])], changes = moves.filter(mark => !mark.native);
    const field = name => golpes.move_fields.indexOf(name), action = name => golpes.action_fields.indexOf(name);
    const removed = new Set(changes.filter(mark => mark.removed).flatMap(mark => mark.acts));
    const rows = golpes.moves.filter(row => row[field('code')] === code).map(row => ({ group: row[field('group')], name: row[field('name_pt')] ?? row[field('name')], command: row[field('command')], acts: row[field('actions')], measured: row[field('measured')], test: row[field('test')] ?? {} }));

    // Dano: só sequências de ○ medidas no jogo original. Os jutsus ficam fora porque não usam o ataque do personagem.
    const aura = [...profile.auras].sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0))[0] ?? null, attack = attribute(aura, 'Ataque');
    const power = index => attack ? 1 + level(attack[index]) / 100 : 1;
    const strings = rows.filter(row => row.group !== 'jutsu' && row.measured), usable = strings.filter(row => !row.test.awakening);
    const total = (row, scaled) => row.measured.reduce((sum, [, damage], index) => sum + damage * (scaled ? profile.scale?.[row.acts[index]] ?? 1 : 1), 0);
    const fewer = row => changes.filter(mark => mark.label === 'Acerta menos vezes' && row.acts.some(id => mark.acts.includes(id))).reduce((ratio, mark) => { const pair = mark.after.match(/de ([\d,]+)% para ([\d,]+)%/); return pair ? ratio * toNumber(pair[2]) / toNumber(pair[1]) : ratio; }, 1);
    const best = (list, value) => list.reduce((top, row) => { const now = value(row); return !top || now > top.value ? { value: now, row } : top; }, null);
    const open = usable.filter(row => !row.acts.some(id => removed.has(id)));
    const damage = {
      before: best(usable, row => total(row, false)), after: best(open, row => total(row, true)),
      auraBefore: aura && aura.duration0 ? best(usable, row => total(row, false) * power(1)) : null, auraAfter: aura ? best(open, row => total(row, true) * power(2) * fewer(row)) : null,
    };
    const combos = strings.filter(row => row.group === 'combo').map(row => Math.round(total(row, false) * 100));
    const equalCombos = combos.length > 1 && new Set(combos).size === 1;

    // Velocidade do 1º ○: o quadro do acerto na tabela do jogo, mais o quadro em que o golpe começa.
    const opener = rows.find(row => row.group === 'combo')?.acts[0], first = golpes.actions[code][opener]?.[action('first_hit_frames')];
    const start = first == null ? null : { before: (first + 1) / FPS, after: (first + 1) / FPS };
    if (start) for (const mark of changes) if (mark.when === 'sempre' && mark.acts.includes(opener)) start.after = toFrame(seconds(mark.after)) ?? start.after;

    // Dano que leva: a conta do jogo é dano × (2 − defesa), vezes o que a aura muda.
    const base = [...profile.base, ...(more.base ?? [])], defense = base.find(row => row[0] === 'Defesa base'), taken = attribute(aura, 'Dano que leva');
    const guard = [2 - person.defense, 2 - (defense ? toNumber(defense[2]) / 1000 : person.defense)], armor = index => taken ? 1 + level(taken[index]) / 100 : 1;
    const hurt = { before: guard[0], after: guard[1], auraBefore: aura?.duration0 ? guard[0] * armor(1) : null, auraAfter: aura ? guard[1] * armor(2) : null };

    const refill = base.find(row => row[0] === 'Encher o Chakra todo'), charge = refill ? [toNumber(refill[1]), toNumber(refill[2])] : [10, 10];

    // Awakening: ativações por luta é a estimativa do Lab; o tempo com aura é a multiplicação pela duração.
    const range = aura?.perFight?.match(/[\d,]+/g)?.map(toNumber), perFight = range ? middle(range) : null;
    const awakening = aura && !aura.free ? { cost: aura.cost, duration: aura.duration, duration0: aura.duration0, perFight, uptime: perFight * aura.duration, attack: power(2) - 1, push: (power(2) - 1) * perFight * aura.duration } : null;
    const hit = profile.r1?.damage && !profile.r1.damage.none ? profile.r1.damage : null;
    const r1 = profile.r1 ? { ...profile.r1, hit, ceiling: hit && profile.r1.uses ? hit.max * profile.r1.uses : null, floor: hit && profile.r1.uses ? hit.min * profile.r1.uses : null } : null;

    // Kawarimi: quantas ações do ○ ficam em cada regra.
    const rule = Object.fromEntries(Object.entries(golpes.actions[code]).map(([id, row]) => [id, golpes.kawarimi[row[action('kawarimi')]]]));
    const used = new Set(rows.filter(row => row.group !== 'jutsu').flatMap(row => row.acts)), count = (list, name) => list.filter(text => text === name).length;
    const edited = mod.kawarimi[code] ?? {}, now = [...used].map(id => edited[id]?.[1] ?? rule[id]), old = [...used].map(id => edited[id]?.[0] ?? rule[id]);
    const kawarimi = { actions: Object.keys(edited).length, harder: 0, easier: 0, blockedBefore: count(old, 'impossível'), blockedAfter: count(now, 'impossível'), total: used.size };
    for (const [before, after] of Object.values(edited)) { const move = KAWARIMI.indexOf(after) - KAWARIMI.indexOf(before); if (move > 0) kawarimi.harder++; else if (move < 0) kawarimi.easier++; }

    // Balanço: conta os tipos de mudança (cada tipo uma vez), sem dar peso a eles.
    const ledger = { gain: [], loss: [], other: [] }, note = (kind, text) => { if (!ledger[kind].includes(text)) ledger[kind].push(text); };
    for (const mark of changes) {
      const sign = mark.label === 'Dano' ? Math.sign((toNumber(mark.after) ?? 0) - (toNumber(mark.before) ?? 0)) : mark.worse || LOSS.has(mark.label) ? -1 : GAIN.has(mark.label) ? 1 : 0;
      note(sign > 0 ? 'gain' : sign < 0 ? 'loss' : 'other', mark.label + (mark.label === 'Dano' ? sign > 0 ? ' maior' : ' menor' : '') + (mark.when === 'aura' ? ' (Awakening)' : ''));
    }
    for (const item of profile.auras) {
      if (!item.duration0) { note('gain', 'Awakening novo'); continue; }
      const was = item.duration0 === 'sem fim' ? Infinity : toNumber(item.duration0), is = item.free ? Infinity : item.duration;
      if (was !== is) note(is > was ? 'gain' : 'loss', 'Duração do Awakening');
      for (const [name, before, after] of item.attrs) {
        if (before === after) continue;
        const [a, b] = [level(before), level(after)];
        const sign = name === 'Chakra ao acabar' ? 1 : ['Chakra ao ligar', 'Chakra infinito', 'Escudo em volta do corpo', 'Veneno em cada golpe'].includes(name) ? -1 : a == null || b == null || NEUTRAL.has(name) ? 0 : Math.sign(b - a) * (LOWER.has(name) ? -1 : 1);
        note(sign > 0 ? 'gain' : sign < 0 ? 'loss' : 'other', name + ' no Awakening');
      }
    }
    if (profile.fee) note('loss', 'Debuff ou limite do Awakening');
    if (profile.r1) note('gain', 'R1 no Awakening');
    for (const [name] of base) {
      if (name === 'Encher o Chakra todo') note(charge[1] < charge[0] ? 'gain' : 'loss', 'Recarga de Chakra');
      else note(['Quantos Awakenings', 'Custo do Kawarimi', 'Defesa base', 'Efeito negativo de itens'].includes(name) ? 'loss' : 'gain', name);
    }
    return { code, title: person.name + (person.form === 'Base' || person.name.includes('(') ? '' : ' (LVL 2)'), base: person.form === 'Base', aura, damage, missing: rows.filter(row => row.group !== 'jutsu' && !row.measured).length, equalCombos, start, hurt, charge, awakening, r1, kawarimi, ledger };
  }
  const run = data => data.cast.records.map(person => character(person, data));
  return { run, fences, side };
})();
