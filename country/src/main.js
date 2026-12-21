import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-700.css';
import { gsap, ScrollTrigger, dwell, scrollToTarget, trip } from './core.js';
import { initServices } from './services.js';
import { initForm } from './form.js';

document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  scrollToTarget(a.getAttribute('href'));
}));

const panels = document.querySelector('.panels');
const place = () => gsap.set(panels, { x: -dwell(trip.p) * innerWidth });
const follow = (s) => { trip.p = s.progress; place(); };
ScrollTrigger.create({ trigger: '.trip', start: 'top top', end: 'bottom bottom', onUpdate: follow, onRefresh: follow });
initForm();

// The demos draw text on canvas, so wait for the font, but not for long.
await Promise.race([document.fonts.load('700 26px Barlow').catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
initServices();
document.fonts.ready.then(() => ScrollTrigger.refresh());

// The 3D scene is large, so it loads last. The page works without it.
import('./scene.js').catch((error) => {
  console.warn('The 3D scene could not start.', error);
  document.documentElement.classList.add('no3d');
  ScrollTrigger.refresh();
});
