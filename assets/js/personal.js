(function setupContactCopy() {
  document.querySelectorAll('.contact-card a[href^="mailto:"], .contact-card a[href^="tel:"]').forEach((link) => {
    const value = link.textContent.trim();
    if (!value) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-contact-btn';
    btn.textContent = 'Copy';
    btn.setAttribute('aria-label', `Copy ${value}`);

    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(value);
        btn.textContent = 'Copied';
        window.setTimeout(() => {
          btn.textContent = 'Copy';
        }, 1600);
      } catch {
        const range = document.createRange();
        range.selectNodeContents(link);
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(range);
        btn.textContent = 'Selected';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1600);
      }
    });

    link.parentElement?.appendChild(document.createTextNode(' '));
    link.parentElement?.appendChild(btn);
  });
})();

(function trackSections() {
  const links = [...document.querySelectorAll('.resume-index a')];
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  let current;
  function update() {
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    const lastVisible = sections.filter(section => section.getBoundingClientRect().top <= 70).pop();
    const active = atBottom ? sections[sections.length - 1] : lastVisible || sections[0];
    if (active === current) return;
    current = active;
    links.forEach((link, index) => {
      if (sections[index] === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', update, {passive:true});
  window.addEventListener('resize', update);
  update();
})();
