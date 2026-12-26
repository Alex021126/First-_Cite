(function setupAppShell() {
  const isLocalFile = window.location.protocol === 'file:';
  const currentScript = document.currentScript;
  const serviceWorkerPath = currentScript?.dataset.swPath || 'service-worker.js';

  document.querySelectorAll('a[href]').forEach((link) => {
    const href = link.getAttribute('href');

    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
      return;
    }

    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  });

  const backToTopButton = document.getElementById('backToTop');
  if (backToTopButton) {
    const toggleBackToTop = () => {
      backToTopButton.hidden = window.scrollY < 320;
    };

    window.addEventListener('scroll', toggleBackToTop, { passive: true });
    toggleBackToTop();

    backToTopButton.addEventListener('click', () => {
      window.scrollTo({ top: 0 });
    });
  }

  if (isLocalFile || !('serviceWorker' in navigator)) {
    return;
  }

  navigator.serviceWorker.register(serviceWorkerPath).catch(() => {});
})();

function setupNavigation() {
  document.querySelectorAll('.nav-toggle').forEach(button => {
    const dialog = document.getElementById(button.getAttribute('aria-controls'));
    button.onclick = () => dialog.showModal();
    dialog.onclick = event => {
      const {left,right,top,bottom} = dialog.getBoundingClientRect();
      const outside = event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
      if (event.target.closest('a,button') || (event.target === dialog && outside)) dialog.close();
    };
  });

  const form = document.querySelector('.site-search');
  if (!form) return;
  const field = form.querySelector('input');
  const status = form.querySelector('.search-status');
  let hit;
  function clear() {
    hit?.classList.remove('search-hit');
    status.textContent = '';
  }
  field.oninput = clear;
  form.addEventListener('focusout', event => {
    if (!form.contains(event.relatedTarget)) status.textContent = '';
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') clear();
    if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey &&
        !event.target.matches('input,textarea') && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      field.focus();
    }
  });
  form.onsubmit = event => {
    event.preventDefault();
    clear();
    const query = field.value.trim().toLowerCase();
    if (!query) return field.focus();
    hit = [...document.querySelectorAll('main :is(h1,h2,h3,p,li,.job-title,.stock-select,.stock-map-legend-item,.award-item,.contact-card a)')]
      .find(node => node.textContent.toLowerCase().includes(query));
    if (!hit) {
      status.textContent = 'No matches on this page.';
      field.focus();
      return;
    }
    if (hit.matches('button')) hit.click();
    field.blur();
    hit.classList.add('search-hit');
    hit.scrollIntoView({block:'center'});
  };
}
setupNavigation();
