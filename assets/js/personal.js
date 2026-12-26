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
