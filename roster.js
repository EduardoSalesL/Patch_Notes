/* Seleção de personagens por retrato, igual à do Moveset. Usa os estilos .mv-roster de moveset.css. */
window.LabRoster = (() => {
  // Mesma ordem dos retratos em data/golpes.json.
  const ORDER = 'ANK ASW CYB DDR GUW HAK SCH ITW JRW JRB JRV KBW KKW KDM KDV KMM KMV KSW KHM KRW SEC ORW TYO TOV GAR GAV HNB HNT INO KNK KIB NRT NRV NEJ ROC ROV SKR SSK SSV SIK SIN TMR TEN CHY SAI SKN SKV HKG SCO SCV SZW FIR TYY TYV TYW GAW HNW INW KNW KIW NRW NWV NEW ROW SKW SSW SIW SNW TMW TEW TNW YMT FOU ZBZ'.split(' ');
  const plain = text => String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const byOrder = (a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code);
  function mark(host, code) {
    for (const button of host.querySelectorAll('.mv-portrait')) button.setAttribute('aria-pressed', String(button.dataset.code === code));
  }
  // Botão "?": escolhe ao acaso entre os personagens mostrados, sem repetir o atual.
  function randomButton(host, codes, onPick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mv-random';
    button.title = 'Escolher ao acaso';
    button.setAttribute('aria-label', button.title);
    const image = new Image(160, 160);
    image.src = 'assets/grade/aleatorio.png';
    image.alt = '';
    button.append(image);
    button.addEventListener('click', () => {
      const current = host.querySelector('[aria-pressed=true]')?.dataset.code;
      const others = codes.filter(code => code !== current);
      onPick(others[Math.floor(Math.random() * others.length)]);
      reveal(host);
    });
    return button;
  }
  // No celular os retratos rolam para o lado: mostra o escolhido.
  function reveal(host) {
    const chosen = host.querySelector('[aria-pressed=true]');
    if (chosen) host.scrollLeft = chosen.offsetLeft - host.offsetLeft - host.clientWidth / 2;
  }
  function render(host, characters, selected, onPick) {
    const sorted = [...characters].sort(byOrder);
    const buttons = sorted.map(character => {
      const base = character.form === 'Base';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mv-portrait';
      button.dataset.code = character.code;
      button.title = character.name + (base || character.name.includes('(') ? '' : ' (LVL 2)');
      button.setAttribute('aria-label', button.title);
      const image = new Image(160, 160);
      image.src = 'assets/grade/' + character.code + '.png';
      image.alt = '';
      button.append(image);
      if (!base) button.append(Object.assign(document.createElement('i'), { textContent: '2' }));
      button.addEventListener('click', () => onPick(character.code));
      return button;
    });
    // O "?" entra no meio quando completa a grade sem sobrar lugar: 74 + 1 = 5 x 15 e 35 + 1 = 3 x 12.
    const total = buttons.length + 1;
    const columns = total % 15 && total % 12 === 0 ? 12 : 15;
    host.classList.toggle('is-narrow', columns === 12);
    if (total > columns && total % columns === 0) buttons.splice(Math.floor(buttons.length / 2), 0, randomButton(host, sorted.map(character => character.code), onPick));
    host.replaceChildren(...buttons);
    if (!characters.length) host.append(Object.assign(document.createElement('p'), { className: 'roster-empty', textContent: 'Nenhum personagem encontrado.' }));
    mark(host, selected);
    reveal(host);
  }
  return { render, mark, plain, byOrder };
})();
