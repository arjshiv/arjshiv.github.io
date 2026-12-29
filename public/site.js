const root = document.documentElement;
root.classList.add('enhanced');
const menu = document.querySelector('.menu');
const mobile = matchMedia('(max-width: 760px)');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const setMenu = open => {
  menu.setAttribute('aria-expanded', String(open));
  menu.textContent = open ? 'Close' : 'Menu';
};
const header = menu.closest('header');
const view = window.visualViewport;
function fitHeader() {
  // When zoomed the fixed layout viewport can extend past the visible screen.
  const width = Math.floor(view?.width ?? root.clientWidth);
  const compact = width <= 760;
  header.style.setProperty('--visible-width', width + 'px');
  header.style.setProperty('--visible-height', (view?.height ?? innerHeight) + 'px');
  header.style.setProperty('--pan', (view?.offsetLeft ?? 0) + 'px');
  if (menu.hidden === compact) {
    menu.hidden = !compact;
    header.classList.toggle('compact', compact);
    setMenu(false);
  }
}
fitHeader();
window.addEventListener('resize', fitHeader);
view?.addEventListener('resize', fitHeader);
view?.addEventListener('scroll', fitHeader);
document.addEventListener('click', event => setMenu(menu.contains(event.target) && menu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('keydown', event => {
  root.dataset.inputModality = 'keyboard';
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus();
  }
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('.site-nav')) setMenu(false);
});
document.addEventListener('pointerdown', () => root.dataset.inputModality = 'pointer');

if (document.querySelector('.hero')) journey();

function journey() {
  const chapters = [...document.querySelectorAll('.chapter')];
  const track = document.querySelector('.track');
  const marks = [...track.querySelectorAll('a')];
  const pin = document.querySelector('.pin');
  const ruler = document.querySelector('.ruler');
  const pause = document.querySelector('.motion');
  const time = document.querySelector('.local time');
  const portrait = document.querySelector('.portrait');
  const photo = portrait.querySelector('img');
  const today = new Date();
  const year = today.getFullYear();
  const dates = chapters.map(section => {
    const [y,m] = section.dataset.start.split('-').map(Number);
    return y + (m-1)/12;
  });
  dates.push(year + (today.getMonth()+1)/12);
  const startYear = Math.floor(dates[0]);
  const step = 48;
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
  });
  const tick = () => { time.textContent = clock.format(new Date()); };
  tick();
  setInterval(tick, 30000);

  // The ruler and year index share the chapters' boundaries.
  marks.forEach((a,i) => a.style.height = (dates[i+1] - dates[i]) * step + 'px');
  const calendar = document.querySelector('.calendar');
  const colors = ['--moss','--blue','--ice','--marker'].map(token => getComputedStyle(root).getPropertyValue(token));
  for (let y = startYear; y <= year; y++) {
    const label = document.createElement('small');
    label.textContent = y;
    label.style.top = Math.max(2,(y+.5-dates[0])*step-5) + 'px';
    track.append(label);

    // Link a transition year to the role held at the end of that year.
    const i = chapters.findIndex((section,k) => dates[k+1] >= Math.min(y+1,dates.at(-1)));
    const link = document.createElement('a');
    link.style.setProperty('--i', y - startYear);
    link.href = marks[i].hash;
    link.setAttribute('aria-label', y + ': ' + marks[i].textContent);
    const grid = document.createElement('canvas');
    grid.width = 60;
    grid.height = 180;
    const ink = grid.getContext('2d');
    for (let m=0; m<12; m++) {
      const month = y + m/12;
      if (month < dates[0] || month >= dates.at(-1)) continue;
      const role = chapters.findIndex((section,k) => month < dates[k+1]);
      ink.fillStyle = colors[role];
      ink.fillRect(m%2 * 30, Math.floor(m/2)*30, 27, 27);
    }
    link.append(grid, "'" + String(y).slice(-2));
    calendar.append(link);
  }
  calendar.parentElement.parentElement.hidden = false;

  let paused = false;
  try { paused = localStorage.getItem('pausePrint') === 'true'; } catch {}
  const still = () => paused || reduce.matches;
  let entering = false;
  const finishIntro = () => {
    entering = false;
    root.classList.remove('enter');
  };
  const portraits = [];
  const workshops = document.querySelector('.workshops');
  const years = document.querySelector('.years');
  let frame = 0;
  let last = -100;
  let pointer = null;
  let dirty = true;
  const requestFrame = () => {
    dirty = true;
    if (!frame) frame = requestAnimationFrame(render);
  };
  function syncMotion() {
    pause.hidden = reduce.matches;
    pause.toggleAttribute('data-paused', paused);
    pause.title = paused ? 'Play animation' : 'Pause animation';
    pause.setAttribute('aria-label', pause.title);
    root.classList.toggle('paused', still());
    if (still()) {
      finishIntro();
      if (frame) cancelAnimationFrame(frame);
      dirty = true;
      render(performance.now());
    } else requestFrame();
  }
  pause.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('pausePrint', String(paused)); } catch {}
    syncMotion();
  });
  reduce.addEventListener('change', syncMotion);
  syncMotion();

  if (!still() && !location.hash && !scrollY && !document.hidden &&
      performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') {
    // Start the actual navbar mark at the center. Its layout stays put throughout.
    const logo = document.querySelector('.wordmark b');
    const rect = logo.getBoundingClientRect();
    logo.style.setProperty('--dx', (root.clientWidth / 2 - rect.left - rect.width / 2) + 'px');
    logo.style.setProperty('--dy', (innerHeight * .43 - rect.top - rect.height / 2) + 'px');
    entering = true;
    root.classList.add('enter');
    for (const type of ['keydown', 'pointerdown', 'scroll', 'resize', 'pagehide']) {
      window.addEventListener(type, finishIntro, { once: true, passive: true });
    }
    setTimeout(finishIntro, 1100);
  }

  function position() {
    const mid = innerHeight / 2;
    const rects = chapters.map(section => section.getBoundingClientRect());
    const index = rects.findIndex(r => r.bottom > mid);
    const paperAt = y => rects.some((r,i) => r.top <= y && r.bottom > y && !(i%2)) ||
      workshops.getBoundingClientRect().top < y;
    document.body.classList.toggle('scrolled', scrollY > 8);
    document.body.classList.toggle('light', paperAt(45));
    ruler.classList.toggle('on-paper', paperAt(mid));
    if (years.getBoundingClientRect().top < innerHeight*.78) years.classList.add('revealed');
    const drift = still() || mobile.matches ? 0 : Math.min(scrollY,innerHeight)*.72;
    portrait.style.setProperty('--drift', drift + 'px');
    portrait.style.setProperty('--edge', drift + 'px');
    ruler.hidden = index < 0;
    if (index < 0) return;
    const r = rects[index];
    const part = Math.max(0, (mid - r.top) / r.height);
    const value = dates[index] + part * (dates[index+1] - dates[index]);
    track.style.transform = 'translateY(' + (dates[0]-value)*step + 'px)';
    pin.textContent = value >= year + today.getMonth()/12 ? 'Now' : Math.floor(value);
    marks.forEach((mark,i) => {
      if (i === index && r.top <= mid) mark.setAttribute('aria-current','location');
      else mark.removeAttribute('aria-current');
    });
  }

  // Sample the image once on a rotated screen. The dot area encodes brightness.
  function print(image, canvas, index) {
    const face = index < 0;
    const dark = face || index%2 === 1;
    const { width:w, height:h } = canvas;
    const sample = document.createElement('canvas');
    sample.width = w;
    sample.height = h;
    const ctx = sample.getContext('2d');
    if (face) {
      // Trace the original photograph in its 1400 x 788 coordinate system.
      ctx.translate(-362, -132);
      ctx.scale(1.19,1.19);
      ctx.clip(new Path2D('M236 789 Q270 674 319 638 Q350 605 415 582 L500 540 L549 521 L551 499 Q507 478 512 444 L512 354 L488 352 L481 296 Q481 282 523 286 L549 213 Q538 168 561 158 Q591 142 628 161 Q768 167 795 240 L816 303 L791 359 C811 392 773 464 743 448 Q720 490 729 536 L813 578 C931 611 939 681 989 789Z'));
      ctx.drawImage(image,0,0,1400,788);
    } else {
      const side = image.naturalWidth/2;
      const tile = Number(canvas.dataset.print);
      ctx.drawImage(image,tile%2*side,Math.floor(tile/2)*side,side,side,26,26,w-52,h-52);
    }
    const pixels = ctx.getImageData(0,0,w,h).data;
    const dots = [];
    const gap = face ? 3 : 3.5;
    for (let row=0; row<h/gap; row++) {
      const y = Math.floor(row*gap);
      for (let x=row%2*gap; x<w; x+=gap*2) {
        const p = (y*w+Math.floor(x))*4;
        if (!pixels[p+3]) continue;
        const luma = (pixels[p]*.3+pixels[p+1]*.6+pixels[p+2]*.1)/255;
        let tone = face ? Math.max(.04,(luma-.04)*1.05) : (1-luma)*.89;
        if (face && y>540) tone *= 1-.52*Math.min(1,(y-540)/220);
        if (face) tone *= Math.min(1,x/90,(w-x)/90);
        if (!face) tone *= Math.min(1,(w-x-22)/50,(x-22)/50,(h-y-22)/40);
        if (tone < .025) continue;
        const r = Math.sqrt(tone)*gap*.84;
        const seed = Math.random();
        dots.push({x,y,r,seed,dx:(Math.random()-.5)*360,dy:(Math.random()-.6)*410});
      }
    }
    const scale = Math.min(2,devicePixelRatio*1.5);
    canvas.width=w*scale;
    canvas.height=h*scale;
    const out = canvas.getContext('2d');
    out.scale(scale,scale);
    out.fillStyle = dark ? '#fafcf0' : '#193924';
    // Cache the resting screen; only the scattered edge dots drift at idle.
    const cache = document.createElement('canvas');
    cache.width = canvas.width;
    cache.height = canvas.height;
    const base = cache.getContext('2d');
    base.scale(scale,scale);
    base.fillStyle = out.fillStyle;
    const motes = [];
    for (const d of dots) {
      if (face && d.seed < .006) motes.push(d);
      else {
        base.moveTo(d.x+d.r,d.y);
        base.arc(d.x,d.y,d.r,0,Math.PI*2);
      }
    }
    base.fill();
    out.drawImage(cache,0,0,w,h);
    portraits.push({canvas,out,w,h,dots,face,cache,motes,start:performance.now()});
    if (face) portrait.classList.add('ready');
    requestFrame();
  }
  const loadFace = () => print(photo,portrait.querySelector('canvas'),-1);
  if (photo.complete && photo.naturalWidth) loadFace();
  else photo.addEventListener('load',loadFace,{once:true});
  const sheet = new Image();
  sheet.onload = () => document.querySelectorAll('.print').forEach((canvas,i) => print(sheet,canvas,i));
  sheet.src = '/assets/chapters.webp';

  function render(now) {
    frame = 0;
    if (document.hidden) return;
    if (!dirty && now-last < 40) { frame = requestAnimationFrame(render); return; }
    if (dirty) position();
    last = now;
    let running = false;
    for (const art of portraits) {
      const {canvas,out,w,h,dots,face,start} = art;
      const rect = canvas.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight || !rect.width) continue;
      if (face && scrollY >= portrait.closest('.hero').offsetHeight) continue;
      if (still() && art.frozen) continue;
      art.frozen = still();
      const intro = face && entering ? Math.max(0,1-(now-start-180)/820) : 0;
      const exit = face ? scrollY/(innerHeight*.96) : Math.max(0,1-rect.bottom/(innerHeight*.6),(rect.top-innerHeight*.48)/(innerHeight*.5));
      const scatter = still() ? 0 : Math.pow(Math.min(1,Math.max(intro,exit)),2);
      const px = pointer && (pointer.x-rect.left)*w/rect.width;
      const py = pointer && (pointer.y-rect.top)*h/rect.height;
      const power = !still() && pointer && px > -100 && px < w + 100 && py > -100 && py < h + 100 ? Math.max(0,1-(now-pointer.at)/700) : 0;
      if (!still() && ((face && (intro || !scatter)) || power)) running = true;
      if (!dirty && !face && !art.power && !power) continue;
      art.power = power;
      out.clearRect(0,0,w,h);
      const resting = !scatter && !power;
      if (resting) out.drawImage(art.cache,0,0,w,h);
      out.beginPath();
      for (const dot of resting ? art.motes : dots) {
        let {x,y,r,dx,dy,seed} = dot;
        if (scatter) {
          const amount = scatter*(.35+seed);
          x += dx*amount;
          y += dy*amount;
          r *= Math.max(0,1-amount*.95);
        }
        if (power && Math.abs(x-px)<100 && Math.abs(y-py)<100) {
          const f = Math.max(0,1-Math.hypot(x-px,y-py)/100)**2 * power;
          x += (x-px+dx*.18)*f;
          y += (y-py+dy*.18)*f;
        }
        if (face && !still() && seed<.006) {
          const phase = (now/5600 + seed*72)%1;
          x += dx*phase*.3;
          y -= 88*phase;
          r *= 1-phase;
        }
        out.moveTo(x+r,y);
        out.arc(x,y,r,0,Math.PI*2);
      }
      out.fill();
    }
    dirty = false;
    if (running) frame = requestAnimationFrame(render);
  }
  window.addEventListener('pointermove', e => {
    if (still() || e.pointerType !== 'mouse') return;
    pointer = {x:e.clientX,y:e.clientY,at:performance.now()};
    requestFrame();
  },{passive:true});
  window.addEventListener('scroll',requestFrame,{passive:true});
  window.addEventListener('resize',requestFrame);
  document.addEventListener('visibilitychange',requestFrame);
}
