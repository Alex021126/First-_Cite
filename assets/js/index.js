function setupPretextLab() {
  const controls = document.querySelector('#pretextControls');
  const input = document.querySelector('#pretextInput');
  const widthInput = document.querySelector('#pretextWidth');
  const lineHeightInput = document.querySelector('#pretextLineHeight');
  const fontSizeInput = document.querySelector('#pretextFontSize');
  const stage = document.querySelector('#pretextStage');
  const heightValue = document.querySelector('#pretextHeight');
  const lineCountValue = document.querySelector('#pretextLineCount');
  const widthValue = document.querySelector('#pretextWidthValue');
  const status = document.querySelector('#pretextStatus');

  if (
    !controls ||
    !input ||
    !widthInput ||
    !lineHeightInput ||
    !fontSizeInput ||
    !stage ||
    !heightValue ||
    !lineCountValue ||
    !widthValue ||
    !status
  ) {
    return;
  }

  let pretextApi = null;
  let renderQueued = false;
  let pointerActive = false;
  let pointerX = 0;
  let pointerY = 0;

  function getFont(fontSize) {
    return `${fontSize}px "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
  }

  function setStatus(message, isError = false) {
    status.textContent = message;
    status.style.color = isError ? '#b42318' : '';
  }

  function renderEmpty(width, lineHeight, fontSize) {
    stage.replaceChildren();
    stage.style.width = `${width}px`;
    stage.style.height = `${lineHeight}px`;
    stage.style.font = getFont(fontSize);

    const line = document.createElement('div');
    line.className = 'pretext-line';
    line.style.height = `${lineHeight}px`;
    line.textContent = '';
    stage.appendChild(line);
  }

  function makeCharacterSpan(character) {
    const span = document.createElement('span');
    span.className = 'pretext-char';
    span.textContent = character === ' ' ? '\u00a0' : character;
    return span;
  }

  function resetInteraction() {
    pointerActive = false;
    stage.querySelectorAll('.pretext-char').forEach((character) => {
      character.style.transform = '';
      character.style.color = '';
      character.style.textShadow = '';
      character.style.zIndex = '';
    });
  }

  function applyInteraction() {
    if (!pointerActive) {
      return;
    }

    const radius = 92;
    const chars = [...stage.querySelectorAll('.pretext-char')];
    const boxes = chars.map(char => char.getBoundingClientRect());
    chars.forEach((character, index) => {
      const rect = boxes[index];
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const deltaX = centerX - pointerX;
      const deltaY = centerY - pointerY;
      const distance = Math.hypot(deltaX, deltaY);

      if (distance > radius) {
        character.style.transform = '';
        character.style.color = '';
        character.style.textShadow = '';
        character.style.zIndex = '';
        return;
      }

      const strength = 1 - distance / radius;
      const safeDistance = distance || 1;
      const offset = 28 * strength;
      const x = (deltaX / safeDistance) * offset;
      const y = (deltaY / safeDistance) * offset;
      const scale = 1 + strength * 0.22;
      const glow = 0.25 + strength * 0.55;

      character.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
      character.style.color = strength > 0.58 ? '#60a5fa' : '#2563eb';
      character.style.textShadow = `0 0 ${Math.round(10 + strength * 20)}px rgba(96, 165, 250, ${glow.toFixed(2)})`;
      character.style.zIndex = '1';
    });
  }

  function createFallbackPretextApi() {
    const measureCanvas = document.createElement('canvas');
    const measureContext = measureCanvas.getContext('2d');

    return {
      prepareWithSegments(text, font) {
        return { text, font };
      },
      layoutWithLines(prepared, width, lineHeight) {
        measureContext.font = prepared.font;
        const lines = [];

        prepared.text.split('\n').forEach((paragraph) => {
          if (!paragraph) {
            lines.push({ text: '' });
            return;
          }

          let currentLine = '';
          Array.from(paragraph).forEach((character) => {
            const nextLine = currentLine + character;
            if (currentLine && measureContext.measureText(nextLine).width > width) {
              lines.push({ text: currentLine });
              currentLine = character;
              return;
            }
            currentLine = nextLine;
          });
          lines.push({ text: currentLine });
        });

        return {
          height: Math.max(lines.length, 1) * lineHeight,
          lineCount: lines.length,
          lines,
        };
      },
    };
  }

  function renderPretext() {
    renderQueued = false;

    if (!pretextApi) {
      return;
    }

    const text = input.value;
    const width = Number(widthInput.value);
    const lineHeight = Number(lineHeightInput.value);
    const fontSize = Number(fontSizeInput.value);
    const font = getFont(fontSize);

    widthValue.textContent = `${width}px`;

    if (!text) {
      heightValue.textContent = '0px';
      lineCountValue.textContent = '0';
      renderEmpty(width, lineHeight, fontSize);
      setStatus('Move across the text to interact.');
      return;
    }

    try {
      const startedAt = performance.now();
      const prepared = pretextApi.prepareWithSegments(text, font, { whiteSpace: 'pre-wrap' });
      const result = pretextApi.layoutWithLines(prepared, width, lineHeight);
      const elapsed = Math.max(0.01, performance.now() - startedAt);

      heightValue.textContent = `${Math.round(result.height)}px`;
      lineCountValue.textContent = String(result.lineCount);
      stage.replaceChildren();
      stage.style.width = `${width}px`;
      stage.style.height = `${Math.max(result.height, lineHeight)}px`;
      stage.style.font = font;

      const fragment = document.createDocumentFragment();
      result.lines.forEach((line) => {
        const row = document.createElement('div');
        row.className = 'pretext-line';
        row.style.height = `${lineHeight}px`;
        const characters = Array.from(line.text || ' ');
        characters.forEach((character) => {
          row.appendChild(makeCharacterSpan(character));
        });
        fragment.appendChild(row);
      });
      stage.appendChild(fragment);
      applyInteraction();

      setStatus(`Interactive text ready. Layout measured in ${elapsed.toFixed(2)}ms`);
    } catch (error) {
      setStatus(`Pretext render failed: ${error.message}`, true);
    }
  }

  function queueRender() {
    if (renderQueued) {
      return;
    }

    renderQueued = true;
    requestAnimationFrame(renderPretext);
  }

  controls.addEventListener('input', queueRender);
  let frame;
  stage.addEventListener('pointermove', (event) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    pointerActive = true;
    pointerX = event.clientX;
    pointerY = event.clientY;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(applyInteraction);
  });
  stage.addEventListener('pointerleave', resetInteraction);
  stage.addEventListener('pointercancel', resetInteraction);

  pretextApi = createFallbackPretextApi();
  queueRender();
  import('https://esm.sh/@chenglou/pretext').then(module => {
    pretextApi = module;
    queueRender();
  }).catch(() => {});
}

setupPretextLab();

function setupStockWidgets() {
  const stockCatalog = [
    { symbol: 'NYSE:TSM', ticker: 'TSM', name: 'Taiwan Semiconductor' },
    { symbol: 'NASDAQ:NVDA', ticker: 'NVDA', name: 'NVIDIA' },
    { symbol: 'NASDAQ:AMD', ticker: 'AMD', name: 'Advanced Micro Devices' },
    { symbol: 'NASDAQ:AAPL', ticker: 'AAPL', name: 'Apple' },
    { symbol: 'NASDAQ:MSFT', ticker: 'MSFT', name: 'Microsoft' },
    { symbol: 'NASDAQ:AMZN', ticker: 'AMZN', name: 'Amazon' },
    { symbol: 'NASDAQ:GOOGL', ticker: 'GOOGL', name: 'Alphabet' },
    { symbol: 'NASDAQ:META', ticker: 'META', name: 'Meta Platforms' },
    { symbol: 'NASDAQ:TSLA', ticker: 'TSLA', name: 'Tesla' },
    { symbol: 'NASDAQ:AVGO', ticker: 'AVGO', name: 'Broadcom' },
    { symbol: 'NASDAQ:QCOM', ticker: 'QCOM', name: 'Qualcomm' },
    { symbol: 'NASDAQ:MU', ticker: 'MU', name: 'Micron Technology' },
  ];
  const defaultSymbols = [
    'NYSE:TSM',
    'NASDAQ:AAPL',
    'NASDAQ:MSFT',
    'NASDAQ:NVDA',
    'NASDAQ:AMZN',
    'NASDAQ:GOOGL',
    'NASDAQ:META',
    'NASDAQ:TSLA',
  ];
  const form = document.querySelector('#stockSearchForm');
  const input = document.querySelector('#stockSearchInput');
  const status = document.querySelector('#stockSearchStatus');
  const tickerStrip = document.querySelector('#stockTickerStrip');
  const selectorStrip = document.querySelector('#stockSelectorStrip');
  const datalist = document.querySelector('#stockSuggestions');
  const chartShell = document.querySelector('#stockChartShell');
  const chartTitle = document.querySelector('#stockChartTitle');
  const chartSubtitle = document.querySelector('#stockChartSubtitle');
  const stockMapShell = document.querySelector('#stockMapShell');
  const stockMapHotspots = document.querySelector('#stockMapHotspots');
  const stockMapLegend = document.querySelector('#stockMapLegend');
  const globalIndexTitle = document.querySelector('#globalIndexTitle');
  const globalIndexSubtitle = document.querySelector('#globalIndexSubtitle');
  const themeMedia = window.matchMedia('(prefers-color-scheme: dark)');
  const WATCHLIST_STORAGE_KEY = 'signal-hub-watchlist';
  const rangeGroup = document.querySelector('#stockRangeGroup');
  let selectedRange = '1M';
  const activeSymbols = new Set();
  const globalIndexRegions = [
    {
      id: 'us',
      label: 'New York',
      shortLabel: 'US',
      symbol: 'FOREXCOM:SPXUSD',
      chartTitle: 'S&P 500',
      location: [40.71,-74.01],
    },
    {
      id: 'europe',
      label: 'Frankfurt',
      shortLabel: 'DE',
      symbol: 'INDEX:DEU40',
      chartTitle: 'DAX',
      location: [50.11,8.68],
    },
    {
      id: 'shanghai',
      label: 'Shanghai',
      shortLabel: 'SH',
      symbol: 'INDEX:000001',
      chartTitle: '上证指数',
      location: [31.23,121.47],
    },
    {
      id: 'shenzhen',
      label: 'Shenzhen',
      shortLabel: 'SZ',
      symbol: 'INDEX:399001',
      chartTitle: '深证成指',
      location: [22.54,114.06],
    },
    {
      id: 'hongkong',
      label: 'Hong Kong',
      shortLabel: 'HK',
      symbol: 'INDEX:HSI',
      chartTitle: 'Hang Seng',
      location: [22.28,114.16],
    },
    {
      id: 'japan',
      label: 'Tokyo',
      shortLabel: 'JP',
      symbol: 'INDEX:NKY',
      chartTitle: 'Nikkei 225',
      location: [35.68,139.69],
    },
    {
      id: 'australia',
      label: 'Sydney',
      shortLabel: 'AU',
      symbol: 'ASX:XJO',
      chartTitle: 'ASX 200',
      location: [-33.87,151.21],
    },
  ];
  let selectedSymbol = defaultSymbols[0];
  let selectedRegionId = 'us';

  if (
    !form ||
    !input ||
    !status ||
    !tickerStrip ||
    !selectorStrip ||
    !datalist ||
    !chartShell ||
    !chartTitle ||
    !chartSubtitle ||
    !stockMapShell ||
    !stockMapHotspots ||
    !stockMapLegend ||
    !globalIndexTitle ||
    !globalIndexSubtitle
  ) {
    return;
  }

  stockCatalog.forEach((stock) => {
    const option = document.createElement('option');
    option.value = stock.ticker;
    option.label = `${stock.name} (${stock.symbol})`;
    datalist.appendChild(option);
  });

  function saveWatchlistState() {
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify({
        symbols: [...activeSymbols], selectedSymbol, selectedRange
      }));
    } catch {
      status.textContent = 'Storage unavailable. Changes apply to this tab only.';
    }
  }

  function findStock(query) {
    const code = query.trim().toUpperCase();
    if (!code) return;
    const match = stockCatalog.find(stock => stock.ticker === code || stock.symbol === code)
      || stockCatalog.find(stock => stock.name.toUpperCase() === code)
      || (code.length >= 3 && stockCatalog.find(stock => !stock.custom && stock.name.toUpperCase().includes(code)));
    if (match) return match;
    if (!/^(?:[A-Z0-9_]{1,16}:)?[A-Z0-9][A-Z0-9._-]{0,19}$/.test(code)) return;
    const stock = {symbol: code, ticker: code.split(':').pop(), name: code, custom: true};
    stockCatalog.push(stock);
    return stock;
  }

  // Ignore errors and timers belonging to an earlier selection.
  function embed(shell, type, options) {
    const container = document.createElement('div');
    container.className = 'tradingview-widget-container';
    const widget = document.createElement('div');
    widget.className = 'tradingview-widget-container__widget';
    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-' + type + '.js';
    script.async = true;
    script.text = JSON.stringify({...options, locale:'en'});
    const retry = () => embed(shell, type, options);
    function unavailable() {
      if (container.parentElement !== shell) return;
      const fallback = document.createElement('div');
      fallback.className = 'unavailable';
      const button = document.createElement('button');
      button.textContent = 'Retry';
      button.onclick = retry;
      if (options.symbol) {
        const link = document.createElement('a');
        link.href = 'https://www.tradingview.com/chart/?symbol=' + encodeURIComponent(options.symbol);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Open TradingView ↗';
        fallback.innerHTML = '<div class="candles" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><strong>Chart unavailable</strong><p>Check your connection or open the chart on TradingView.</p>';
        fallback.append(button,link);
      } else {
        fallback.append('Ticker feed unavailable ', button);
      }
      shell.replaceChildren(fallback);
    }
    script.onerror = unavailable;
    container.append(widget, script);
    shell.replaceChildren(container);
    setTimeout(() => {
      if (!container.querySelector('iframe')) unavailable();
    }, 10000);
    if (!navigator.onLine && container.isConnected) unavailable();
  }

  const theme = () => themeMedia.matches ? 'dark' : 'light';
  function chart(shell, symbol, range) {
    embed(shell,'advanced-chart',{
      symbol, range, theme:theme(), width:'100%', height:'100%', autosize:true,
      interval: range === '1D' ? '15' : range === '5D' ? '60' : 'D',
      timezone:'Asia/Singapore', style:'3', allow_symbol_change:false,
      details:false, hide_side_toolbar:true, hide_top_toolbar:false,
      support_host:'https://www.tradingview.com'
    });
  }

  let mapVisible = false;
  function showRegionTime(region) {
    globalIndexTitle.textContent = region.chartTitle;
    const zones = {
      us:'America/New_York', europe:'Europe/Berlin', shanghai:'Asia/Shanghai',
      shenzhen:'Asia/Shanghai', hongkong:'Asia/Hong_Kong', japan:'Asia/Tokyo', australia:'Australia/Sydney'
    };
    globalIndexSubtitle.textContent = region.label + ' · ';
    const clock = document.createElement('time');
    clock.dateTime = new Date().toISOString();
    clock.textContent = new Intl.DateTimeFormat('en-GB', {
      timeZone:zones[region.id], weekday:'short', hour:'2-digit', minute:'2-digit', timeZoneName:'short'
    }).format(new Date());
    globalIndexSubtitle.append(clock);
  }
  function mountGlobalMap(region) {
    showRegionTime(region);
    if (mapVisible) chart(stockMapShell, region.symbol, '1M');
  }

  function syncActiveRegionState() {
    Array.from(stockMapHotspots.querySelectorAll('.stock-map-hotspot')).forEach((button) => {
      button.setAttribute('aria-pressed', button.dataset.regionId === selectedRegionId);
    });

    Array.from(stockMapLegend.querySelectorAll('.stock-map-legend-item')).forEach((item) => {
      item.setAttribute('aria-pressed', item.dataset.regionId === selectedRegionId);
    });
  }

  let revealRegion;
  function selectRegion(region) {
    revealRegion?.(region);
    if (selectedRegionId === region.id) return;
    selectedRegionId = region.id;
    syncActiveRegionState();
    mountGlobalMap(region);
  }

  function renderGlobalIndexMap() {
    stockMapHotspots.replaceChildren();
    stockMapLegend.replaceChildren();

    globalIndexRegions.forEach((region) => {
      const legendItem = document.createElement('button');
      legendItem.type = 'button';
      legendItem.className = 'stock-map-legend-item';
      legendItem.dataset.regionId = region.id;
      legendItem.innerHTML = `
        <strong>${region.label}</strong>
        <span>${region.chartTitle}</span>

      `;
      legendItem.addEventListener('click', () => selectRegion(region));
      stockMapLegend.appendChild(legendItem);
    });

    const initialRegion = globalIndexRegions.find((region) => region.id === selectedRegionId) || globalIndexRegions[0];
    syncActiveRegionState();
    showRegionTime(initialRegion);
    const viewport = document.querySelector('#indexMap');
    const lazyMap = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      lazyMap.disconnect();
      loadWorldMap(viewport, stockMapHotspots, globalIndexRegions, selectRegion)
        .then(reveal => {
          revealRegion = reveal;
          syncActiveRegionState();
        })
        .catch(() => {
          viewport.textContent = 'Map unavailable. Choose an index from the list.';
        });
    }, {rootMargin:'400px'});
    lazyMap.observe(viewport);
  }


  const lookup = symbol => stockCatalog.find(stock => stock.symbol === symbol);
  function renderTickerTape() {
    document.querySelector('#count').textContent = activeSymbols.size;
    if (!activeSymbols.size) return tickerStrip.replaceChildren();
    embed(tickerStrip, 'ticker-tape', {
      symbols:[...activeSymbols].map(symbol => ({proName:symbol, title:lookup(symbol).ticker})),
      showSymbolLogo:true, displayMode:'adaptive', colorTheme:theme()
    });
  }

  function logo(stock) {
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.dataset.company = stock.ticker;
    badge.setAttribute('aria-hidden','true');
    badge.textContent = new Map([['TSM','tsmc'],['AMZN','a'],['META','∞'],['TSLA','T']]).get(stock.ticker) || stock.ticker[0];
    return badge;
  }

  function selectStock(stock) {
    status.textContent = '';
    selectedSymbol = stock?.symbol || null;
    saveWatchlistState();
    for (const button of selectorStrip.querySelectorAll('.stock-select')) {
      button.setAttribute('aria-pressed',button.dataset.symbol === selectedSymbol);
    }
    chartTitle.textContent = stock?.ticker || 'Your watchlist is empty';
    chartSubtitle.textContent = stock?.name || 'Add a symbol to view its chart.';
    const mark = document.querySelector('#chartLogo');
    mark.replaceChildren();
    rangeGroup.hidden = !stock;
    chartShell.hidden = !stock;
    if (!stock) return chartShell.replaceChildren();
    const row = selectorStrip.querySelector('[aria-pressed=true]').parentElement;
    const bounds = selectorStrip.getBoundingClientRect();
    const rect = row.getBoundingClientRect();
    if (rect.left < bounds.left || rect.right > bounds.right) {
      selectorStrip.scrollLeft += rect.left - bounds.left;
    }
    if (rect.top < bounds.top || rect.bottom > bounds.bottom) {
      selectorStrip.scrollTop += rect.top - bounds.top;
    }
    mark.append(logo(stock));
    chart(chartShell, stock.symbol, selectedRange);
  }

  function addRow(stock) {
    if (activeSymbols.has(stock.symbol)) return;
    activeSymbols.add(stock.symbol);
    const row = document.createElement('div');
    row.className = 'stock-row';
    const select = document.createElement('button');
    select.className = 'stock-select';
    select.dataset.symbol = stock.symbol;
    const label = document.createElement('span');
    const name = document.createElement('small');
    name.textContent = stock.name;
    label.append(stock.ticker,name);
    select.append(logo(stock),label);
    select.onclick = () => selectStock(stock);
    const remove = document.createElement('button');
    remove.className = 'remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label','Remove ' + stock.ticker);
    remove.onclick = () => {
      activeSymbols.delete(stock.symbol);
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      if (selectedSymbol === stock.symbol) selectStock(lookup(activeSymbols.values().next().value));
      else saveWatchlistState();
      renderTickerTape();
      (next?.firstElementChild || input).focus({preventScroll:true});
    };
    row.append(select, remove);
    selectorStrip.append(row);
  }

  form.onsubmit = event => {
    event.preventDefault();
    const stock = findStock(input.value);
    if (!stock) {
      status.textContent = 'Enter a company name or a symbol such as NASDAQ:AMD.';
      return;
    }
    if (!activeSymbols.has(stock.symbol)) {
      addRow(stock);
      renderTickerTape();
    }
    selectStock(stock);
    input.value = '';

  };

  let saved;
  try { saved = JSON.parse(localStorage.getItem(WATCHLIST_STORAGE_KEY)); } catch {}
  const symbols = Array.isArray(saved?.symbols) ? saved.symbols : defaultSymbols;
  symbols.filter(symbol => typeof symbol === 'string').map(findStock).filter(Boolean).forEach(addRow);
  const ranges = [...rangeGroup.querySelectorAll('button')];
  if (ranges.some(button => button.dataset.range === saved?.selectedRange)) selectedRange = saved.selectedRange;
  function syncRanges() {
    ranges.forEach(button => button.setAttribute('aria-pressed',button.dataset.range === selectedRange));
  }
  ranges.forEach(button => {
    button.onclick = () => {
      selectedRange = button.dataset.range;
      syncRanges();
      selectStock(lookup(selectedSymbol));
    };
  });
  syncRanges();
  selectStock(lookup(activeSymbols.has(saved?.selectedSymbol) ? saved.selectedSymbol : activeSymbols.values().next().value));
  renderTickerTape();
  renderGlobalIndexMap();
  const currentRegion = () => globalIndexRegions.find(region => region.id === selectedRegionId);
  setInterval(() => showRegionTime(currentRegion()), 30000);
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      mapVisible = true;
      mountGlobalMap(currentRegion());
    }
  }, {rootMargin:'250px'});
  observer.observe(stockMapShell);
  function reloadWidgets() {
    renderTickerTape();
    selectStock(lookup(selectedSymbol));
    mountGlobalMap(currentRegion());
  }
  themeMedia.addEventListener('change', reloadWidgets);
  window.addEventListener('online', reloadWidgets);
}

setupStockWidgets();

function setupOverview() {
  const date = new Intl.DateTimeFormat('en-US', {dateStyle:'full'});
  const clocks = [...document.querySelectorAll('[data-zone]')].map(node => ({
    node, format:new Intl.DateTimeFormat('en-GB', {timeZone:node.dataset.zone, hour:'2-digit', minute:'2-digit'})
  }));
  function tick() {
    const now = new Date();
    document.querySelector('#today').textContent = date.format(now);
    clocks.forEach(({node,format}) => { node.textContent = format.format(now); });
    setTimeout(tick, 60000 - Date.now() % 60000);
  }
  tick();

  // Decorative wireframe, drawn only when the banner changes size.
  const canvas = document.querySelector('#terrain');
  const ctx = canvas.getContext('2d');
  new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const scale = Math.min(devicePixelRatio,2);
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.scale(scale,scale);
    const start = w * (w < 760 ? .35 : .29);
    const span = w - start;
    const fade = ctx.createLinearGradient(start,0,w,0);
    fade.addColorStop(0,'#46efcf00');
    fade.addColorStop(.35,w < 760 ? '#46efcf22' : '#46efcf88');
    fade.addColorStop(.72,'#48fede');
    fade.addColorStop(1,'#4cbbff99');
    ctx.strokeStyle = ctx.fillStyle = fade;
    ctx.globalAlpha = .3;
    for (let x=start;x<w;x+=18) for(let y=10;y<h;y+=18) ctx.fillRect(x,y,1.4,1.4);
    const peak = (x,center,width) => Math.exp(-(((x-center)/width)**2));
    function point(u,v) {
      const y = .89 + v*.45 - (.37+.12*Math.sin(v*5))*peak(u,.35+v*.22,.12)
        - .72*peak(u,.72+v*.19,.15+v*.02) - .19*peak(u,.99,.07)
        + .06*Math.sin(u*24+v*9);
      return [start+u*span,y*h];
    }
    for (let row=0;row<54;row++) {
      const v=row/54;
      ctx.beginPath();
      ctx.globalAlpha=.72-v*.46;
      ctx.lineWidth=row===0?1.8:.75;
      for(let i=0;i<=240;i++) ctx.lineTo(...point(i/240,v));
      ctx.stroke();
    }
    for(let i=0;i<=96;i++) {
      ctx.beginPath();
      ctx.globalAlpha=.22;
      for(let j=0;j<=54;j++) ctx.lineTo(...point(i/96,j/54));
      ctx.stroke();
    }
    for(const u of [.33,.49,.615,.715,.86,.979]){
      const [x,y]=point(u,0);
      ctx.globalAlpha=.22;
      ctx.fillRect(x,y,1,h-y);
      ctx.beginPath();
      ctx.arc(x,y,8,0,Math.PI*2);
      ctx.fill();
      ctx.globalAlpha=1;
      ctx.beginPath();
      ctx.arc(x,y,3.4,0,Math.PI*2);
      ctx.fill();
    }
  }).observe(canvas);
}
setupOverview();

// Local scripts also work when the site is opened directly from disk.
async function loadWorldMap(viewport, overlay, regions, select) {
  await Promise.all(['assets/vendor/leaflet/dist/leaflet.js','assets/js/land.js'].map(src =>
    new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.onload = resolve;
      script.onerror = reject;
      script.src = src;
      document.head.append(script);
    })
  ));
  const L = window.L;
  const tools = document.querySelector('.map-tools');
  const plus = tools.querySelector('#mapPlus');
  const minus = tools.querySelector('#mapMinus');
  const bounds = L.latLngBounds([-58,-180],[84,180]);
  const map = L.map(viewport, {
    crs:L.CRS.EPSG4326, zoomSnap:0, zoomDelta:0.75, maxZoom:5, minZoom:-2,
    zoomControl:false, attributionControl:false, scrollWheelZoom:false,
    zoomAnimation:false, maxBounds:[[-90,-180],[90,180]], maxBoundsViscosity:1
  });
  function reset() {
    map.setMinZoom(-2);
    map.fitBounds(bounds, {padding:[8,14], animate:false});
    map.setMinZoom(map.getZoom());
  }
  reset();
  L.geoJSON(window.indexLand, {
    interactive:false, smoothFactor:0.4,
    style:{className:'map-land', weight:0.75, fillOpacity:1}
  }).addTo(map);

  // Offsets separate nearby exchanges without moving their geographic anchors.
  const offsets = {
    us:[0,-31], europe:[0,-31], japan:[9,-38], shanghai:[-32,-31],
    shenzhen:[-43,12], hongkong:[10,33], australia:[-16,31]
  };
  const points = regions.map(region => {
    const pin = document.createElement('div');
    pin.className = 'market-pin';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'stock-map-hotspot';
    button.dataset.regionId = region.id;
    button.title = region.label + ' · ' + region.chartTitle;
    button.setAttribute('aria-label',button.title);
    button.textContent = region.shortLabel;
    button.onclick = () => select(region);
    pin.append(button);
    overlay.append(pin);
    return {region,pin};
  });
  function drawPins() {
    const {x:w,y:h} = map.getSize();
    points.forEach(({region,pin}) => {
      const {x,y} = map.latLngToContainerPoint(region.location);
      pin.hidden = x < 0 || x > w || y < 0 || y > h;
      if (pin.hidden) return;
      const [dx,dy] = offsets[region.id];
      const left = Math.max(21,Math.min(w-21,x+dx))-x;
      const top = Math.max(18,Math.min(h-18,y+dy))-y;
      pin.style.transform = 'translate('+x+'px,'+y+'px)';
      pin.style.setProperty('--dx',left+'px');
      pin.style.setProperty('--dy',top+'px');
      pin.style.setProperty('--length',Math.hypot(left,top)+'px');
      pin.style.setProperty('--angle',Math.atan2(top,left)+'rad');
    });
  }
  function syncZoom() {
    minus.disabled = map.getZoom() <= map.getMinZoom();
    plus.disabled = map.getZoom() >= map.getMaxZoom();
    // Let a one-finger swipe scroll the page at world scale.
    if (minus.disabled) map.dragging.disable();
    else map.dragging.enable();
    drawPins();
  }
  map.on('move',drawPins);
  map.on('zoomend',syncZoom);
  plus.onclick = () => map.zoomIn();
  minus.onclick = () => map.zoomOut();
  tools.querySelector('#mapReset').onclick = () => {
    reset();
    syncZoom();
  };
  tools.hidden = false;
  syncZoom();
  new ResizeObserver(() => {
    map.invalidateSize({pan:false});
    reset();
    syncZoom();
  }).observe(viewport);

  return region => {
    const point = map.latLngToContainerPoint(region.location);
    const size = map.getSize();
    if (point.x < 40 || point.x > size.x-40 || point.y < 42 || point.y > size.y-42) {
      map.panTo(region.location, {animate:false});
    }
  };
}
