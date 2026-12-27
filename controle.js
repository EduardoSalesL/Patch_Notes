'use strict';
// Troca os comandos escritos (○○ ↑+○, L2...) pelos botões do controle, em todas as páginas.
// Os ícones de assets/controle/ são recortados por tools/recortar_controle.py.
const LabPad = (() => {
  const KEYS = {
    '○': ['circulo', 'círculo'], '□': ['quadrado', 'quadrado'], '△': ['triangulo', 'triângulo'], '×': ['xis', 'xis'],
    '↑': ['cima', 'cima'], '→': ['frente', 'frente'], '↓': ['baixo', 'baixo'], '←': ['tras', 'trás'],
    L1: ['l1', 'L1'], L2: ['l2', 'L2'], R1: ['r1', 'R1'], R2: ['r2', 'R2'],
  };
  const TOKEN = /[LR][12]|./gu;
  /** Um comando só. Cada direção fica junto do botão apertado com ela. */
  function view(command, className = '') {
    const tokens = (command.match(TOKEN) ?? []).filter(token => KEYS[token] || token === '+');
    const root = document.createElement('span');
    root.className = ('pad ' + className).trim();
    root.setAttribute('role', 'img');
    root.setAttribute('aria-label', tokens.map(token => KEYS[token]?.[1] ?? 'mais').join(' '));
    let step = null;
    for (const token of tokens) {
      if (!step) root.append(step = document.createElement('span'));
      if (token === '+') { step.append(Object.assign(document.createElement('b'), { textContent: '+' })); continue; }
      const image = document.createElement('img');
      image.src = 'assets/controle/' + KEYS[token][0] + '.png';
      image.alt = ''; image.width = image.height = 26;
      step.append(image);
      if (!'←↑→↓'.includes(token) && !/[LR]/.test(token)) step = null;
    }
    return root;
  }

  // ---------- comandos no meio dos textos
  const RUN = /[←↑→↓○□△](?:[ +]?[←↑→↓○□△])*/g;
  const RUN_KEYS = new RegExp('(?:[LR][12]\\+)?' + RUN.source + '|[LR][12]', 'g'); // com L e R, onde o HTML pede data-pad
  const SKIP = 'script, style, noscript, option, textarea, title, svg, code, .pad, .arrow, [aria-hidden=true]';
  // Setas também aparecem em links (Ver mais →), na ordem das tabelas e em "antes → depois". Essas continuam texto.
  function isCommand(run, before, after, node) {
    if (/[○□△]/.test(run)) return true;
    if (!after.trim() && node.parentElement.closest('a, button, th')) return false;
    return run !== '→' || /(?:^|\s)(?:terrestre|com|e|ou) $/.test(before);
  }
  function decorateText(node) {
    const parent = node.parentElement, text = node.data;
    if (!parent || parent.closest(SKIP)) return;
    const found = [...text.matchAll(parent.closest('[data-pad]') ? RUN_KEYS : RUN)]
      .filter(match => /[LR]/.test(match[0]) || isCommand(match[0], text.slice(0, match.index), text.slice(match.index + match[0].length), node));
    if (!found.length) return;
    const parts = [];
    let end = 0;
    for (const match of found) {
      parts.push(text.slice(end, match.index), view(match[0], 'pad-text'));
      end = match.index + match[0].length;
    }
    node.replaceWith(...parts, text.slice(end));
  }
  function decorate(root) {
    if (root.nodeType === Node.TEXT_NODE) return decorateText(root);
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(decorateText);
  }
  decorate(document.body);
  new MutationObserver(records => { for (const record of records) for (const node of record.addedNodes) if (node.isConnected) decorate(node); })
    .observe(document.body, { childList: true, subtree: true });
  return { view };
})();
