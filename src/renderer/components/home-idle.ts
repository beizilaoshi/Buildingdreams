import moon from 'lucide-static/icons/moon-star.svg?raw';
import './home-idle.css';

const two = (n: number) => String(n).padStart(2, '0');

export function installHomeIdle(minutes: () => number) {
  const root = document.documentElement;
  const clock = document.createElement('div');
  clock.className = 'home-idle-clock';
  clock.innerHTML = '<time></time><div>' + moon + '挂机 <span></span></div>';
  const local = clock.querySelector('time')!;
  const elapsed = clock.querySelector('span')!;
  document.body.append(clock);
  let last = Date.now();
  let timer = 0;
  let idle = false;

  function blocked() {
    return document.hidden || root.matches('.game-running,.opening-active') ||
      !!document.querySelector('dialog[open],.feedback-panel:not([hidden]),.global-pack-drop-overlay.is-visible');
  }
  function tick() {
    const now = Date.now();
    const delay = minutes() * 60000;
    if (!delay || blocked()) { reset(); return; }
    const remaining = last + delay - now;
    if (remaining > 0) { timer = window.setTimeout(tick, remaining); return; }
    const date = new Date(now);
    const secs = Math.floor((now-last)/1000);
    local.textContent = [date.getHours(),date.getMinutes(),date.getSeconds()].map(two).join(':');
    elapsed.textContent = [Math.floor(secs/3600),Math.floor(secs/60)%60,secs%60].map(two).join(':');
    if (!idle) { idle = true; root.classList.add('home-idle'); }
    // Align with both the wall clock and the actual last input, even after throttling.
    timer = window.setTimeout(tick, 1000 - Math.max(now%1000,(now-last)%1000));
  }
  function reset() {
    last = Date.now();
    if (idle) { idle = false; root.classList.remove('home-idle'); }
    clearTimeout(timer);
    const delay = minutes()*60000;
    timer = delay && !document.hidden ? window.setTimeout(tick,delay) : 0;
  }
  function input(event: Event) {
    if (!idle) { last = Date.now(); return; }
    if (event.type === 'keydown' || event.type === 'pointerdown' || event.type === 'wheel') {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    reset();
  }
  for (const name of ['pointermove','pointerdown','pointerup','keydown','wheel','dragenter']) {
    window.addEventListener(name,input,{capture:true,passive:false});
  }
  window.addEventListener('navigate',reset);
  document.addEventListener('visibilitychange',reset);
  const guard = new MutationObserver(() => {
    if (idle && (blocked() || !minutes())) reset();
  });
  guard.observe(document.body,{childList:true});
  guard.observe(root,{attributes:true,attributeFilter:['class']});
  reset();
}
