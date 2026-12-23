import renderMathInElement from 'katex/dist/contrib/auto-render';
import 'katex/dist/katex.min.css';
import Prism from 'prismjs';
import 'prismjs/components/prism-javascript.js';
import 'prism-themes/themes/prism-nord.css';
import './lesson.css';
import { COPY } from './lesson-copy.js';
import { FIGURES } from './lesson-figures.js';

export function createLesson({ modal, background, opener, readSimulation }) {
  const nav = modal.querySelector('.lesson-nav');
  const article = modal.querySelector('.lesson-body');
  const heading = modal.querySelector('.lesson-heading');
  const progress = modal.querySelector('.lesson-progress span');
  const closeButton = modal.querySelector('.lesson-close');
  const languageButtons = [...modal.querySelectorAll('[data-lang]')];

  let language = 'en';
  let state = null;
  let redraws = [];
  let sections = [];
  let activeId = null;

  function render() {
    const copy = COPY[language];
    modal.lang = copy.htmlLang;
    heading.textContent = copy.title;
    closeButton.textContent = copy.close;
    languageButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.lang === language));
    });

    nav.setAttribute('aria-label', copy.navLabel);
    nav.innerHTML = Object.entries(copy.chapters)
      .map(([id, label]) => `<button type="button" data-target="${id}">${label}</button>`).join('');

    article.innerHTML = copy.body;
    renderMathInElement(article, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
      ],
      throwOnError: false,
    });
    Prism.highlightAllUnder(article);

    redraws = [...article.querySelectorAll('[data-figure]')]
      .map((host) => FIGURES[host.dataset.figure](host, { text: copy.fig, state }))
      .filter(Boolean);
    redraws.forEach((redraw) => redraw());
    sections = [...article.querySelectorAll('[data-chapter]')];
    activeId = null;
    trackScroll();
  }

  function trackScroll() {
    if (modal.hidden || sections.length === 0) return;
    const range = article.scrollHeight - article.clientHeight;
    const line = article.scrollTop + article.clientHeight * 0.35;
    const atEnd = article.scrollTop >= range - 2;
    const active = atEnd
      ? sections.at(-1)
      : sections.findLast((section) => section.offsetTop <= line) ?? sections[0];
    progress.style.transform = `scaleX(${range > 0 ? article.scrollTop / range : 1})`;

    if (active.dataset.chapter === activeId) return;
    activeId = active.dataset.chapter;
    nav.querySelectorAll('button').forEach((button) => {
      const isActive = button.dataset.target === activeId;
      if (!isActive) {
        button.removeAttribute('aria-current');
        return;
      }
      button.setAttribute('aria-current', 'true');
      // Only matters on small screens, where the chapter list scrolls sideways.
      nav.scrollLeft = button.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2;
    });
  }

  function setLanguage(next) {
    if (next === language) return;
    // Keep the reader at the same spot in the chapter although the text length changes.
    const chapter = sections.find((section) => section.dataset.chapter === activeId);
    const atTop = article.scrollTop < 40;
    const offset = (article.scrollTop - chapter.offsetTop) / chapter.offsetHeight;
    language = next;
    render();
    const target = sections.find((section) => section.dataset.chapter === chapter.dataset.chapter);
    article.scrollTop = atTop ? 0 : target.offsetTop + offset * target.offsetHeight;
    trackScroll();
  }

  function open() {
    const simulation = readSimulation();
    state = {
      ...simulation,
      footprintRadius: simulation.radius,
      focus: { x: 20, z: 34 },
    };
    modal.hidden = false;
    background.inert = true;
    render();
    article.scrollTop = 0;
    trackScroll();
    article.focus({ preventScroll: true });
  }

  function close() {
    modal.hidden = true;
    background.inert = false;
    article.replaceChildren();
    redraws = [];
    sections = [];
    opener.focus();
  }

  nav.addEventListener('click', (event) => {
    const id = event.target.closest('[data-target]')?.dataset.target;
    const section = sections.find((item) => item.dataset.chapter === id);
    if (!section) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    article.scrollTo({ top: section.offsetTop, behavior: calm ? 'auto' : 'smooth' });
  });
  languageButtons.forEach((button) => {
    button.addEventListener('click', () => setLanguage(button.dataset.lang));
  });
  closeButton.addEventListener('click', close);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) close();
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !modal.hidden) close();
  });
  article.addEventListener('scroll', trackScroll, { passive: true });
  new ResizeObserver(() => {
    if (modal.hidden) return;
    redraws.forEach((redraw) => redraw());
    trackScroll();
  }).observe(article);

  return { open };
}
