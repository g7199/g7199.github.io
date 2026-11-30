// The section list on the home page (nav.toc). Marks the section being read with aria-current, and on
// narrow screens shows the list as a strip at the top once the intro has scrolled away (class .show).
// Without this script the list is still a set of plain links; on narrow screens it just stays hidden.
(() => {
  const toc = document.querySelector(".toc");
  if (!toc) return;
  const strip = toc.querySelector("ul");
  const links = [...toc.querySelectorAll('a[href^="#"]')];
  const sections = links.map((a) => document.getElementById(a.hash.slice(1)));
  let current = null;
  let queued = false;

  function update() {
    queued = false;
    const line = window.innerHeight * 0.3;
    let idx = -1;
    sections.forEach((s, i) => {
      if (s && s.getBoundingClientRect().top <= line) idx = i;
    });
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    if (atEnd) idx = sections.length - 1;
    const next = idx >= 0 ? links[idx] : null;
    if (next !== current) {
      if (current) current.removeAttribute("aria-current");
      if (next) {
        next.setAttribute("aria-current", "true");
        // keep the marked link visible when the strip scrolls sideways
        if (strip.scrollWidth > strip.clientWidth) {
          const li = next.parentElement;
          strip.scrollLeft = li.offsetLeft - (strip.clientWidth - li.offsetWidth) / 2;
        }
      }
      current = next;
    }
    // the intro is re-rendered by site.js, so look it up each time
    const intro = document.querySelector(".intro");
    toc.classList.toggle("show", !!intro && intro.getBoundingClientRect().bottom < 0);
  }

  function queue() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  }
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  update();
})();
