// Mobile menu: open and close, close on Escape and after choosing a section.
const button = document.querySelector('.menu-btn');
const list = document.getElementById('nav-links');

function setOpen(open) {
  list.classList.toggle('open', open);
  button.setAttribute('aria-expanded', String(open));
}

button.addEventListener('click', () => setOpen(!list.classList.contains('open')));
list.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && list.classList.contains('open')) {
    setOpen(false);
    button.focus();
  }
});
