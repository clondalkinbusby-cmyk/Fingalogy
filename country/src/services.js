// Interactive illustrations in the services section.
import { gsap, ScrollTrigger, reduced, scrollToTarget, shots } from './core.js';

export function initServices() {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = reduced;
  const inView = (el, on) => { let v = false; new IntersectionObserver(([e]) => { v = e.isIntersecting; if (v) on?.(); }).observe(el); return () => v; };

  // ---- storage repair: a module that lies back in 3D, one weak cell ----
  {
    const box = $('.cells'), btn = $('[data-cells]'), read = $('#storage-repair .read'), weak = 29, N = 48;
    const cells = Array.from({ length: N }, (_, i) => { const c = document.createElement('i'); c.append(document.createElement('b')); box.append(c); return { c, v: i === weak ? 0.12 : 0.7 + ((i * 37) % 23) / 100 }; });
    const paint = (o, v) => { o.c.style.setProperty('--v', v); o.c.style.setProperty('--hue', v < 0.4 ? 8 : 95 + v * 60); };
    cells.forEach((o) => paint(o, o.v));
    let step = 0;
    btn.addEventListener('click', () => {
      btn.disabled = true; const wait = still ? 0 : 26;
      if (step === 0) {
        cells.forEach((o, i) => setTimeout(() => { o.c.classList.add('scan'); setTimeout(() => o.c.classList.remove('scan'), 220); }, i * wait));
        setTimeout(() => { cells[weak].c.classList.add('found'); read.textContent = 'Weak cell found: row 4, position 6'; btn.textContent = 'Repair and balance'; step = 1; btn.disabled = false; }, N * wait + 200);
      } else if (step === 1) {
        const s = { t: 0 }; cells[weak].c.classList.remove('found');
        gsap.to(s, { t: 1, duration: still ? 0 : 2, ease: 'power2.inOut', onUpdate() { cells.forEach((o) => paint(o, o.v + (0.86 - o.v) * s.t)); read.textContent = `Voltage spread: ${Math.round(148 - 142 * s.t)} mV`; }, onComplete() { btn.textContent = 'Start again'; step = 2; btn.disabled = false; } });
      } else { cells.forEach((o) => paint(o, o.v)); read.textContent = 'Voltage spread: 148 mV'; btn.textContent = 'Find the weak cell'; step = 0; btn.disabled = false; }
    });
    if (!still) gsap.fromTo(box, { rotateX: 58, rotateZ: -26, scale: 0.78 }, { rotateX: 24, rotateZ: -7, scale: 0.98, ease: 'none', scrollTrigger: { trigger: box, start: 'top 95%', end: 'top 25%', scrub: true } });
  }

  // ---- maintenance: the same busbars in visible light and as a thermal image ----
  {
    const cv = $('.thermal canvas'), c = cv.getContext('2d'), W = 960, H = 600, bolts = [];
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) bolts.push([150 + i * 220, 130 + r * 170, r === 1 && i === 2 ? 1 : 0.22 + ((i * 5 + r * 3) % 4) * 0.035]);
    const layer = (hot) => {
      const k = document.createElement('canvas'); k.width = W; k.height = H; const x = k.getContext('2d');
      if (!hot) {
        const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#30373b'); bg.addColorStop(1, '#1c2124'); x.fillStyle = bg; x.fillRect(0, 0, W, H);
        for (let r = 0; r < 3; r++) { const y = 130 + r * 170, g = x.createLinearGradient(0, y - 38, 0, y + 38); g.addColorStop(0, '#e0a276'); g.addColorStop(0.25, '#c37d4e'); g.addColorStop(0.8, '#96562f'); g.addColorStop(1, '#6d3b1e'); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 22; x.shadowOffsetY = 12; x.fillStyle = g; x.fillRect(60, y - 38, W - 120, 76); x.shadowColor = 'transparent'; x.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 60; i++) x.fillRect(60 + ((i * 97) % 830), y - 36 + ((i * 31) % 72), 60, 1); }
        for (const [bx, by] of bolts) {
          x.fillStyle = '#7c8285'; x.beginPath(); x.arc(bx, by, 31, 0, 7); x.fill(); x.strokeStyle = '#4b5154'; x.lineWidth = 2; x.stroke();
          const g = x.createLinearGradient(bx - 20, by - 20, bx + 20, by + 20); g.addColorStop(0, '#e7eaeb'); g.addColorStop(1, '#838a8d'); x.fillStyle = g; x.beginPath(); for (let a = 0; a < 6; a++) x.lineTo(bx + 21 * Math.cos(a * 1.0472 + bx), by + 21 * Math.sin(a * 1.0472 + bx)); x.closePath(); x.fill(); x.stroke();
        }
      } else {
        const d = x.createImageData(W, H), stops = [[0, 10, 6, 40], [0.2, 60, 10, 110], [0.42, 170, 25, 110], [0.65, 238, 100, 25], [0.85, 255, 200, 40], [1, 255, 255, 225]];
        for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) {
          let t = 0.08; const row = Math.round((y - 130) / 170), dy = Math.abs(y - 130 - row * 170); if (row >= 0 && row < 3 && dy < 38 && i > 60 && i < W - 60) t = 0.27;
          for (const [bx, by, h] of bolts) { const q = Math.hypot((i - bx) * (h > 0.9 ? 0.5 : 1), y - by); t = Math.max(t, h * Math.exp(-(q * q) / (h > 0.9 ? 4200 : 1300)) + (h > 0.9 ? 0.05 : 0.08)); }
          t = Math.min(1, t + (Math.random() - 0.5) * 0.02); let n = 1; while (stops[n][0] < t && n < 5) n++; const a = stops[n - 1], b = stops[n], f = Math.max(0, (t - a[0]) / (b[0] - a[0])), p = (y * W + i) * 4;
          for (let q = 0; q < 3; q++) d.data[p + q] = a[q + 1] + (b[q + 1] - a[q + 1]) * f; d.data[p + 3] = 255;
        }
        x.putImageData(d, 0, 0); x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeRect(520, 230, 140, 140); x.fillStyle = '#fff'; x.font = '600 26px Barlow, sans-serif'; x.fillText('Loose connection', 520, 408);
      }
      return k;
    };
    const cold = layer(false), hot = layer(true), input = $('[data-thermal]'), bar = $('.thermal i');
    const draw = () => { const v = input.value / 100; c.drawImage(cold, 0, 0); if (v > 0) c.drawImage(hot, 0, 0, W * v, H, 0, 0, W * v, H); bar.style.left = input.value + '%'; };
    input.addEventListener('input', draw); draw();
    if (!still) { const s = { v: 0 }; ScrollTrigger.create({ trigger: cv, start: 'top 60%', once: true, onEnter() { gsap.to(s, { v: 80, duration: 1.8, ease: 'power2.inOut', onUpdate() { input.value = s.v; draw(); } }); } }); }
  }

  // ---- electronics: oscilloscope trace ----
  {
    const cv = $('.scope'), c = cv.getContext('2d'), btn = $('[data-scope]'), read = $('#electronics-repair .read'), s = { n: 1 }; let t = 0;
    const draw = () => {
      c.fillStyle = '#071013'; c.fillRect(0, 0, 960, 600); c.strokeStyle = 'rgba(120,190,180,.17)'; c.lineWidth = 1; c.beginPath();
      for (let x = 0; x <= 960; x += 80) { c.moveTo(x, 0); c.lineTo(x, 600); } for (let y = 20; y <= 600; y += 80) { c.moveTo(0, y); c.lineTo(960, y); } c.stroke();
      const trace = (col, f) => { c.strokeStyle = col; c.lineWidth = 3.5; c.shadowColor = col; c.shadowBlur = 16; c.beginPath(); for (let x = 0; x <= 960; x += 3) c.lineTo(x, f(x)); c.stroke(); c.shadowBlur = 0; };
      trace('#ffd23c', (x) => { const p = ((x + t * 90) % 120) / 120; return 180 - s.n * (Math.pow(p, 0.6) * 90 - 45) - s.n * (Math.random() - 0.5) * 34 - (p < 0.05 ? s.n * 60 : 0) + (1 - s.n) * Math.sin(x * 0.4 + t * 8) * 1.5; });
      trace('#4fe0c0', (x) => { const sq = Math.sin((x + t * 60) * 0.035) > 0 ? 1 : -1; return 430 - sq * 62 * (1 - s.n * 0.35 * Math.abs(Math.sin(x * 0.011))) + s.n * (Math.random() - 0.5) * 40; });
      c.fillStyle = '#ffd23c'; c.font = '600 24px Barlow, sans-serif'; c.fillText('Supply rail', 24, 56); c.fillStyle = '#4fe0c0'; c.fillText('Data signal', 24, 336);
    };
    const seen = inView(cv, draw); draw(); if (!still) gsap.ticker.add((time) => { if (seen()) { t = time; draw(); } });
    btn.addEventListener('click', () => { const fix = s.n > 0.5; gsap.to(s, { n: fix ? 0 : 1, duration: still ? 0 : 1.1, onUpdate: draw, onComplete: draw }); read.textContent = fix ? 'After repair: stable supply, clean signal' : 'Before repair: heavy ripple'; btn.textContent = fix ? 'Show before repair' : 'Show after repair'; });
  }

  // Demos below show the 3D scene from their own camera.
  const register = (s) => shots.push(s);

  // ---- green energy: one day on a site ----
  {
    const cv = $('.day canvas'), input = $('[data-day]'), read = $('.day .read'), bar = $('.soc b'), pct = $('.soc span'), s = { h: 12.5 };
    const sunAt = (h) => (h > 6 && h < 19 ? Math.sin(((h - 6) / 13) * Math.PI) : 0);
    const soc = (h) => (h < 7 ? 0.22 - h * 0.01 : h < 15 ? 0.15 + ((h - 7) / 8) * 0.8 : h < 17 ? 0.95 : h < 23 ? 0.95 - ((h - 17) / 6) * 0.72 : 0.23);
    const label = () => {
      const h = s.h, u = sunAt(h), b = soc(h), m = Math.round(h * 60), hh = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      read.textContent = `${hh}. ${u > 0.35 && b < 0.95 ? 'Solar runs the site and charges the battery.' : u > 0.35 ? 'The battery is full and solar runs the site.' : b > 0.24 && h >= 15 ? 'The battery runs the site.' : u > 0.08 ? 'Solar starts to supply the site.' : 'The site uses the grid.'}`;
      bar.style.transform = `scaleX(${b})`; bar.style.background = b < 0.3 ? '#e2683c' : '#3fc078'; pct.textContent = `Battery ${Math.round(b * 100)}%`;
    };
    input.addEventListener('input', () => { gsap.killTweensOf(s); s.h = +input.value; label(); }); label();
    if (!still) ScrollTrigger.create({ trigger: cv, start: 'top 65%', once: true, onEnter() { gsap.fromTo(s, { h: 6.5 }, { h: 16, duration: 5, ease: 'power1.inOut', onUpdate() { input.value = s.h; label(); } }); } });
    register({ canvas: cv, visible: inView(cv), get: () => ({ p: [71.5, 4.4, -1.5], l: [71.8, 2.9, -20], fov: 46, hour: s.h === 13 ? 13.01 : s.h }) });
  }
  // ---- electric vehicles: car or truck, painted or see-through ----
  {
    const text = [['We test the high-voltage battery, the on-board charger and the drive electronics.', 'The battery sits under the floor. Orange cables carry high voltage.'], ['We check vans and trucks one by one or as a fleet.', 'Larger packs sit between the axles, so we can reach them from below.']];
    const X = 184, views = [[[X + 11.3, 1.9, -4.7], [X + 8.9, 0.72, -10.4]], [[X - 6.6, 2.5, -4.6], [X - 10.8, 1.5, -12.6]]];
    const root = $('.evs'), read = $('.read', root), btn = $('[data-xray]', root), v = { p: [...views[0][0]], l: [...views[0][1]] }, s = { x: 0 }; let kind = 0, open = false;
    const show = () => { read.textContent = text[kind][+open]; btn.textContent = open ? 'Show the body' : 'See the battery'; };
    const move = (d) => { const o = { duration: still ? 0 : d, ease: 'power3.inOut', overwrite: true }; gsap.to(v.p, { ...views[kind][0], ...o }); gsap.to(v.l, { ...views[kind][1], ...o }); };
    $$('.tabs button', root).forEach((b, i) => b.addEventListener('click', () => { kind = i; $$('.tabs button', root).forEach((e, n) => e.setAttribute('aria-pressed', n === i)); move(1.6); show(); }));
    btn.addEventListener('click', () => { open = !open; gsap.to(s, { x: +open, duration: still ? 0 : 1.1, ease: 'power2.inOut', overwrite: true }); show(); }); show();
    const cv = $('canvas', root); register({ canvas: cv, visible: inView(cv), get: () => ({ ...v, fov: 40, hour: 13, xray: s.x }) });
  }

  // ---- symptom finder ----
  {
    const data = [
      ['It shows an alarm', 'The battery management system has seen a value outside its limits. The cause can be a cell, a sensor, a cable or the cooling.', 'Note the code and the time. Do not reset it more than once.', 'A photo of the display and the equipment label'],
      ['It holds less energy than before', 'The cells may be out of balance, or one weak module may be limiting the string. Ageing and changed settings can look the same.', 'Leave the system in normal use so the data stays comparable.', 'Charge and discharge data for the last few weeks'],
      ['It is hot, or the fans never stop', 'Blocked filters, a failed fan, low coolant or a loose connection.', 'Reduce the load if you can do so safely. Keep the air inlets clear and the doors closed.', 'Temperatures from the display and photos of the air inlets'],
      ['Smoke, a chemical smell or swelling', 'This can be a battery failure and it can spread quickly.', 'Move everyone away and call 999 or 112. Do not open the cabinet and do not go back for the equipment.', 'Call us only once everyone is safe', true],
      ['It is offline in the app', 'Often a gateway, a network change or a failed communication board. The battery itself may still be working.', 'Check that the router has power, then compare the app with the local display.', 'The time it went offline and any change to the site network'],
      ['The vehicle does not charge', 'The fault can be in the charging point, the cable, the charge port, the on-board charger or the battery.', 'Try one other charging point. If the fault is the same, stop there. Never touch or open orange cables.', 'The make, model and year, the message on the dashboard and a photo of the charge port'],
    ];
    const list = $('.finder .list'), out = $('.finder .answer');
    const pick = (i) => {
      $$('button', list).forEach((b, n) => b.setAttribute('aria-pressed', n === i)); const [, a, b, c, urgent] = data[i]; out.classList.toggle('urgent', !!urgent);
      out.innerHTML = `<div><h3>What it can mean</h3><p>${a}</p></div><div><h3>What to do now</h3><p>${b}</p></div><div><h3>${urgent ? 'Afterwards' : 'What to send us'}</h3><p>${c}</p></div>${urgent ? '' : '<a class="btn" href="#contact">Report this fault</a>'}`;
      const link = $('a', out); if (link) link.addEventListener('click', (e) => { e.preventDefault(); const f = $('[name=fault]'); if (!f.value || f.dataset.auto === f.value) { f.value = data[i][0] + '. '; f.dataset.auto = f.value; } scrollToTarget('#contact'); });
      if (!still) gsap.from(out.children, { y: 18, opacity: 0, stagger: 0.07, duration: 0.45, ease: 'power2.out', overwrite: true });
    };
    data.forEach((d, i) => { const b = document.createElement('button'); b.textContent = d[0]; b.addEventListener('click', () => pick(i)); list.append(b); }); pick(0);
  }

  // ---- visit: the road line fills, the sample report completes ----
  {
    const steps = $$('.route li'), rows = $$('.sheet dl div'), route = $('.route'), set = (n) => { steps.forEach((s, i) => s.classList.toggle('done', i <= n)); rows.forEach((s, i) => s.classList.toggle('done', i <= n)); };
    if (still) set(9); else { steps.forEach((s, i) => ScrollTrigger.create({ trigger: s, start: 'top 62%', onEnter: () => set(i), onLeaveBack: () => set(i - 1) })); gsap.fromTo(route, { '--fill': 0 }, { '--fill': 1, ease: 'none', scrollTrigger: { trigger: route, start: 'top 62%', end: 'bottom 62%', scrub: true } }); gsap.from('.sheet', { rotateY: -16, rotateX: 7, ease: 'none', scrollTrigger: { trigger: '.visit', start: 'top 90%', end: 'top 10%', scrub: true } }); }
  }
}
