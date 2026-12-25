/* Runs before the first paint, so that a chosen theme never flashes in the usual colours. The rest is in themes.js. */
try { document.documentElement.dataset.theme = localStorage.getItem('slantlight theme') || 'glasshouse'; } catch { /* storage is blocked: the usual colours */ }
if (matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.dataset.sky = 'dusk';
