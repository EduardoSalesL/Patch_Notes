'use strict';
// Telas de mod.html. Cada endereço (?ver=) mostra um assunto e carrega só os scripts dele.
const LabMudou = (() => {
  const VIEWS = {
    resumo: { title: 'O que mudou no mod', scripts: [] },
    awakening: { title: 'Awakening', scripts: ['roster.js', 'mudancas.js', 'awakening.js', 'awakening-current.js'] },
    r1: { title: 'R1', scripts: ['mudancas.js', 'r1.js'] },
    ougi: { title: 'Ougi', scripts: ['catalog-renderer.js'] },
    kawarimi: { title: 'Kawarimi', scripts: ['kawarimi.js'] },
  };
  const query = new URLSearchParams(location.search);
  const asked = query.get('ver'), view = Object.hasOwn(VIEWS, asked) ? asked : 'resumo';
  const tabs = [...document.querySelectorAll('.om-tabs a')];

  /** Leva o personagem escolhido para as outras telas. */
  function carry(code) {
    for (const tab of tabs) {
      if (tab.dataset.ver === 'resumo') continue;
      tab.href = 'mod.html?ver=' + tab.dataset.ver + (code ? '&personagem=' + encodeURIComponent(code) : '');
    }
  }
  for (const section of document.querySelectorAll('.om-view')) section.hidden = section.dataset.view !== view;
  for (const tab of tabs) if (tab.dataset.ver === view) { tab.setAttribute('aria-current', 'page'); tab.parentElement.scrollLeft = tab.offsetLeft - 60; }
  if (view !== 'resumo') document.title = VIEWS[view].title + ' · Naruto Lab';
  carry(query.get('personagem'));

  // Um endereço com #barra ou #original abre a parte certa, mesmo com a página ainda crescendo.
  function open() {
    let target = null;
    try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { /* endereço malformado */ }
    if (!target || location.hash === '#top') return null;
    const box = target.closest('.r1-section')?.querySelector('details.om-original');
    if (box) box.open = true;
    return target;
  }
  function follow() {
    const target = open();
    if (!target) return;
    target.scrollIntoView();
    const observer = new ResizeObserver(() => target.scrollIntoView()), stop = () => observer.disconnect();
    observer.observe(document.querySelector('main'));
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(type, stop, { once: true, passive: true });
    setTimeout(stop, 4000);
  }
  addEventListener('hashchange', open);

  /** Regras gerais, por assunto. */
  async function rules() {
    const response = await fetch('data/patch-notes-01.json');
    if (!response.ok) throw Error('HTTP ' + response.status);
    const { general } = await response.json();
    const el = (tag, text, className) => { const node = document.createElement(tag); if (text) node.textContent = text; if (className) node.className = className; return node; };
    const part = (label, text) => { const row = document.createDocumentFragment(); row.append(el('dt', label), el('dd', text)); return row; };
    const groups = [...new Set(general.map(rule => rule.group))].map(name => {
      const box = el('section', '', 'om-group');
      box.append(el('h3', name), ...general.filter(rule => rule.group === name).map(rule => {
        const entry = el('details', '', 'entry'), summary = el('summary'), head = el('span'), body = el('div', '', 'extended'), compare = el('dl', '', 'om-compare');
        head.append(el('strong', rule.title), el('span', rule.brief, 'brief'));
        summary.append(head);
        compare.append(part('Original', rule.before), part('Mod', rule.after));
        body.append(compare, el('small', rule.status));
        entry.append(summary, body);
        return entry;
      }));
      return box;
    });
    document.getElementById('om-rules').replaceChildren(...groups);
  }
  if (view === 'resumo') rules().catch(error => { console.error(error); document.getElementById('om-rules').textContent = 'Não foi possível carregar as regras. Recarregue a página.'; });
  for (const src of VIEWS[view].scripts) {
    const script = document.createElement('script');
    script.src = src; script.async = false;
    document.body.append(script);
  }
  follow();
  return { carry };
})();
