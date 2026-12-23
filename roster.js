/* Seleção de personagens por retrato, igual à do Moveset. Usa os estilos .mv-roster de moveset.css. */
window.LabRoster = (() => {
  // Mesma ordem dos retratos em data/golpes.json.
  const ORDER = 'ANK ASW CYB DDR GUW HAK SCH ITW JRW JRB JRV KBW KKW KDM KDV KMM KMV KSW KHM KRW SEC ORW TYO TOV GAR GAV HNB HNT INO KNK KIB NRT NRV NEJ ROC ROV SKR SSK SSV SIK SIN TMR TEN CHY SAI SKN SKV HKG SCO SCV SZW FIR TYY TYV TYW GAW HNW INW KNW KIW NRW NWV NEW ROW SKW SSW SIW SNW TMW TEW TNW YMT FOU ZBZ'.split(' ');
  const plain = text => String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const byOrder = (a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code);
  function mark(host, code) {
    for (const button of host.querySelectorAll('.mv-portrait')) button.setAttribute('aria-pressed', String(button.dataset.code === code));
  }
  function render(host, characters, selected, onPick) {
    host.replaceChildren(...[...characters].sort(byOrder).map(character => {
      const base = character.form === 'Base';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mv-portrait';
      button.dataset.code = character.code;
      button.title = character.name + (base || character.name.includes('(') ? '' : ' (LVL 2)');
      button.setAttribute('aria-label', button.title);
      const image = new Image(52, 52);
      image.src = 'assets/portraits/' + character.code + '.png';
      image.alt = '';
      button.append(image);
      if (!base) button.append(Object.assign(document.createElement('i'), { textContent: '2' }));
      button.addEventListener('click', () => onPick(character.code));
      return button;
    }));
    if (!characters.length) host.append(Object.assign(document.createElement('p'), { className: 'roster-empty', textContent: 'Nenhum personagem encontrado.' }));
    mark(host, selected);
    // No celular os retratos rolam para o lado: mostra o escolhido.
    const chosen = host.querySelector('[aria-pressed=true]');
    if (chosen) host.scrollLeft = chosen.offsetLeft - host.offsetLeft - host.clientWidth / 2;
  }
  return { render, mark, plain, byOrder };
})();
