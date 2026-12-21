// Scrolling and state that the page, the demos and the 3D scene share.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);
export { gsap, ScrollTrigger };
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const trip = { p: 0 }; // progress along the road, 0 to 1
export const shots = []; // demos that show the 3D scene from their own camera

export const lenis = reduced ? null : new Lenis();
if (lenis) {
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
export const scrollToTarget = (selector) => (lenis ? lenis.scrollTo(selector) : document.querySelector(selector).scrollIntoView());

// Each stop holds still for a moment before the panel slides on.
export const dwell = (p) => {
  const s = p * 4, k = Math.min(3, Math.floor(s)), f = Math.min(1, Math.max(0, (s - k - 0.25) / 0.5));
  return k + f * f * (3 - 2 * f);
};
