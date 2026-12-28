/* =========================================================
   POUBXSHIRT — Lógica principal (Catálogo + Estudio + Admin)
   ========================================================= */

const STORAGE_KEY = 'poubxshirt_state_v3';
const DEFAULT_WHATSAPP = '529932183572';
const DEFAULT_IG_USER = 'poubxshirt';
const DEFAULT_IG_URL = 'https://www.instagram.com/poubxshirt?dmpr=MXN5OHhoNXFmN2o2ZA==';
const ALL_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const EMPTY_IMG_SRC = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

// URLs conectadas a tu Edge Function de Supabase (lectura pública + escritura y subida con X-Admin-Key)
const REMOTE_STATE_URL = 'https://ealcmucfgxehtolodjdd.supabase.co/functions/v1/rapid-processor';
const REMOTE_WRITE_URL = 'https://ealcmucfgxehtolodjdd.supabase.co/functions/v1/rapid-processor';

const SHIRT_COLORS = [
  { name: 'Obsidiana', hex: '#0b0b0e' },
  { name: 'Carbón', hex: '#232329' },
  { name: 'Hueso', hex: '#e6e4de' },
  { name: 'Blanco Puro', hex: '#f5f5f5' },
  { name: 'Gris Lavado', hex: '#4b4b54' },
  { name: 'Oliva Oscuro', hex: '#2b3328' },
  { name: 'Vino', hex: '#3d151d' },
];

const DEFAULT_PRODUCTS = [
  {
    id: 'prod-1',
    name: 'POUB Heavyweight Core Tee',
    code: 'PO-001',
    category: 'Originals',
    price: 499,
    badge: 'DROP 01',
    description: 'Algodón 240g corte oversize con cuello grueso.',
    sizes: ['S', 'M', 'L', 'XL'],
    imgFront: '',
    imgBack: '',
    fit: 'contain',
    bg: '#18181c',
    blank: false,
  },
  {
    id: 'prod-2',
    name: 'Shadow Graphic Boxy',
    code: 'PO-002',
    category: 'Originals',
    price: 549,
    badge: '240G',
    description: 'Serigrafía frontal y espalda en alto contraste.',
    sizes: ['M', 'L', 'XL'],
    imgFront: '',
    imgBack: '',
    fit: 'contain',
    bg: '#18181c',
    blank: false,
  },
  {
    id: 'prod-3',
    name: 'Acid Wash 1-of-1',
    code: 'PC-001',
    category: 'Custom',
    price: 699,
    badge: '1 OF 1',
    description: 'Lavado en ácido artesanal. Pieza única irrepetible.',
    sizes: ['L', 'XL'],
    imgFront: '',
    imgBack: '',
    fit: 'contain',
    bg: '#18181c',
    blank: false,
  },
  {
    id: 'prod-4',
    name: 'Distressed Archive Custom',
    code: 'PC-002',
    category: 'Custom',
    price: 749,
    badge: 'LIMITED',
    description: 'Intervenida a mano con desgaste sutil en bastilla.',
    sizes: ['M', 'L'],
    imgFront: '',
    imgBack: '',
    fit: 'contain',
    bg: '#18181c',
    blank: false,
  },
];

let state = loadState();
let filterCategory = 'Todos';
let searchQuery = '';
let sortMode = 'order';
let isAdmin = false;
let isEditMode = false;
let showEmptyInPreview = false;
let currentBannerTarget = null;
let modalFrontData = '';
let modalBackData = '';
let modalSelectedSizes = ['S', 'M', 'L', 'XL'];
let adminSessionKey =
  sessionStorage.getItem('poub_admin_key') ||
  localStorage.getItem('poub_admin_key') ||
  '';
let remoteSaveTimer = null;

// Estado del Estudio Interactivo
let studio = {
  side: 'front',
  fit: 'Oversize 240g',
  color: SHIRT_COLORS[0],
  layers: { front: [], back: [] },
  selectedId: null,
};

let dragState = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        settings: {
          brand: 'POUBXSHIRT',
          whatsapp: DEFAULT_WHATSAPP,
          instagram: DEFAULT_IG_USER,
          ...(parsed.settings || {}),
        },
        hero: {
          logoData: '',
          logoInvert: true,
          logoSize: 340,
          bgData: '',
          bannerOriginals: '',
          bannerCustom: '',
          ...(parsed.hero || {}),
        },
        products: Array.isArray(parsed.products) ? parsed.products : [...DEFAULT_PRODUCTS],
        designs: Array.isArray(parsed.designs) ? parsed.designs : [],
      };
    }
  } catch (e) {
    console.warn('Error cargando estado local:', e);
  }
  return {
    settings: { brand: 'POUBXSHIRT', whatsapp: DEFAULT_WHATSAPP, instagram: DEFAULT_IG_USER },
    hero: { logoData: '', logoInvert: true, logoSize: 340, bgData: '', bannerOriginals: '', bannerCustom: '' },
    products: [...DEFAULT_PRODUCTS],
    designs: [],
  };
}

function containsBase64Images(publicPayload) {
  const isBase64 = (val) => typeof val === 'string' && val.startsWith('data:image/') && val !== EMPTY_IMG_SRC;
  const heroHasBase64 =
    isBase64(publicPayload.hero?.logoData) ||
    isBase64(publicPayload.hero?.bgData) ||
    isBase64(publicPayload.hero?.bannerOriginals) ||
    isBase64(publicPayload.hero?.bannerCustom);
  const prodHasBase64 = (publicPayload.products || []).some(
    (p) => isBase64(p.imgFront) || isBase64(p.imgBack)
  );
  return heroHasBase64 || prodHasBase64;
}

async function loadRemoteState() {
  if (!REMOTE_STATE_URL) return null;
  try {
    const res = await fetch(REMOTE_STATE_URL, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !Array.isArray(data.products)) return null;

    // Si la tabla en Supabase todavía tiene el registro inicial vacío, no borra el catálogo local
    const isUninitialized =
      data.products.length === 0 &&
      Object.keys(data.settings || {}).length === 0 &&
      Object.keys(data.hero || {}).length === 0;
    if (isUninitialized) return null;

    return {
      settings: {
        brand: 'POUBXSHIRT',
        whatsapp: DEFAULT_WHATSAPP,
        instagram: DEFAULT_IG_USER,
        ...(data.settings || {}),
      },
      hero: {
        logoData: '',
        logoInvert: true,
        logoSize: 340,
        bgData: '',
        bannerOriginals: '',
        bannerCustom: '',
        ...(data.hero || {}),
      },
      products: data.products,
      // designs nunca se carga ni se expone desde un JSON público
      designs: Array.isArray(state.designs) ? state.designs : [],
    };
  } catch (e) {
    console.warn('Sin conexión al estado remoto, usando localStorage:', e);
    return null;
  }
}

async function saveRemoteState(nextState) {
  if (!REMOTE_WRITE_URL) {
    showToast('Guardado solo en este navegador (falta REMOTE_WRITE_URL para publicar a todos).', 'error');
    return false;
  }

  // Solo enviamos catálogo, portada y ajustes públicos; NUNCA designs (datos de clientes)
  const publicPayload = {
    settings: nextState.settings,
    hero: nextState.hero,
    products: nextState.products,
  };

  if (containsBase64Images(publicPayload)) {
    showToast('Aviso: hay imágenes en base64; vuelve a subirlas para guardarlas como URL en Storage.', 'error');
  }

  try {
    const res = await fetch(REMOTE_WRITE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // La validación real de permisos ocurre en la Edge Function de Supabase
        'X-Admin-Key': adminSessionKey || '',
      },
      body: JSON.stringify(publicPayload),
    });

    if (!res.ok) {
      showToast('Guardado localmente, pero falló la publicación remota (revisa ADMIN_KEY o JWT en Supabase).', 'error');
      return false;
    }

    showToast('Cambios publicados para todos los dispositivos.');
    return true;
  } catch (e) {
    console.warn('Error guardando estado remoto:', e);
    showToast('Sin conexión al servidor: cambios guardados solo en este navegador.', 'error');
    return false;
  }
}

async function uploadAdminImage(file) {
  if (!REMOTE_WRITE_URL) {
    showToast('Falta configurar REMOTE_WRITE_URL para subir imágenes.', 'error');
    return null;
  }

  showToast('Subiendo imagen...');
  const formData = new FormData();
  formData.append('file', file);

  try {
    const res = await fetch(REMOTE_WRITE_URL, {
      method: 'POST',
      headers: {
        'X-Admin-Key': adminSessionKey || '',
      },
      body: formData,
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data?.url) throw new Error('Respuesta sin URL');

    showToast('Imagen subida a la nube.');
    return data.url;
  } catch (e) {
    console.warn('Fallo subida a Storage:', e);
    showToast('No se pudo subir la imagen (revisa el bucket "catalog" y ADMIN_KEY en Supabase).', 'error');
    return null;
  }
}

function saveState(syncRemote = true) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    showToast('Espacio local lleno; usa URLs de imagen en lugar de archivos pesados.', 'error');
  }

  if (syncRemote && isAdmin) {
    clearTimeout(remoteSaveTimer);
    remoteSaveTimer = setTimeout(() => {
      saveRemoteState(state);
    }, 450);
  }
}

/* =========================================================
   WHATSAPP (ENVÍO DE PEDIDOS) + INSTAGRAM (PERFIL)
   ========================================================= */
function getInstagramUser() {
  return (state.settings.instagram || DEFAULT_IG_USER).replace(/^@/, '').trim() || DEFAULT_IG_USER;
}

function getWhatsAppNumber() {
  return cleanPhone(state.settings.whatsapp) || DEFAULT_WHATSAPP;
}

function getWhatsAppUrl(messageText) {
  return `https://wa.me/${getWhatsAppNumber()}?text=${encodeURIComponent(messageText)}`;
}

function openWhatsApp(messageText) {
  const waUrl = getWhatsAppUrl(messageText);
  window.open(waUrl, '_blank', 'noopener,noreferrer');
}

function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => false);
  }
  return Promise.resolve(false);
}

/* =========================================================
   INICIALIZACIÓN Y MODALES GLOBALES
   ========================================================= */
document.addEventListener('DOMContentLoaded', async () => {
  initMarquee();
  initStudioSwatches();
  initModalDismissHandlers();

  // 1. Pintar de inmediato con caché local (loadState)
  applySettingsToDOM();
  applyHeroVisuals();
  renderCatalog();
  renderStudioLayers();

  if (adminSessionKey && (sessionStorage.getItem('poub_admin') === '1' || localStorage.getItem('poub_admin_remember') === '1')) {
    activateAdminSession(false);
  }

  if (window.location.hash === '#admin' && !isAdmin) {
    openAdminLoginModal();
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      isAdmin ? lockAdminSession() : openAdminLoginModal();
    } else if (e.key === 'Escape') {
      closeAllModals();
    }
  });

  // 2. Consultar estado remoto compartido y refrescar interfaz si existe
  const remote = await loadRemoteState();
  if (remote) {
    state = {
      ...remote,
      designs: state.designs, // Preserva historial local sin sobreescribirlo
    };
    saveState(false); // Actualiza caché local sin re-enviar al servidor
    applySettingsToDOM();
    applyHeroVisuals();
    renderCatalog();
  }
});

function initModalDismissHandlers() {
  const modalIds = ['admin-login-modal', 'bulk-modal', 'product-modal', 'inbox-modal', 'settings-modal'];
  modalIds.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', (e) => {
      if (e.target === el) el.classList.add('hidden');
    });
  });
}

function closeAllModals() {
  ['admin-login-modal', 'bulk-modal', 'product-modal', 'inbox-modal', 'settings-modal'].forEach((id) => {
    document.getElementById(id)?.classList.add('hidden');
  });
}

function initMarquee() {
  const items = [
    'POUBXSHIRT',
    'HEAVYWEIGHT 240G',
    'ORIGINALS & CUSTOM',
    'CREA TU DISEÑO',
    'ENVÍOS A TODO MÉXICO',
    '1 OF 1 EDITIONS',
  ];
  const chunk = items.map((t) => `<span class="mx-6">${t}</span><span class="text-steel">•</span>`).join('');
  const track = document.getElementById('marquee-track');
  if (track) track.innerHTML = chunk + chunk + chunk;
}

function toggleMobileMenu() {
  document.getElementById('mobile-menu')?.classList.toggle('hidden');
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  const border = type === 'error' ? 'border-red-500/60 text-red-200' : 'border-bone/40 text-bone';
  el.className = `pointer-events-auto px-4 py-3 rounded-xl bg-surface/95 backdrop-blur border ${border} font-mono text-xs shadow-2xl modal-panel`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

/* =========================================================
   CATÁLOGO: FILTROS, BÚSQUEDA Y RENDER
   ========================================================= */
function setCatalogFilter(cat) {
  filterCategory = cat;
  renderCatalog();
}

function handleSearchInput(val) {
  searchQuery = val.trim().toLowerCase();
  renderCatalog();
}

function setSortFilter(val) {
  sortMode = val;
  renderCatalog();
}

function renderCatalog() {
  document.querySelectorAll('.cat-filter-btn').forEach((btn) => {
    const active = btn.dataset.cat === filterCategory;
    btn.className = `cat-filter-btn px-4 py-2 rounded-lg font-mono text-xs uppercase tracking-wider border transition-all ${
      active ? 'bg-bone text-obsidian border-bone font-bold' : 'bg-surface text-muted border-steel hover:border-bone hover:text-bone'
    }`;
  });

  const secOrig = document.getElementById('originals');
  const secCust = document.getElementById('custom');
  if (secOrig) secOrig.classList.toggle('hidden', filterCategory === 'Custom');
  if (secCust) secCust.classList.toggle('hidden', filterCategory === 'Originals');

  renderSectionGrid('Originals', 'grid-originals', 'count-originals');
  renderSectionGrid('Custom', 'grid-custom', 'count-custom');
  updateAdminCounters();
}

function renderSectionGrid(category, gridId, countId) {
  const grid = document.getElementById(gridId);
  const countEl = document.getElementById(countId);
  if (!grid) return;

  let list = state.products.filter((p) => p.category === category);
  if (!isEditMode && !showEmptyInPreview) {
    list = list.filter((p) => !p.blank);
  }
  if (searchQuery) {
    list = list.filter((p) =>
      `${p.name} ${p.code} ${p.badge} ${p.description}`.toLowerCase().includes(searchQuery)
    );
  }
  if (sortMode === 'price-asc') list = [...list].sort((a, b) => (a.price || 0) - (b.price || 0));
  if (sortMode === 'price-desc') list = [...list].sort((a, b) => (b.price || 0) - (a.price || 0));

  if (countEl) countEl.textContent = `${list.length} ${list.length === 1 ? 'modelo' : 'modelos'}`;

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full py-12 text-center rounded-2xl border border-dashed border-steel font-mono text-xs text-muted">No hay prendas para mostrar en esta sección.</div>`;
    return;
  }

  grid.innerHTML = list.map((p) => renderProductCardHTML(p)).join('');
}

function renderProductCardHTML(p) {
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

  const sizesHTML = (p.sizes || [])
    .map((s) => `<span class="px-1.5 py-0.5 rounded border border-steel text-[10px] font-mono text-muted">${escapeHtml(s)}</span>`)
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
}

function toggleCardSide(id, btn) {
  const p = state.products.find((item) => item.id === id);
  const img = document.getElementById(`card-img-${id}`);
  if (!p || !img || !p.imgFront || !p.imgBack) return;

  const showingBack = btn.dataset.side === 'back';
  img.src = showingBack ? p.imgFront : p.imgBack;
  btn.dataset.side = showingBack ? 'front' : 'back';
  btn.textContent = showingBack ? 'Ver espalda' : 'Ver frente';
}

function orderProductWhatsApp(id) {
  const p = state.products.find((item) => item.id === id);
  if (!p) return;
  const text = `Hola ${state.settings.brand}, me interesa esta prenda:\n• Prenda: ${p.name}\n• SKU: ${p.code}\n• Precio: $${p.price} MXN\n• Tallas disponibles: ${(p.sizes || []).join(', ')}\n¿Tienes disponibilidad?`;
  openWhatsApp(text);
}

// Alias de compatibilidad por si algún botón en HTML todavía llama al nombre anterior
function orderProductInstagram(id) {
  orderProductWhatsApp(id);
}

/* =========================================================
   ESTUDIO INTERACTIVO (CAPAS, DRAG, PNG, WHATSAPP)
   ========================================================= */
function initStudioSwatches() {
  const wrap = document.getElementById('studio-color-swatches');
  if (!wrap) return;
  wrap.innerHTML = SHIRT_COLORS.map(
    (c, idx) => `
      <button type="button" onclick="setStudioColor(${idx})" title="${c.name}" aria-label="Color ${c.name}"
        class="w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${idx === 0 ? 'border-bone scale-110' : 'border-steel'}"
        style="background-color:${c.hex}" data-swatch-idx="${idx}">
      </button>`
  ).join('');
}

function setStudioColor(idx) {
  studio.color = SHIRT_COLORS[idx] || SHIRT_COLORS[0];
  document.getElementById('shirt-body-path')?.setAttribute('fill', studio.color.hex);
  const nameEl = document.getElementById('studio-color-name');
  if (nameEl) nameEl.textContent = studio.color.name;
  document.querySelectorAll('[data-swatch-idx]').forEach((btn) => {
    const active = Number(btn.dataset.swatchIdx) === idx;
    btn.classList.toggle('border-bone', active);
    btn.classList.toggle('scale-110', active);
    btn.classList.toggle('border-steel', !active);
  });
}

function switchStudioSide(side) {
  studio.side = side;
  studio.selectedId = null;
  const isFront = side === 'front';
  document.getElementById('studio-side-front').className = `px-4 py-1.5 rounded-md transition-colors ${isFront ? 'bg-bone text-obsidian font-bold' : 'text-muted hover:text-bone'}`;
  document.getElementById('studio-side-back').className = `px-4 py-1.5 rounded-md transition-colors ${!isFront ? 'bg-bone text-obsidian font-bold' : 'text-muted hover:text-bone'}`;
  document.getElementById('shirt-collar-front')?.classList.toggle('hidden', !isFront);
  document.getElementById('shirt-collar-back')?.classList.toggle('hidden', isFront);
  document.getElementById('studio-side-label').textContent = isFront ? 'FRENTE' : 'ESPALDA';
  updateStudioBadge();
  renderStudioLayers();
}

function setStudioFit(fit) {
  studio.fit = fit;
  updateStudioBadge();
}

function updateStudioBadge() {
  const badge = document.getElementById('studio-stage-badge');
  if (badge) badge.textContent = `${studio.side === 'front' ? 'FRENTE' : 'ESPALDA'} · ${studio.fit.toUpperCase()}`;
}

function switchStudioPanel(tab) {
  const isLayers = tab === 'layers';
  document.getElementById('studio-panel-layers')?.classList.toggle('hidden', !isLayers);
  document.getElementById('studio-send-form')?.classList.toggle('hidden', isLayers);
  document.getElementById('studio-tab-layers').className = `py-3.5 px-3 border-b-2 transition-colors ${isLayers ? 'border-bone text-bone font-bold' : 'border-transparent text-muted hover:text-bone'}`;
  document.getElementById('studio-tab-send').className = `py-3.5 px-3 border-b-2 transition-colors ${!isLayers ? 'border-bone text-bone font-bold' : 'border-transparent text-muted hover:text-bone'}`;
}

function handleStudioDragOver(e, el) {
  e.preventDefault();
  el.classList.add('drop-active');
}

function handleStudioDragLeave(e, el) {
  el.classList.remove('drop-active');
}

function handleStudioDrop(e, el) {
  e.preventDefault();
  el.classList.remove('drop-active');
  const files = Array.from(e.dataTransfer?.files || []).filter((f) => f.type.startsWith('image/'));
  files.forEach(addStudioImageFile);
}

function handleStudioImageUpload(e) {
  const files = Array.from(e.target.files || []);
  files.forEach(addStudioImageFile);
  e.target.value = '';
}

function addStudioImageFile(file) {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const layer = {
      id: `lyr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'image',
      name: file.name,
      src: ev.target.result,
      x: 50,
      y: 45,
      scale: 55,
      rotation: 0,
      opacity: 100,
      blendMode: 'normal',
      removeBg: false,
    };
    studio.layers[studio.side].push(layer);
    studio.selectedId = layer.id;
    renderStudioLayers();
    showToast('Imagen añadida al lienzo.');
  };
  reader.readAsDataURL(file);
}

function addStudioTextLayer() {
  const input = document.getElementById('studio-text-input');
  const text = (input?.value || '').trim();
  if (!text) return showToast('Escribe un texto primero.', 'error');
  const layer = {
    id: `txt-${Date.now()}`,
    type: 'text',
    name: text,
    text,
    font: document.getElementById('studio-text-font').value,
    fontSize: Number(document.getElementById('studio-text-size').value),
    color: document.getElementById('studio-text-color').value,
    x: 50,
    y: 45,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blendMode: 'normal',
    removeBg: false,
  };
  studio.layers[studio.side].push(layer);
  studio.selectedId = layer.id;
  input.value = '';
  renderStudioLayers();
}

function getSelectedLayer() {
  return studio.layers[studio.side].find((l) => l.id === studio.selectedId) || null;
}

function renderStudioLayers() {
  const container = document.getElementById('studio-layers-container');
  const listEl = document.getElementById('studio-layers-list');
  const countEl = document.getElementById('studio-layers-count');
  const layers = studio.layers[studio.side];

  if (countEl) countEl.textContent = `${layers.length} ${layers.length === 1 ? 'capa' : 'capas'}`;

  if (container) {
    container.innerHTML = '';
    layers.forEach((l) => {
      const node = document.createElement('div');
      const selected = l.id === studio.selectedId;
      node.dataset.layerId = l.id;
      node.className = `absolute cursor-move ${selected ? 'studio-layer-selected' : ''}`;
      node.style.left = `${l.x}%`;
      node.style.top = `${l.y}%`;
      node.style.transform = `translate(-50%, -50%) rotate(${l.rotation}deg)`;
      node.style.opacity = `${l.opacity / 100}`;
      node.style.mixBlendMode = l.removeBg ? 'multiply' : l.blendMode;
      node.style.width = l.type === 'image' ? `${l.scale}%` : 'auto';

      if (l.type === 'image') {
        const img = document.createElement('img');
        img.src = l.src;
        img.alt = l.name;
        img.draggable = false;
        img.className = 'w-full h-auto pointer-events-none select-none';
        node.appendChild(img);
      } else {
        const span = document.createElement('div');
        span.textContent = l.text;
        span.style.fontFamily = l.font;
        span.style.fontSize = `${(l.fontSize * l.scale) / 100}px`;
        span.style.color = l.color;
        span.className = 'font-bold whitespace-nowrap pointer-events-none select-none px-1';
        node.appendChild(span);
      }

      node.addEventListener('pointerdown', (e) => startLayerDrag(e, l.id));
      container.appendChild(node);
    });
  }

  if (listEl) {
    if (!layers.length) {
      listEl.innerHTML = `<div class="p-3 rounded-lg bg-surface border border-dashed border-steel font-mono text-[11px] text-muted text-center">Sin capas en este lado</div>`;
    } else {
      listEl.innerHTML = layers
        .map(
          (l) => `
          <div onclick="selectStudioLayer('${l.id}')" class="flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer font-mono text-xs ${
            l.id === studio.selectedId ? 'border-bone bg-obsidian text-bone' : 'border-steel bg-surface text-muted hover:text-bone'
          }">
            <span class="truncate">${l.type === 'image' ? '🖼️' : '🔤'} ${escapeHtml(l.name)}</span>
            <button type="button" onclick="event.stopPropagation(); deleteStudioLayer('${l.id}')" class="text-red-400 hover:text-red-300 px-1.5" aria-label="Eliminar capa">✕</button>
          </div>`
        )
        .join('');
    }
  }

  syncSelectedLayerControls();
}

function selectStudioLayer(id) {
  studio.selectedId = id;
  renderStudioLayers();
}

function deleteStudioLayer(id) {
  studio.layers[studio.side] = studio.layers[studio.side].filter((l) => l.id !== id);
  if (studio.selectedId === id) studio.selectedId = null;
  renderStudioLayers();
}

function clearStudioCurrentSide() {
  studio.layers[studio.side] = [];
  studio.selectedId = null;
  renderStudioLayers();
  showToast('Lado limpiado.');
}

function syncSelectedLayerControls() {
  const box = document.getElementById('studio-layer-controls');
  const l = getSelectedLayer();
  if (!box) return;
  box.classList.toggle('hidden', !l);
  if (!l) return;

  document.getElementById('ctrl-scale').value = l.scale;
  document.getElementById('ctrl-scale-val').textContent = `${l.scale}%`;
  document.getElementById('ctrl-rot').value = l.rotation;
  document.getElementById('ctrl-rot-val').textContent = `${l.rotation}°`;
  document.getElementById('ctrl-opacity').value = l.opacity;
  document.getElementById('ctrl-opacity-val').textContent = `${l.opacity}%`;
  document.getElementById('ctrl-blend').value = l.blendMode;
  document.getElementById('ctrl-remove-bg').textContent = l.removeBg ? 'Fondo blanco: OFF' : 'Quitar fondo blanco';
}

function updateSelectedLayerProp(prop, val) {
  const l = getSelectedLayer();
  if (!l) return;
  l[prop] = prop === 'blendMode' ? val : Number(val);
  renderStudioLayers();
}

function toggleLayerRemoveBg() {
  const l = getSelectedLayer();
  if (!l) return;
  l.removeBg = !l.removeBg;
  renderStudioLayers();
}

function duplicateSelectedLayer() {
  const l = getSelectedLayer();
  if (!l) return;
  const copy = { ...l, id: `copy-${Date.now()}`, x: Math.min(90, l.x + 6), y: Math.min(90, l.y + 6) };
  studio.layers[studio.side].push(copy);
  studio.selectedId = copy.id;
  renderStudioLayers();
}

function resetSelectedLayerPosition() {
  const l = getSelectedLayer();
  if (!l) return;
  l.x = 50;
  l.y = 45;
  l.rotation = 0;
  renderStudioLayers();
}

function snapSelectedLayer(preset) {
  const l = getSelectedLayer();
  if (!l) return;
  if (preset === 'center') { l.x = 50; l.y = 45; l.scale = 55; }
  if (preset === 'chest-left') { l.x = 70; l.y = 22; l.scale = 30; }
  if (preset === 'chest-right') { l.x = 30; l.y = 22; l.scale = 30; }
  if (preset === 'big-center') { l.x = 50; l.y = 48; l.scale = 90; }
  renderStudioLayers();
}

function startLayerDrag(e, id) {
  e.preventDefault();
  const changedSelection = studio.selectedId !== id;
  studio.selectedId = id;
  if (changedSelection) renderStudioLayers();

  const zone = document.getElementById('studio-print-zone');
  const node = document.querySelector(`[data-layer-id="${id}"]`);
  const l = getSelectedLayer();
  if (!zone || !node || !l) return;

  const rect = zone.getBoundingClientRect();
  dragState = { id, startX: e.clientX, startY: e.clientY, origX: l.x, origY: l.y, rect };

  const onMove = (ev) => {
    if (!dragState) return;
    const dx = ((ev.clientX - dragState.startX) / dragState.rect.width) * 100;
    const dy = ((ev.clientY - dragState.startY) / dragState.rect.height) * 100;
    l.x = Math.max(5, Math.min(95, dragState.origX + dx));
    l.y = Math.max(5, Math.min(95, dragState.origY + dy));
    node.style.left = `${l.x}%`;
    node.style.top = `${l.y}%`;
  };

  const onUp = () => {
    dragState = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
}

function mapBlendModeToCanvas(layer) {
  if (layer.removeBg) return 'multiply';
  if (layer.blendMode === 'screen') return 'screen';
  if (layer.blendMode === 'multiply') return 'multiply';
  return 'source-over';
}

async function exportStudioSidePNG(side) {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 1120;
  const ctx = canvas.getContext('2d');

  // Fondo
  ctx.fillStyle = '#08080a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Clonar el SVG y dejar únicamente el cuello del lado a exportar
  const svgEl = document.getElementById('studio-shirt-svg');
  const svgClone = svgEl.cloneNode(true);
  const collarFront = svgClone.querySelector('#shirt-collar-front');
  const collarBack = svgClone.querySelector('#shirt-collar-back');
  if (side === 'front') {
    collarFront?.classList.remove('hidden');
    collarBack?.remove();
  } else {
    collarBack?.classList.remove('hidden');
    collarFront?.remove();
  }

  const svgData = new XMLSerializer().serializeToString(svgClone);
  const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, 1000, 1120);
      URL.revokeObjectURL(svgUrl);
      resolve();
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      resolve();
    };
    img.src = svgUrl;
  });

  // Zona de impresión (29%, 23%, 42%, 56%)
  const zx = 1000 * 0.29;
  const zy = 1120 * 0.23;
  const zw = 1000 * 0.42;
  const zh = 1120 * 0.56;

  for (const l of studio.layers[side]) {
    ctx.save();
    ctx.globalAlpha = l.opacity / 100;
    ctx.globalCompositeOperation = mapBlendModeToCanvas(l);
    ctx.translate(zx + (zw * l.x) / 100, zy + (zh * l.y) / 100);
    ctx.rotate((l.rotation * Math.PI) / 180);

    if (l.type === 'image') {
      await new Promise((resolve) => {
        const im = new Image();
        im.onload = () => {
          const w = (zw * l.scale) / 100;
          const ratio = im.width ? im.height / im.width : 1;
          const h = ratio * w;
          ctx.drawImage(im, -w / 2, -h / 2, w, h);
          resolve();
        };
        im.onerror = () => resolve();
        im.src = l.src;
      });
    } else {
      const px = ((l.fontSize * l.scale) / 100) * 2.2;
      ctx.font = `700 ${px}px ${l.font}`;
      ctx.fillStyle = l.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(l.text, 0, 0);
    }
    ctx.restore();
  }

  const label = side === 'front' ? 'frente' : 'espalda';
  const link = document.createElement('a');
  link.download = `POUBXSHIRT-${label}-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

async function downloadStudioPreview() {
  await exportStudioSidePNG(studio.side);
  showToast('Vista previa PNG descargada. Adjúntala en el chat de WhatsApp.');
}

function buildStudioSummaryText() {
  const name = document.getElementById('dsg-name')?.value.trim() || 'Cliente';
  const contact = document.getElementById('dsg-contact')?.value.trim() || 'No especificado';
  const size = document.getElementById('dsg-size')?.value || 'L';
  const qty = document.getElementById('dsg-qty')?.value || '1';
  const notes = document.getElementById('dsg-notes')?.value.trim() || 'Ninguna';

  const frontInfo = studio.layers.front.map((l) => (l.type === 'text' ? `Texto "${l.text}"` : `Imagen (${l.name})`)).join(', ') || 'Sin capas';
  const backInfo = studio.layers.back.map((l) => (l.type === 'text' ? `Texto "${l.text}"` : `Imagen (${l.name})`)).join(', ') || 'Sin capas';

  return `Hola ${state.settings.brand}, hice mi diseño en el estudio:\n• Nombre: ${name}\n• Contacto: ${contact}\n• Corte: ${studio.fit}\n• Color: ${studio.color.name}\n• Talla: ${size} | Cantidad: ${qty}\n• Frente: ${frontInfo}\n• Espalda: ${backInfo}\n• Notas: ${notes}\n\n(Te adjunto la imagen PNG descargada aquí en WhatsApp)`;
}

async function submitCustomDesign(e) {
  e.preventDefault();
  const summary = buildStudioSummaryText();
  const waUrl = getWhatsAppUrl(summary);

  // Abrir ventana de forma síncrona para evitar bloqueos de popup en celular
  const waWin = window.open('about:blank', '_blank');

  state.designs.unshift({
    id: `dsg-${Date.now()}`,
    date: new Date().toLocaleString('es-MX'),
    name: document.getElementById('dsg-name').value.trim(),
    contact: document.getElementById('dsg-contact').value.trim(),
    summary,
  });

  // Guardar solo en localStorage; nunca subir datos de clientes al estado remoto público
  saveState(false);
  updateAdminCounters();

  const hasFront = studio.layers.front.length > 0;
  const hasBack = studio.layers.back.length > 0;

  if (hasFront && hasBack) {
    await exportStudioSidePNG('front');
    await exportStudioSidePNG('back');
  } else if (hasFront) {
    await exportStudioSidePNG('front');
  } else if (hasBack) {
    await exportStudioSidePNG('back');
  } else {
    await exportStudioSidePNG(studio.side);
  }

  showToast('PNG descargado. Adjúntalo en el chat de WhatsApp que se abrió.');

  if (waWin) {
    waWin.location.href = waUrl;
  } else {
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }
}

function sendStudioSummaryWhatsApp() {
  openWhatsApp(buildStudioSummaryText());
}

// Alias de compatibilidad si index.html todavía llama sendStudioSummaryIG()
function sendStudioSummaryIG() {
  sendStudioSummaryWhatsApp();
}

async function copyStudioSummaryIG() {
  const copied = await copyTextToClipboard(buildStudioSummaryText());
  if (copied) {
    showToast('Resumen copiado al portapapeles.');
  } else {
    showToast('No se pudo copiar automáticamente.', 'error');
  }
}

/* =========================================================
   ADMIN: ACCESO, PRODUCTOS, CUADROS, HERO Y AJUSTES
   ========================================================= */
function openAdminLoginModal() {
  document.getElementById('admin-login-error')?.classList.add('hidden');
  document.getElementById('admin-login-modal')?.classList.remove('hidden');
  setTimeout(() => document.getElementById('admin-code-input')?.focus(), 50);
}

function closeAdminLoginModal() {
  document.getElementById('admin-login-modal')?.classList.add('hidden');
}

function toggleAdminCodeVisibility() {
  const input = document.getElementById('admin-code-input');
  const isPass = input.type === 'password';
  input.type = isPass ? 'text' : 'password';
  document.getElementById('eye-icon-show').classList.toggle('hidden', isPass);
  document.getElementById('eye-icon-hide').classList.toggle('hidden', !isPass);
}

function handleAdminCodeSubmit(e) {
  e.preventDefault();
  const code = document.getElementById('admin-code-input').value.trim();
  const err = document.getElementById('admin-login-error');
  if (code !== ADMIN_CODE) {
    err.textContent = 'Código incorrecto.';
    err.classList.remove('hidden');
    return;
  }
  const remember = document.getElementById('admin-remember-checkbox').checked;
  adminSessionKey = code;
  sessionStorage.setItem('poub_admin', '1');
  sessionStorage.setItem('poub_admin_key', code);
  if (remember) {
    localStorage.setItem('poub_admin_remember', '1');
    localStorage.setItem('poub_admin_key', code);
  }
  document.getElementById('admin-code-input').value = '';
  closeAdminLoginModal();
  activateAdminSession(true);
}

function activateAdminSession(notify = true) {
  isAdmin = true;
  isEditMode = true;
  document.getElementById('admin-top-bar')?.classList.remove('hidden');
  syncEditModeUI();
  renderCatalog();
  if (notify) showToast('Modo administrador activado.');
}

function lockAdminSession() {
  isAdmin = false;
  isEditMode = false;
  adminSessionKey = '';
  sessionStorage.removeItem('poub_admin');
  sessionStorage.removeItem('poub_admin_key');
  localStorage.removeItem('poub_admin_remember');
  localStorage.removeItem('poub_admin_key');
  document.getElementById('admin-top-bar')?.classList.add('hidden');
  syncEditModeUI();
  renderCatalog();
  showToast('Sesión de administrador cerrada.');
}

function toggleEditMode() {
  isEditMode = !isEditMode;
  syncEditModeUI();
  renderCatalog();
}

function syncEditModeUI() {
  const btn = document.getElementById('btn-toggle-edit-mode');
  if (btn) btn.textContent = `Modo Edición: ${isEditMode ? 'ON' : 'OFF'}`;
  document.getElementById('admin-cards-toolbar')?.classList.toggle('hidden', !isEditMode);
  document.getElementById('hero-edit-controls')?.classList.toggle('hidden', !isEditMode);
  document.querySelectorAll('.edit-only-inline').forEach((el) => {
    el.classList.toggle('hidden', !isEditMode);
    el.classList.toggle('inline-flex', isEditMode);
  });
}

function updateAdminCounters() {
  const orig = state.products.filter((p) => p.category === 'Originals').length;
  const cust = state.products.filter((p) => p.category === 'Custom').length;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('adm-count-originals', orig);
  setTxt('adm-count-custom', cust);
  setTxt('adm-count-total', state.products.length);
  setTxt('adm-count-designs', state.designs.length);
  setTxt('adm-inbox-badge', state.designs.length);
}

function addBlankCard(category, skipSave = false) {
  const prefix = category === 'Originals' ? 'PO' : 'PC';
  const count = state.products.filter((p) => p.category === category).length + 1;
  state.products.push({
    id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: `Nueva Prenda ${count}`,
    code: `${prefix}-${String(count).padStart(3, '0')}`,
    category,
    price: 0,
    badge: '',
    description: '',
    sizes: ['S', 'M', 'L', 'XL'],
    imgFront: '',
    imgBack: '',
    fit: 'contain',
    bg: '#18181c',
    blank: true,
  });
  if (!skipSave) {
    saveState(true);
    renderCatalog();
    showToast(`Cuadro agregado en ${category}.`);
  }
}

function openBulkModal(category) {
  document.getElementById('bulk-category').value = category || 'Originals';
  document.getElementById('bulk-modal')?.classList.remove('hidden');
}

function closeBulkModal() {
  document.getElementById('bulk-modal')?.classList.add('hidden');
}

function confirmAddBulkCards() {
  const category = document.getElementById('bulk-category').value;
  const qty = Math.max(1, Math.min(12, Number(document.getElementById('bulk-count').value) || 1));
  for (let i = 0; i < qty; i++) addBlankCard(category, true);
  saveState(true);
  renderCatalog();
  closeBulkModal();
  showToast(`${qty} cuadros agregados en ${category}.`);
}

function toggleShowEmptyInPreview() {
  showEmptyInPreview = !showEmptyInPreview;
  const btn = document.getElementById('btn-toggle-empty-cards');
  if (btn) btn.textContent = `Vacíos en vista: ${showEmptyInPreview ? 'ON' : 'OFF'}`;
  renderCatalog();
}

function openProductModal(id = null, defaultCategory = 'Originals') {
  const p = id ? state.products.find((x) => x.id === id) : null;
  document.getElementById('product-modal-title').textContent = p ? 'Editar Camisa' : 'Nueva Camisa';
  document.getElementById('prod-id').value = p ? p.id : '';
  document.getElementById('prod-name').value = p ? p.name : '';
  document.getElementById('prod-code').value = p ? p.code : '';
  document.getElementById('prod-category').value = p ? p.category : defaultCategory;
  document.getElementById('prod-price').value = p ? p.price : 499;
  document.getElementById('prod-badge').value = p ? p.badge : '';
  document.getElementById('prod-description').value = p ? p.description : '';
  document.getElementById('prod-fit').value = p ? p.fit : 'contain';
  document.getElementById('prod-bg').value = p ? p.bg : '#18181c';

  modalFrontData = p?.imgFront || '';
  modalBackData = p?.imgBack || '';
  document.getElementById('input-front-url').value = modalFrontData.startsWith('http') ? modalFrontData : '';
  document.getElementById('input-back-url').value = modalBackData.startsWith('http') ? modalBackData : '';
  modalSelectedSizes = p?.sizes ? [...p.sizes] : ['S', 'M', 'L', 'XL'];

  document.getElementById('btn-delete-product').classList.toggle('hidden', !p);
  renderModalPreviews();
  renderModalSizeChips();
  document.getElementById('product-modal')?.classList.remove('hidden');
}

function closeProductModal() {
  document.getElementById('product-modal')?.classList.add('hidden');
}

function renderModalSizeChips() {
  const wrap = document.getElementById('modal-sizes-chips');
  if (!wrap) return;
  wrap.innerHTML = ALL_SIZES.map((s) => {
    const active = modalSelectedSizes.includes(s);
    return `<button type="button" onclick="toggleModalSize('${s}')" class="px-3 py-1.5 rounded-lg font-mono text-xs border transition-colors ${
      active ? 'bg-bone text-obsidian border-bone font-bold' : 'bg-card text-muted border-steel hover:border-bone'
    }">${s}</button>`;
  }).join('');
}

function toggleModalSize(size) {
  modalSelectedSizes = modalSelectedSizes.includes(size)
    ? modalSelectedSizes.filter((s) => s !== size)
    : [...modalSelectedSizes, size];
  renderModalSizeChips();
}

function renderModalPreviews() {
  const fit = document.getElementById('prod-fit').value;
  const bg = document.getElementById('prod-bg').value;

  const updateBox = (side, src) => {
    const box = document.getElementById(`preview-${side}-box`);
    const img = document.getElementById(`preview-${side}-img`);
    const empty = document.getElementById(`preview-${side}-empty`);
    box.style.backgroundColor = bg;
    img.className = `${src ? '' : 'hidden '}w-full h-full object-${fit}`;
    img.src = src || EMPTY_IMG_SRC;
    empty.classList.toggle('hidden', Boolean(src));
  };
  updateBox('front', modalFrontData);
  updateBox('back', modalBackData);
}

function updateModalPreviewStyle() {
  renderModalPreviews();
}

async function handleModalFileChange(e, side) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;

  const url = await uploadAdminImage(file);
  if (!url) return;

  if (side === 'front') {
    modalFrontData = url;
    document.getElementById('input-front-url').value = url;
  } else {
    modalBackData = url;
    document.getElementById('input-back-url').value = url;
  }
  renderModalPreviews();
}

function applyModalImageUrl(side) {
  const val = document.getElementById(`input-${side}-url`).value.trim();
  if (!val) return showToast('Pega primero un enlace de imagen.', 'error');
  if (side === 'front') modalFrontData = val;
  else modalBackData = val;
  renderModalPreviews();
  showToast('Enlace de imagen aplicado.');
}

function clearModalImage(side) {
  if (side === 'front') {
    modalFrontData = '';
    document.getElementById('input-front-url').value = '';
  } else {
    modalBackData = '';
    document.getElementById('input-back-url').value = '';
  }
  renderModalPreviews();
}

function saveProductForm(e) {
  e.preventDefault();
  const id = document.getElementById('prod-id').value;
  const data = {
    id: id || `prod-${Date.now()}`,
    name: document.getElementById('prod-name').value.trim(),
    code: document.getElementById('prod-code').value.trim(),
    category: document.getElementById('prod-category').value,
    price: Number(document.getElementById('prod-price').value) || 0,
    badge: document.getElementById('prod-badge').value,
    description: document.getElementById('prod-description').value.trim(),
    sizes: [...modalSelectedSizes],
    imgFront: modalFrontData,
    imgBack: modalBackData,
    fit: document.getElementById('prod-fit').value,
    bg: document.getElementById('prod-bg').value,
    blank: false,
  };

  if (id) {
    const idx = state.products.findIndex((p) => p.id === id);
    if (idx !== -1) state.products[idx] = data;
  } else {
    state.products.push(data);
  }
  saveState(true);
  closeProductModal();
  renderCatalog();
  showToast('Prenda guardada.');
}

function confirmDeleteProduct() {
  const id = document.getElementById('prod-id').value;
  if (!id) return;
  if (!window.confirm('¿Seguro que deseas eliminar esta prenda?')) return;
  state.products = state.products.filter((p) => p.id !== id);
  saveState(true);
  closeProductModal();
  renderCatalog();
  showToast('Prenda eliminada.');
}

/* =========================================================
   HERO VISUALS, BANNERS, BANDEJA Y SETTINGS
   ========================================================= */
function triggerHeroLogoUpload() { document.getElementById('hidden-hero-logo-input')?.click(); }
function triggerHeroBgUpload() { document.getElementById('hidden-hero-bg-input')?.click(); }
function triggerSectionBannerUpload(target) {
  currentBannerTarget = target;
  document.getElementById('hidden-banner-input')?.click();
}

async function handleHeroLogoFile(e) {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;

  const url = await uploadAdminImage(f);
  if (!url) return;

  state.hero.logoData = url;
  saveState(true);
  applyHeroVisuals();
}

async function handleHeroBgFile(e) {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;

  const url = await uploadAdminImage(f);
  if (!url) return;

  state.hero.bgData = url;
  saveState(true);
  applyHeroVisuals();
}

async function handleSectionBannerFile(e) {
  const f = e.target.files?.[0];
  const target = currentBannerTarget;
  e.target.value = '';
  if (!f || !target) return;

  const url = await uploadAdminImage(f);
  if (!url) return;

  state.hero[target] = url;
  saveState(true);
  applyHeroVisuals();
}

function toggleHeroLogoInvert() {
  state.hero.logoInvert = !state.hero.logoInvert;
  saveState(true);
  applyHeroVisuals();
}

function updateHeroLogoSize(val) {
  state.hero.logoSize = Number(val);
  saveState(true);
  applyHeroVisuals();
}

function resetHeroVisuals() {
  state.hero = { logoData: '', logoInvert: true, logoSize: 340, bgData: '', bannerOriginals: '', bannerCustom: '' };
  saveState(true);
  applyHeroVisuals();
  showToast('Portada restaurada.');
}

function handleHeroDragOver(e, el) { if (isEditMode) { e.preventDefault(); el.classList.add('drop-active'); } }
function handleHeroDragLeave(e, el) { el.classList.remove('drop-active'); }
async function handleHeroDrop(e, el) {
  if (!isEditMode) return;
  e.preventDefault();
  el.classList.remove('drop-active');
  const f = e.dataTransfer?.files?.[0];
  if (!f || !f.type.startsWith('image/')) return;

  const url = await uploadAdminImage(f);
  if (!url) return;

  state.hero.logoData = url;
  saveState(true);
  applyHeroVisuals();
}

function applyHeroVisuals() {
  const container = document.getElementById('hero-logo-container');
  const customImg = document.getElementById('hero-logo-custom-img');
  const svg = document.getElementById('poub-logo-svg');
  const bgImg = document.getElementById('hero-bg-image');

  if (container) container.style.width = `${state.hero.logoSize}px`;
  const valEl = document.getElementById('hero-logo-size-val');
  if (valEl) valEl.textContent = `${state.hero.logoSize}px`;
  const slider = document.getElementById('hero-logo-size-slider');
  if (slider) slider.value = state.hero.logoSize;
  const invBtn = document.getElementById('btn-toggle-invert');
  if (invBtn) invBtn.textContent = `Fondo blanco → Transparente: ${state.hero.logoInvert ? 'ON' : 'OFF'}`;

  if (state.hero.logoData) {
    customImg.src = state.hero.logoData;
    customImg.classList.remove('hidden');
    customImg.classList.toggle('logo-invert-transparent', state.hero.logoInvert);
    svg.classList.add('hidden');
  } else {
    customImg.src = EMPTY_IMG_SRC;
    customImg.classList.add('hidden');
    svg.classList.remove('hidden');
  }

  if (state.hero.bgData) {
    bgImg.src = state.hero.bgData;
    bgImg.classList.remove('hidden');
  } else {
    bgImg.src = EMPTY_IMG_SRC;
    bgImg.classList.add('hidden');
  }

  const renderBanner = (wrapId, src) => {
    const wrap = document.getElementById(wrapId);
    if (!wrap) return;
    wrap.classList.toggle('mb-8', Boolean(src));
    wrap.innerHTML = src ? `<img src="${src}" alt="Banner colección" class="w-full max-h-60 object-cover rounded-2xl border border-steel" />` : '';
  };
  renderBanner('originals-banner-wrap', state.hero.bannerOriginals);
  renderBanner('custom-banner-wrap', state.hero.bannerCustom);
}

function openInboxModal() {
  const list = document.getElementById('inbox-list');
  if (!state.designs.length) {
    list.innerHTML = `<p class="font-mono text-xs text-muted text-center py-8">No hay diseños guardados en este navegador.</p>`;
  } else {
    list.innerHTML = state.designs
      .map(
        (d) => `
        <div class="p-4 rounded-xl bg-card border border-steel space-y-1.5 font-mono text-xs">
          <div class="flex justify-between text-muted text-[10px]">
            <span>${escapeHtml(d.name)} (${escapeHtml(d.contact)})</span>
            <span>${escapeHtml(d.date)}</span>
          </div>
          <pre class="whitespace-pre-wrap text-bone/90 text-[11px] font-sans">${escapeHtml(d.summary)}</pre>
        </div>`
      )
      .join('');
  }
  document.getElementById('inbox-modal')?.classList.remove('hidden');
}

function closeInboxModal() {
  document.getElementById('inbox-modal')?.classList.add('hidden');
}

function openSettingsModal() {
  const brandEl = document.getElementById('cfg-brand');
  const waEl = document.getElementById('cfg-whatsapp');
  const igEl = document.getElementById('cfg-instagram');
  if (brandEl) brandEl.value = state.settings.brand;
  if (waEl) waEl.value = state.settings.whatsapp || DEFAULT_WHATSAPP;
  if (igEl) igEl.value = state.settings.instagram;
  document.getElementById('settings-modal')?.classList.remove('hidden');
}

function closeSettingsModal() {
  document.getElementById('settings-modal')?.classList.add('hidden');
}

function saveSettingsForm(e) {
  e.preventDefault();
  const brandEl = document.getElementById('cfg-brand');
  const waEl = document.getElementById('cfg-whatsapp');
  const igEl = document.getElementById('cfg-instagram');
  state.settings.brand = brandEl?.value.trim() || 'POUBXSHIRT';
  if (waEl) {
    state.settings.whatsapp = cleanPhone(waEl.value) || DEFAULT_WHATSAPP;
  } else if (!state.settings.whatsapp) {
    state.settings.whatsapp = DEFAULT_WHATSAPP;
  }
  state.settings.instagram = igEl?.value.replace(/^@/, '').trim() || DEFAULT_IG_USER;
  saveState(true);
  applySettingsToDOM();
  closeSettingsModal();
  showToast('Configuración actualizada.');
}

function applySettingsToDOM() {
  ['nav-brand-name', 'footer-brand-name', 'footer-copy-brand'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = state.settings.brand;
  });
  const ig = document.getElementById('footer-ig-link');
  if (ig) {
    const igUser = getInstagramUser();
    ig.textContent = `@${igUser}`;
    ig.href =
      igUser.toLowerCase() === DEFAULT_IG_USER
        ? DEFAULT_IG_URL
        : `https://www.instagram.com/${igUser}`;
  }
}

/* =========================================================
   UTILIDADES
   ========================================================= */
function cleanPhone(str) {
  return String(str || '').replace(/\D/g, '');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* POUBXSHIRT: correcciones. Cargar DESPUÉS de app.js (ambos con defer). */
(() => {
  const DIRTY = 'poubxshirt_unpublished';
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
  };

  // Elimina imágenes rotas de playerasymas guardadas en datos anteriores
  const clean = (v) => {
    if (typeof v === 'string') return /^(https?:)?\/\/(www\.)?playerasymas\.com\.mx/i.test(v) ? '' : v;
    if (Array.isArray(v)) return v.map(clean);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)]));
    return v;
  };
  const cleanPublic = (s) => ({ ...s, hero: clean(s.hero), products: clean(s.products) });

  state = cleanPublic(state);
  adminSessionKey = adminSessionKey.trim();

  async function api(options = {}, key = adminSessionKey) {
    const headers = { ...(options.headers || {}) };
    if (options.method === 'POST') {
      if (!key) throw Object.assign(new Error('Inicia sesión de nuevo.'), { status: 401 });
      headers['X-Admin-Key'] = key;
    }
    let res;
    try {
      res = await fetch(REMOTE_STATE_URL, { cache: 'no-store', signal: AbortSignal.timeout(20000), ...options, headers });
    } catch {
      throw new Error('Sin conexión con Supabase.');
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    const detail = data.detail?.message || (typeof data.detail === 'string' ? data.detail : '');
    const text = `Error ${res.status}: ${data.error || data.message || 'sin detalle'} ${detail}`.trim();
    throw Object.assign(new Error(text), { status: res.status });
  }

  function report(e, prefix) {
    console.warn(prefix, e);
    if (e.status === 401 && isAdmin) {
      lockAdminSession();
      openAdminLoginModal();
    }
    showToast(`${prefix} ${e.message}`, 'error');
  }

  loadRemoteState = async function () {
    try {
      const data = await api();
      if (!Array.isArray(data.products)) return null;
      const empty = !data.products.length &&
        !Object.keys(data.settings || {}).length && !Object.keys(data.hero || {}).length;
      // No pisar cambios locales que aún no se han publicado
      if (empty || store.get(DIRTY)) return null;
      return cleanPublic({
        settings: { brand: 'POUBXSHIRT', whatsapp: DEFAULT_WHATSAPP, instagram: DEFAULT_IG_USER, ...data.settings },
        hero: { logoData: '', logoInvert: true, logoSize: 340, bgData: '', bannerOriginals: '', bannerCustom: '', ...data.hero },
        products: data.products,
        designs: state.designs,
      });
    } catch (e) {
      console.warn('Se usa el catálogo local:', e.message);
      return null;
    }
  };

  saveRemoteState = async function (next) {
    store.set(DIRTY, '1');
    const { settings, hero, products } = next; // designs nunca sale del navegador
    try {
      await api({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings, hero, products }),
      });
      store.set(DIRTY, null);
      showToast('Cambios publicados para todos los dispositivos.');
      return true;
    } catch (e) {
      report(e, 'Guardado solo en este navegador.');
      return false;
    }
  };

  uploadAdminImage = async function (file) {
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      showToast('Usa una imagen PNG, JPG, WEBP o GIF.', 'error');
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('La imagen supera 5 MB.', 'error');
      return null;
    }
    showToast('Subiendo imagen...');
    const form = new FormData();
    form.append('file', file);
    try {
      const data = await api({ method: 'POST', body: form });
      if (!data.url) throw new Error('Respuesta sin URL.');
      showToast('Imagen subida a la nube.');
      return data.url;
    } catch (e) {
      report(e, 'No se subió la imagen.');
      return null;
    }
  };

  // El código se valida en el servidor, no contra una constante pública
  handleAdminCodeSubmit = async function (event) {
    event.preventDefault();
    const input = document.getElementById('admin-code-input');
    const error = document.getElementById('admin-login-error');
    const button = document.getElementById('admin-login-submit-btn');
    const code = input.value.trim();
    error.classList.add('hidden');
    button.disabled = true;
    try {
      await api({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify' }),
      }, code);
      adminSessionKey = code;
      sessionStorage.setItem('poub_admin', '1');
      sessionStorage.setItem('poub_admin_key', code);
      if (document.getElementById('admin-remember-checkbox').checked) {
        store.set('poub_admin_remember', '1');
        store.set('poub_admin_key', code);
      }
      input.value = '';
      closeAdminLoginModal();
      activateAdminSession(true);
    } catch (e) {
      error.textContent = e.status === 401 ? 'Código incorrecto.' : e.message;
      error.classList.remove('hidden');
    } finally {
      button.disabled = false;
    }
  };
})();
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
