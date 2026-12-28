'use strict';
(async () => {
  const response = await fetch('data/sugestoes/personagens.json');
  if (!response.ok) throw Error('HTTP ' + response.status);
  const { personagens } = await response.json(), { el } = LabSugestoes;
  const STATES = [['pronto', 'Pronto'], ['andamento', 'Em aberto'], ['falta', 'Falta fazer']];
  document.getElementById('rm-body').replaceChildren(...personagens.filter(person => person.roadmap?.length).map(person =>
    el('section', { class: 'rm-person', id: person.codigo },
      el('header', {}, el('img', { src: 'assets/portraits/' + person.codigo + '.png', alt: '', width: 64, height: 64 }),
        el('h2', { text: person.nome }), el('a', { href: 'sugestao.html?personagem=' + person.codigo, text: 'Ver a sugestão →' })),
      el('div', { class: 'rm-columns' }, ...STATES.map(([state, title]) => {
        const steps = person.roadmap.filter(step => step.estado === state);
        return el('div', { class: 'rm-column is-' + state }, el('h3', { text: `${title} (${steps.length})` }),
          el('ul', {}, ...steps.map(step => el('li', {}, el('strong', { text: step.etapa }), el('p', { text: step.texto })))));
      })))));
})().catch(error => { console.error(error); document.getElementById('rm-body').textContent = 'Não foi possível carregar o roadmap. Recarregue a página.'; });
