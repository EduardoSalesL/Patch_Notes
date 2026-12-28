'use strict';
(async () => {
  const response = await fetch('data/sugestoes/personagens.json');
  if (!response.ok) throw Error('HTTP ' + response.status);
  const { personagens } = await response.json(), { el } = LabSugestoes;
  document.getElementById('sg-people').replaceChildren(...personagens.map(person =>
    el('a', { class: 'sg-person', href: 'sugestao.html?personagem=' + person.codigo },
      el('img', { src: 'assets/portraits/' + person.codigo + '.png', alt: '', width: 96, height: 96 }),
      el('span', {}, el('strong', { text: person.nome }), el('span', { class: 'chip', text: person.situacao }), el('small', { text: person.resumo })))));
})().catch(error => { console.error(error); document.getElementById('sg-people').textContent = 'Não foi possível carregar as sugestões. Recarregue a página.'; });
