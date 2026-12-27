const bottone = document.querySelector('.menu-btn');
const menu = document.getElementById('menu');

function imposta(aperto) {
  menu.hidden = !aperto;
  bottone.setAttribute('aria-expanded', String(aperto));
  bottone.setAttribute('aria-label', aperto ? 'Chiudi il menu' : 'Apri il menu');
}

bottone.addEventListener('click', () => imposta(menu.hidden));
menu.addEventListener('click', (e) => { if (e.target.closest('a')) imposta(false); });
document.addEventListener('click', (e) => { if (!e.target.closest('.menu, .menu-btn')) imposta(false); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !menu.hidden) { imposta(false); bottone.focus(); }
});
