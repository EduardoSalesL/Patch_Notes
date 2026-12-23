(() => {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cmd = v => esc(v).replace(/○/g, '<span class="kw-o">○</span>').replace(/[←↑→↓]/g, '<span class="kw-a">$&</span>');
  const pct = (v, d = 1) => v.toLocaleString('pt-BR', {minimumFractionDigits: d, maximumFractionDigits: d}) + '%';

  /* Simulador: 1 − (1 − chance por contato)^contatos, como no estudo da janela. */
  const RULES = {
    n: {name: 'Normal', window: 1, luck: 1, text: 'Só vale o botão apertado na leitura do contato, que dura 33 ms. No tempo certo, o Kawarimi sai.'},
    j2: {name: 'Janela 2x', window: 2, luck: 1, text: 'Vale na leitura do contato e na anterior, 67 ms ao todo. É mais fácil de escapar.'},
    j3: {name: 'Janela 3x', window: 3, luck: 1, text: 'Vale na leitura do contato e nas duas anteriores, 100 ms ao todo. É a mais fácil.'},
    s3: {name: '1 em 3', window: 1, luck: 1 / 3, text: 'Só vale na leitura do contato. Mesmo no tempo certo, 1 em cada 3 tentativas passa no sorteio.'},
    s5: {name: '1 em 5', window: 1, luck: 1 / 5, text: 'Só vale na leitura do contato. Mesmo no tempo certo, 1 em cada 5 tentativas passa no sorteio.'},
    s7: {name: '1 em 7', window: 1, luck: 1 / 7, text: 'Só vale na leitura do contato, e 1 em cada 7 tentativas passa no sorteio. Este tipo foi lido no código, sem teste.'}
  };
  const PRESETS = [['PTS Naruto ○', 'n', 1], ['Haku ○', 's3', 1], ['TS Temari →+○', 's5', 5], ['Kisame →+○', 's3', 12]];
  const MOMENTS = ['2 antes', '1 antes', 'contato', '1 depois', '2 depois'];
  let rule = 'n';
  $('types').innerHTML = Object.entries(RULES).map(([k, r]) => `<label><input type="radio" name="rule" value="${k}"${k === rule ? ' checked' : ''}><span>${r.name}</span></label>`).join('');
  $('presets').innerHTML = PRESETS.map(([name], i) => `<button type="button" data-i="${i}">${cmd(name)}</button>`).join('');
  function simulate() {
    const r = RULES[rule], hits = Number($('hits').value);
    $('hits-out').textContent = hits;
    $('strip').innerHTML = MOMENTS.map((m, i) => {
      const inside = i <= 2 && 2 - i < r.window;
      const [cls, label] = inside ? (r.luck < 1 ? ['luck', 'Sorteio'] : ['ok', 'Escapa']) : i === 1 ? ['guard', 'Defende'] : ['', 'Leva'];
      return `<li class="${cls}${i === 2 ? ' hit' : ''}"><b>${label}</b>${m}</li>`;
    }).join('');
    $('explain').textContent = r.text;
    const chance = p => { const v = 100 * (1 - (1 - p) ** hits); return v > 99.5 && v < 100 ? '> 99%' : pct(v, 0); };
    $('odd-perfect').textContent = chance(r.luck);
    $('odd-mash').textContent = chance(r.luck * Math.min(1, r.window / 3));
  }
  $('types').onchange = e => { rule = e.target.value; simulate(); };
  $('hits').oninput = simulate;
  $('presets').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const [, k, hits] = PRESETS[b.dataset.i];
    rule = k; $('hits').value = hits;
    document.querySelector(`input[name=rule][value=${k}]`).checked = true;
    simulate();
  };
  simulate();

  const same = r => r.b.join() === r.n.join();
  const delta = r => r.s0 != null && r.s1 != null ? r.s1 - r.s0 : null;
  const move = r => r.g || 'Sequência sem comando no menu';
  const kind = k => k[0] === 's' ? 's' : k[0] === 'j' ? 'j' : k;

  fetch('data/kawarimi-estudo.json').then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).then(({regras, golpes}) => {
    const tag = k => `<span class="kw-tag ${kind(k)}">${esc(regras[k])}</span>`;

    const krw = golpes.filter(r => r.c === 'KRW' && /^○○○ [←↑→↓]/.test(r.g || ''));
    const max = Math.max(...krw.map(r => r.s1));
    $('krw').innerHTML = krw.map(r => `<div class="kw-bar"><span>${cmd(r.g)}</span><div>${[['was', r.s0], ['now', r.s1]].map(([c, v]) => `<div class="${c}"><i style="width:${(82 * v / max).toFixed(1)}%"></i>${pct(v)}</div>`).join('')}</div></div>`).join('');

    const both = golpes.filter(r => !same(r) && delta(r) != null);
    const up = both.filter(r => delta(r) > 0).length, down = both.filter(r => delta(r) < 0).length;
    $('balance').textContent = `Entre os ${both.length} golpes alterados que têm conta antes e depois, passa mais dano em ${up} e menos em ${down}. A queda aparece onde um sorteio virou normal, como em golpes de Deidara e dos dois Kankurou.`;

    const names = [...new Map(golpes.map(r => [r.c, r.p]))].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
    $('f-char').insertAdjacentHTML('beforeend', names.map(([c, p]) => `<option value="${c}">${esc(p)}</option>`).join(''));
    const asked = new URLSearchParams(location.search).get('personagem');
    if (asked && names.some(([c]) => c === asked)) $('f-char').value = asked;

    const tests = {
      changed: r => !same(r), up: r => delta(r) > 0, down: r => delta(r) < 0,
      lottery: r => r.n.some(k => k[0] === 's'), blocked: r => r.n.includes('x')
    };
    const byName = (a, b) => a.p.localeCompare(b.p, 'pt-BR');
    const sorts = {
      gain: (a, b) => (delta(b) ?? -99) - (delta(a) ?? -99), loss: (a, b) => (delta(a) ?? 99) - (delta(b) ?? 99),
      now: (a, b) => (b.s1 ?? -1) - (a.s1 ?? -1)
    };
    const damage = r => {
      if (r.s1 == null && r.s0 == null) return '<small>sem conta</small>';
      if (r.s1 == null) return `<small>original ${pct(r.s0)}</small><small>atual sem conta</small>`;
      return `<b>${pct(r.s1)}</b><small>${r.s0 == null ? 'original sem conta' : same(r) ? 'sem mudança' : 'antes ' + pct(r.s0)}</small>`;
    };
    const row = r => `<details class="kw-move"><summary><img class="avatar" src="assets/portraits/${esc(r.c)}.png" alt="" width="46" height="46" loading="lazy"><span class="kw-name"><strong>${esc(r.p)}</strong><small>${cmd(move(r))}</small></span><span class="kw-rules">${r.n.map(tag).join('')}</span><span class="kw-dmg">${damage(r)}</span></summary><div class="kw-body"><table class="kw-table"><thead><tr><th>Parte</th><th>Ação</th><th>Original</th><th>Regra atual</th></tr></thead><tbody>${r.a.map((a, i) => `<tr><td>${i + 1}ª</td><td>ACT ${a}</td><td>${esc(regras[r.b[i]])}</td><td${r.b[i] !== r.n[i] ? ' class="changed"' : ''}>${esc(regras[r.n[i]])}</td></tr>`).join('')}</tbody></table>${r.d != null ? `<p>Dano no papel: ${pct(r.d)} da vida</p>` : ''}${r.k != null ? `<p>Contatos medidos no jogo original: ${r.k}</p>` : ''}</div></details>`;

    let list = [], shown = 0;
    function next() {
      const part = list.slice(shown, shown + 20);
      $('moves').insertAdjacentHTML('beforeend', part.map(row).join(''));
      shown += part.length;
      $('more').hidden = shown >= list.length;
      $('more').textContent = `Ver mais (${list.length - shown} restantes)`;
    }
    function render() {
      const c = $('f-char').value, k = $('f-kind').value;
      list = golpes.filter(r => (!c || r.c === c) && (!k || tests[k](r))).sort(sorts[$('f-sort').value] || byName);
      $('moves').replaceChildren(); shown = 0;
      $('count').textContent = list.length ? `${list.length.toLocaleString('pt-BR')} de ${golpes.length.toLocaleString('pt-BR')} golpes` : 'Nenhum golpe com esses filtros.';
      next();
    }
    ['f-char', 'f-kind', 'f-sort'].forEach(id => { $(id).onchange = render; });
    $('more').onclick = next;
    render();
  }).catch(error => { console.error(error); $('count').textContent = 'Erro ao abrir os golpes. Recarregue a página.'; });
})();
