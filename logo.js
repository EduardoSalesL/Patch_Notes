// Logo animado da página inicial: toca sozinho, para quando sai da tela e respeita quem pediu menos movimento.
(() => {
  const video = document.querySelector('.logo video'), button = document.querySelector('.logo button');
  const icon = path => '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="' + path + '"/></svg>';
  let wanted = !matchMedia('(prefers-reduced-motion: reduce)').matches, visible = false;
  function update() {
    if (wanted && visible) video.play().catch(() => { wanted = false; update(); }); else video.pause();
    button.innerHTML = icon(wanted ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z');
    button.setAttribute('aria-label', (wanted ? 'Pausar' : 'Tocar') + ' a animação do logo');
  }
  button.addEventListener('click', () => { wanted = !wanted; update(); });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(video);
})();
