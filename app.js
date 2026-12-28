/* =========================================================
   SELECTOR DE TALLAS EN TARJETAS DEL CATÁLOGO
   ========================================================= */
(() => {
  const selectedCardSizes = {};

  window.selectCardSize = function (id, size) {
    selectedCardSizes[id] = size;
    renderCatalog();
  };

  renderProductCardHTML = function (p) {
    const hasFront = Boolean(p.imgFront);
    const hasBack = Boolean(p.imgBack);
    const mainSrc = p.imgFront || p.imgBack;

    const badgeHTML = p.badge
      ? `<span class="absolute top-3 left-3 z-10 px-2 py-0.5 rounded bg-obsidian/85 border border-steel font-mono text-[10px] uppercase tracking-wider text-bone">${escapeHtml(p.badge)}</span>`
      : '';

    const sideToggleHTML =
      hasFront && hasBack
        ? `<button type="button" onclick="toggleCardSide('${p.id}', this)" data-side="front"
             class="absolute bottom-3 right-3 z-10 px-2.5 py-1 rounded-md bg-obsidian/85 border border-steel hover:border-bone font-mono text-[10px] uppercase tracking-wider text-bone transition-colors">
             Ver espalda
           </button>`
        : '';

    const sizes = p.sizes || [];
    const currentSize =
      selectedCardSizes[p.id] && sizes.includes(selectedCardSizes[p.id])
        ? selectedCardSizes[p.id]
        : sizes[0] || '';
    if (currentSize) selectedCardSizes[p.id] = currentSize;

    const sizesHTML = sizes
      .map((s) => {
        const active = s === currentSize;
        return `<button type="button" onclick="selectCardSize('${p.id}', '${escapeHtml(s)}')"
          class="px-2 py-0.5 rounded border text-[10px] font-mono transition-colors ${
            active
              ? 'bg-bone text-obsidian border-bone font-bold'
              : 'border-steel text-muted hover:border-bone hover:text-bone'
          }">${escapeHtml(s)}</button>`;
      })
      .join('');

    const editBtns = isEditMode
      ? `<button type="button" onclick="openProductModal('${p.id}')" class="w-full py-2 rounded-lg border border-bone/50 bg-surface hover:bg-bone hover:text-obsidian font-mono text-[11px] font-bold uppercase transition-colors">Editar prenda</button>`
      : '';

    return `
      <article id="card-${p.id}" class="group rounded-2xl bg-card border border-steel overflow-hidden flex flex-col transition-all hover:border-bone/50">
        <div class="relative aspect-[4/5] overflow-hidden flex items-center justify-center" style="background-color:${p.bg || '#18181c'}">
          ${badgeHTML}
          ${sideToggleHTML}
          ${
            mainSrc
              ? `<img id="card-img-${p.id}" src="${mainSrc}" alt="${escapeHtml(p.name)}" class="w-full h-full object-${p.fit || 'contain'} img-layer group-hover:scale-105" />`
              : `<div class="text-center px-4 font-mono text-[11px] text-muted/60">
                   <div class="text-2xl mb-1 opacity-40">👕</div>
                   <div>${p.blank ? 'Cuadro vacío' : escapeHtml(p.code)}</div>
                 </div>`
          }
        </div>
        <div class="p-4 flex-1 flex flex-col gap-2.5">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="font-mono text-[10px] text-muted uppercase">${escapeHtml(p.code || 'SIN SKU')}</span>
              <h3 class="font-display font-bold text-sm uppercase text-bone leading-tight">${escapeHtml(p.name || 'Sin título')}</h3>
            </div>
            <span class="font-mono text-sm font-bold text-bone shrink-0">$${Number(p.price || 0).toLocaleString('es-MX')}</span>
          </div>
          ${p.description ? `<p class="text-xs text-muted line-clamp-2">${escapeHtml(p.description)}</p>` : ''}
          <div class="flex flex-wrap gap-1 mt-auto pt-1">${sizesHTML}</div>
          <div class="pt-2 flex flex-col gap-2">
            <button type="button" onclick="orderProductWhatsApp('${p.id}')" class="w-full py-2.5 rounded-lg bg-bone text-obsidian font-mono text-[11px] font-bold uppercase tracking-wider hover:bg-white transition-colors">
              Pedir por WhatsApp
            </button>
            ${editBtns}
          </div>
        </div>
      </article>
    `;
  };

  orderProductWhatsApp = function (id) {
    const p = state.products.find((item) => item.id === id);
    if (!p) return;
    const chosenSize = selectedCardSizes[id] || (p.sizes || [])[0] || 'Por confirmar';
    const text = `Hola ${state.settings.brand}, me interesa esta prenda:\n• Prenda: ${p.name}\n• SKU: ${p.code}\n• Talla elegida: ${chosenSize}\n• Precio: $${p.price} MXN\n¿Tienes disponibilidad?`;
    openWhatsApp(text);
  };

  orderProductInstagram = orderProductWhatsApp;
})();
