const SEEN = 'hex-entry-seen-v1';
const dialog = document.getElementById('hex-entry');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let entering = false, timer;
function hasEntered() {
  try { if (localStorage.getItem(SEEN) === '1') return true; } catch {}
  try { if (sessionStorage.getItem(SEEN) === '1') return true; } catch {}
  return false;
}
function remember() {
  try { localStorage.setItem(SEEN, '1'); } catch {}
  try { sessionStorage.setItem(SEEN, '1'); } catch {}
}
function finish({focus = true} = {}) {
  clearTimeout(timer); entering = false; remember();
  if (dialog.open) dialog.close();
  dialog.classList.remove('entering');
  if (focus) {
    document.body.classList.add('entry-revealed');
    if (matchMedia('(pointer: fine)').matches) document.getElementById('home-search').focus({preventScroll:true});
    else document.getElementById('replay-entry').focus({preventScroll:true});
  }
}
function openEntry() {
  if (!dialog || typeof dialog.showModal !== 'function') return;
  clearTimeout(timer); entering = false;
  document.body.classList.remove('entry-revealed');
  dialog.classList.remove('entering');
  const image = document.getElementById('entry-altar-image');
  if (!image.getAttribute('src')) image.src = '/assets/hex-altar.png';
  dialog.showModal();
  document.getElementById('enter-hex').focus({preventScroll:true});
}
function enter() {
  if (entering) return;
  if (reduced.matches) { finish(); return; }
  entering = true; remember();
  dialog.classList.add('entering');
  timer = setTimeout(finish, 1950);
}
if (dialog) {
  document.getElementById('enter-hex').addEventListener('click', enter);
  document.getElementById('skip-entry').addEventListener('click', () => finish());
  document.getElementById('replay-entry').addEventListener('click', openEntry);
  dialog.addEventListener('cancel', event => { event.preventDefault(); finish(); });
  reduced.addEventListener('change', () => { if (reduced.matches && dialog.open) finish(); });
  window.addEventListener('pagehide', () => { clearTimeout(timer); if (dialog.open) finish({focus:false}); });
  // Shared builds and returning visits go straight to the useful part.
  if (!hasEntered() && !location.hash.startsWith('#b=') && !reduced.matches) openEntry();
}
