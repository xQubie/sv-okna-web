const SITE_URL = "https://sv-okna.ru/derevyannyie-okna-dlya-bani.htm";
const META = new Set(["_categories", "_category_infos", "_category_titles"]);
const DELIVERY = "Условия доставки";
const PVC = "Двери ПВХ";

const stageEl = document.getElementById("stage");
const stageTrack = document.getElementById("stageTrack");
const syncLabel = document.getElementById("syncLabel");
const errorBanner = document.getElementById("errorBanner");
const errorText = document.getElementById("errorText");
const refreshBtn = document.getElementById("refreshBtn");
const retryBtn = document.getElementById("retryBtn");
const webBtn = document.getElementById("webBtn");
const toastEl = document.getElementById("toast");
const infoDlg = document.getElementById("infoDlg");
const infoDlgTitle = document.getElementById("infoDlgTitle");
const infoDlgText = document.getElementById("infoDlgText");
const infoDlgOk = document.getElementById("infoDlgOk");
const infoDlgScrim = document.getElementById("infoDlgScrim");

let warehouse = { categories: [], titles: {}, infos: {}, positions: {} };
let selectedKey = null;
const stockFilters = new Set();
let toastTimer = 0;
let sliding = false;
let loading = false;
let entranceAnimations = [];
let entranceTimers = [];
const infoCard = infoDlg.querySelector(".dlg-card");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let infoMotion = null;
let lastDataLoad = 0;
let hiddenSince = 0;
let dialogReturnFocus = null;

function initTelegram() {
    const tg = window.Telegram?.WebApp;
    if (!tg?.initData) return;
    try {
        tg.ready();
        tg.expand();
        window.warehouseTheme.apply();
    } catch (_) { /* ignore */ }
}

function resolveKey(data, category) {
    if (category === "Лиственница 78 [-5%]" && !(category in data) && ("Лиственница 78" in data)) {
        return "Лиственница 78";
    }
    if (category === "Липа 60 [-15%]" && !(category in data) && ("Липа 60" in data)) {
        return "Липа 60";
    }
    if (category === "ОСВ Для Дачи [-10%]" && !(category in data)) {
        if ("ОСВ Для Дачи" in data) return "ОСВ Для Дачи";
        if ("Сосна 60" in data) return "Сосна 60";
    }
    return category;
}

function parseArray(arr, category) {
    const defaultShow = category === PVC;
    return (arr || []).filter(obj => obj && typeof obj === "object").map((obj) => ({
        name: obj.name || "",
        quantity: Number(obj.quantity) || 0,
        price: Number(obj.price) || 0,
        ozon: obj.ozon || "",
        avito: obj.avito || "",
        info: typeof obj.info === "string" ? obj.info.trim() : "",
        showQuantity: Object.prototype.hasOwnProperty.call(obj, "showQuantity")
            ? Boolean(obj.showQuantity)
            : defaultShow,
    }));
}

function parseRecord(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid record");
    let categories = [];
    if (Array.isArray(data._categories) && data._categories.length) {
        categories = [...new Set(data._categories.filter(key => typeof key === "string" && key.trim()))];
    } else {
        categories = Object.keys(data).filter(key => !META.has(key) && Array.isArray(data[key]));
    }
    const infosObj = data._category_infos || {};
    const titlesObj = data._category_titles || {};
    const positions = Object.create(null);
    const loadedKeys = new Set();
    const infos = Object.create(null);
    const titles = Object.create(null);

    for (const category of categories) {
        const keyToLoad = resolveKey(data, category);
        loadedKeys.add(keyToLoad);
        positions[category] = Array.isArray(data[keyToLoad])
            ? parseArray(data[keyToLoad], category)
            : [];
        infos[category] = String(infosObj[category] || infosObj[keyToLoad] || "");
        if (titlesObj[category] || titlesObj[keyToLoad]) titles[category] = String(titlesObj[category] || titlesObj[keyToLoad]);
    }

    for (const key of Object.keys(data)) {
        if (META.has(key) || loadedKeys.has(key) || positions[key] || !Array.isArray(data[key])) continue;
        positions[key] = parseArray(data[key], key);
        infos[key] = String(infosObj[key] || "");
        if (titlesObj[key]) titles[key] = String(titlesObj[key]);
        if (!categories.includes(key)) categories.push(key);
    }

    return { categories, titles, infos, positions };
}

function displayTitle(key) {
    const titled = warehouse.titles[key];
    return titled && titled.trim() ? titled : key;
}

function formatPrice(n) {
    return `${new Intl.NumberFormat("ru-RU").format(n)} ₽`;
}

function formatTime(date) {
    const dd = String(date.getDate()).padStart(2, "0");
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const hh = String(date.getHours()).padStart(2, "0");
    const mi = String(date.getMinutes()).padStart(2, "0");
    return `актуально ${dd}.${mm}, ${hh}:${mi}`;
}

function linkHref(url) {
    if (!url) return "";
    return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function escapeHtml(text) {
    return String(text)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
}

function copyText(text) {
    if (!text) return Promise.resolve(false);
    if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text).then(() => true).catch(() => copyTextFallback(text));
    }
    return Promise.resolve(copyTextFallback(text));
}

function copyTextFallback(text) {
    try {
        const field = document.createElement("textarea");
        field.value = text;
        field.setAttribute("readonly", "");
        field.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0";
        document.body.appendChild(field);
        field.focus();
        field.select();
        field.setSelectionRange(0, text.length);
        const ok = document.execCommand("copy");
        field.remove();
        return ok;
    } catch (_) {
        return false;
    }
}
function openExternal(url) {
    const href = linkHref(url);
    if (!href) return;
    try {
        if (window.Telegram?.WebApp?.openLink) {
            window.Telegram.WebApp.openLink(href);
            return;
        }
    } catch (_) { /* ignore */ }
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
}

function applySafeArea() {
    // Keep CSS env() live: iOS safe insets can change after launching or rotating.
    const tgBottom = Number(window.Telegram?.WebApp?.safeAreaInset?.bottom || 0);
    document.documentElement.style.setProperty("--safe-bottom", `max(env(safe-area-inset-bottom, 0px), ${Math.max(0,tgBottom)}px)`);
    // Keep the last row above any area hidden by the installed iOS shell.
    // Measure the mismatch; do not add the safe area twice or guess an iPhone size.
    const root = document.documentElement;
    const visibleHeight = Math.min(window.innerHeight, window.visualViewport?.height || window.innerHeight);
    const gap = root.dataset.display === 'standalone'
        ? Math.max(0, root.getBoundingClientRect().height - visibleHeight) : 0;
    root.style.setProperty('--viewport-gap', `${Math.ceil(gap)}px`);
}

function showError(message) {
    errorText.textContent = message;
    errorBanner.classList.remove("hidden");
}

function hideError() {
    errorBanner.classList.add("hidden");
}

function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.remove("hidden");
    requestAnimationFrame(() => toastEl.classList.add("show"));
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
        toastEl.classList.remove("show");
        window.setTimeout(() => toastEl.classList.add("hidden"), 220);
    }, 1800);
}

function rowHtml(key, pos, index) {
    if (key === DELIVERY) return `<article class="row delivery-row"><div class="row-name">${escapeHtml(pos.name)}</div></article>`;
    const inStock = pos.quantity > 0;
    const stock = pos.showQuantity
        ? `<span class="meter" aria-hidden="true"><span style="width:${Math.max(0, Math.min(100, pos.quantity * 10))}%"></span></span>${pos.quantity} шт.`
        : `<span class="socket" aria-hidden="true"></span>${inStock ? "В наличии" : "Нет в наличии"}`;
    return `<article class="row${inStock ? "" : " unavailable"}"><div class="row-main"><h2 class="row-name">${escapeHtml(pos.name)}</h2><span class="row-stock ${inStock ? "in" : "out"}">${stock}</span></div>
        <div class="row-side"><div class="row-price">${formatPrice(pos.price)}</div><div class="row-links">
        ${pos.avito ? `<button type="button" class="market avito" data-act="copy" data-href="${escapeHtml(linkHref(pos.avito))}" aria-label="Скопировать ссылку Avito: ${escapeHtml(pos.name)}">Avito<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="4" y="4" width="6" height="6" rx="1.2"/><path d="M7 2H3a1 1 0 0 0-1 1v4"/></svg></button>` : ""}
        ${pos.ozon ? `<button type="button" class="market ozon" data-act="open" data-href="${escapeHtml(linkHref(pos.ozon))}" aria-label="Открыть Ozon: ${escapeHtml(pos.name)}">Ozon<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M3 9 9 3M3 3h6v6"/></svg></button>` : ""}
        <button class="info-btn position-info" type="button" data-position="${index}" aria-label="Описание позиции ${escapeHtml(pos.name)}" aria-haspopup="dialog">i</button>
        </div></div></article>`;
}

function cleanTitle(title) { return title.replace(/\s*\[-\d+%\]\s*/g, " ").trim(); }
function discount(title) { return title.match(/\[(-\d+%)\]/)?.[1] || ""; }
function animateInfo(closing) {
    if (reduceMotion.matches || !infoCard.animate) return null;
    // Reverse the live motion if the user dismisses the sheet mid-flight.
    if (closing && infoMotion?.playState === "running") {
        infoMotion.reverse();
        return infoMotion;
    }
    const source = dialogReturnFocus?.isConnected ? dialogReturnFocus : stageTrack.querySelector(".info-btn");
    if (!source) return null;
    const button = source.getBoundingClientRect();
    const card = infoCard.getBoundingClientRect();
    if (!button.width || !card.height) return null;
    const dx = button.left + button.width / 2 - card.left - card.width / 2;
    const dy = button.top + button.height / 2 - card.top - card.height / 2;
    const collapsed = {
        transform: `translate3d(${dx}px,${dy}px,0) scale(${button.width/card.width},${button.height/card.height})`,
        borderRadius: "50%"
    };
    const expanded = { transform: "translate3d(0,0,0) scale(1,1)", borderRadius: "26px" };
    return infoCard.animate(closing ? [expanded, collapsed] : [collapsed, expanded], {
        duration: closing ? 300 : 380,
        easing: closing ? "cubic-bezier(.55,.04,.82,.55)" : "cubic-bezier(.2,.72,.22,1)",
        fill: closing ? "forwards" : "none"
    });
}

function openInfoDialog(source) {
    if (!selectedKey || !infoDlg.classList.contains("hidden")) return;
    const position = warehouse.positions[source.closest(".pane").dataset.key]?.[Number(source.dataset.position)];
    if (!position) return;
    cancelRowEntrance();
    infoDlgTitle.textContent = position.name;
    infoDlgText.textContent = position.info || "Описание пока не добавлено";
    dialogReturnFocus = source;
    infoDlg.classList.remove("hidden");
    document.getElementById("chrome").inert = true;
    stageEl.inert = true;
    infoCard.scrollTop = 0;
    infoDlgOk.focus({ preventScroll: true });
    infoMotion = animateInfo(false);
}

async function closeInfoDialog() {
    if (infoDlg.classList.contains("hidden") || infoDlg.classList.contains("is-closing")) return;
    infoDlg.classList.add("is-closing");
    const motion = animateInfo(true);
    if (motion) await motion.finished.catch(() => {});
    infoDlg.classList.add("hidden");
    motion?.cancel();
    infoMotion = null;
    infoDlg.classList.remove("is-closing");
    document.getElementById("chrome").inert = false;
    stageEl.inert = false;
    dialogReturnFocus?.focus({ preventScroll: true });
    dialogReturnFocus = null;
}

function paneInnerHtml(key) {
    const items = warehouse.positions[key] || [];
    const filtered = key !== DELIVERY && stockFilters.has(key);
    const rows = items.map((pos,index) => filtered && pos.quantity <= 0 ? "" : rowHtml(key,pos,index)).join("");
    const filter = key === DELIVERY ? "" : `<label class="stock-filter"><input type="checkbox" ${filtered ? "checked" : ""}>Показывать только в наличии</label>`;
    const title = displayTitle(key);
    const offer = discount(title);
    return `<div class="cat-head"><h1 class="cat-title">${escapeHtml(cleanTitle(title))}</h1>${offer ? `<span class="discount">${escapeHtml(offer)}</span>` : ''}</div>
        ${filter}
        <div class="product-list"><div class="product-surface">${rows || `<div class="empty">${filtered ? "Нет позиций в наличии" : "В этом разделе пока нет позиций"}</div>`}</div></div>`;
}
function createPane(key) {
    const pane = document.createElement("div");
    pane.className = "pane";
    pane.dataset.key = key;
    pane.innerHTML = paneInnerHtml(key);
    return pane;
}

function showPane(key) {
    cancelRowEntrance();
    if (!key) {
        stageTrack.innerHTML = '<div class="loading-state"><h1>Разделов пока нет</h1><p>Они появятся здесь после добавления в облачный склад.</p></div>';
        return;
    }
    stageTrack.replaceChildren(createPane(key));
    stageTrack.style.transition = "none";
    stageTrack.style.transform = "translate3d(0,0,0)";
}

function render() {
    if (!warehouse.categories.includes(selectedKey)) {
        selectedKey = warehouse.categories[0] || null;
    }
    showPane(selectedKey);
}

async function loadData(manual) {
    if (loading || sliding) return;
    cancelRowEntrance();
    loading = true;
    refreshBtn.disabled = true;
    hideError();
    refreshBtn.classList.add("spin");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
        const response = await fetch("api/warehouse", {
            signal: controller.signal,
            cache: "no-store",
            method: "GET",
            headers: { "Accept": "application/json" },
        });
        if (!response.ok) throw new Error("sync");
        const data = await response.json();
        const keep = manual ? selectedKey : null;
        warehouse = parseRecord(data.record || data);
        selectedKey = (keep && warehouse.categories.includes(keep))
            ? keep
            : (warehouse.categories[0] || null);
        render();
        lastDataLoad = Date.now();
        animateLoadedRows();
        syncLabel.textContent = formatTime(new Date());
        if (manual) showToast("Информация обновлена");
    } catch (_) {
        showError(warehouse.categories.length ? "Не удалось обновить. Показаны предыдущие данные." : "Не удалось загрузить склад. Проверьте подключение.");
        if (!warehouse.categories.length) {
            syncLabel.textContent = "Нет связи со складом";
            stageTrack.innerHTML = '<div class="loading-state"><span class="offline-icon">!</span><h1>Склад пока недоступен</h1><p>Нажмите «Повторить», чтобы загрузить разделы и позиции.</p></div>';
        }
    } finally {
        clearTimeout(timeout);
        loading = false;
        refreshBtn.disabled = false;
        refreshBtn.classList.remove("spin");
    }
}

stageEl.addEventListener("change", event => {
    if (!event.target.matches(".stock-filter input")) return;
    const pane = event.target.closest(".pane");
    const key = pane.dataset.key;
    if (event.target.checked) stockFilters.add(key);
    else stockFilters.delete(key);
    cancelRowEntrance();
    const list = pane.querySelector(".product-list");
    const surface = list.querySelector(".product-surface");
    const start = list.getBoundingClientRect().height;
    const rowTops = new Map([...surface.querySelectorAll(".position-info")].map(button =>
        [button.dataset.position, button.closest(".row").getBoundingClientRect().top]));
    list.getAnimations?.().forEach(animation => animation.cancel());
    const next = createPane(key).querySelector(".product-surface");
    surface.replaceChildren(...next.childNodes);
    if (reduceMotion.matches || !list.animate) return;
    const end = surface.getBoundingClientRect().height;
    if (Math.abs(start - end) < 0.5) return;
    const timing = {duration: 340, easing: "cubic-bezier(.4,0,.2,1)"};
    list.animate([{height: start+"px"}, {height: end+"px"}], timing);
    for (const button of surface.querySelectorAll(".position-info")) {
        const row = button.closest(".row");
        const previous = rowTops.get(button.dataset.position);
        if (previous == null) row.animate([{opacity:0},{opacity:1}], timing);
        else {
            const delta = previous - row.getBoundingClientRect().top;
            if (delta) row.animate([{transform:"translateY("+delta+"px)"},{transform:"none"}], timing);
        }
    }
});

stageEl.addEventListener("click", (event) => {
    const source = event.target.closest(".info-btn");
    if (source) {
        openInfoDialog(source);
        return;
    }
    const market = event.target.closest(".market");
    if (market) {
        const href = market.getAttribute("data-href") || "";
        if (market.getAttribute("data-act") === "open") {
            openExternal(href);
            return;
        }
        copyText(href).then((ok) => {
            showToast(ok ? "Ссылка скопирована" : "Не удалось скопировать");
        });
        return;
    }
});
infoDlgOk.addEventListener("click", closeInfoDialog);
infoDlgScrim.addEventListener("click", closeInfoDialog);

function bindStageSwipe() {
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastT = 0;
    let vx = 0;
    let mode = "idle";
    let dir = 0;
    let width = 0;
    let current = null;
    let neighbor = null;
    let nextKey = null;

    const teardown = (keepNeighbor) => {
        const panes = [...stageTrack.querySelectorAll(".pane")];
        if (keepNeighbor && neighbor) {
            panes.forEach((pane) => {
                if (pane !== neighbor) pane.remove();
            });
            selectedKey = nextKey;
            neighbor.scrollTop = 0;
        } else if (current) {
            panes.forEach((pane) => {
                if (pane !== current) pane.remove();
            });
        }
        stageTrack.style.transition = "none";
        stageTrack.style.transform = "translate3d(0,0,0)";
        sliding = false;
        mode = "idle";
        current = null;
        neighbor = null;
        nextKey = null;
        dir = 0;
    };

    const settle = (commit) => {
        sliding = true;
        const target = commit
            ? (dir > 0 ? -width : 0)
            : (dir > 0 ? 0 : -width);
        stageTrack.style.transition = "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)";
        stageTrack.style.transform = `translate3d(${target}px,0,0)`;
        let done = false;
        const finish = (event) => {
            if (event && event.target !== stageTrack) return;
            if (done) return;
            done = true;
            stageTrack.removeEventListener("transitionend", finish);
            teardown(commit);
        };
        stageTrack.addEventListener("transitionend", finish);
        window.setTimeout(finish, 360);
    };

    const applyDrag = (x) => {
        const dx = x - startX;
        if (dir > 0) {
            const offset = Math.max(-width, Math.min(0, dx));
            stageTrack.style.transform = `translate3d(${offset}px,0,0)`;
        } else {
            const offset = Math.max(-width, Math.min(0, -width + dx));
            stageTrack.style.transform = `translate3d(${offset}px,0,0)`;
        }
    };

    const startDrag = (x) => {
        const keys = warehouse.categories;
        const index = keys.indexOf(selectedKey);
        const nextIndex = index + dir;
        if (nextIndex < 0 || nextIndex >= keys.length) return false;
        current = stageTrack.querySelector(".pane");
        if (!current) return false;
        nextKey = keys[nextIndex];
        neighbor = createPane(nextKey);
        width = stageEl.clientWidth || window.innerWidth;
        stageTrack.style.transition = "none";
        if (dir > 0) {
            stageTrack.appendChild(neighbor);
            stageTrack.style.transform = "translate3d(0,0,0)";
        } else {
            stageTrack.insertBefore(neighbor, current);
            stageTrack.style.transform = `translate3d(${-width}px,0,0)`;
        }
        mode = "drag";
        applyDrag(x);
        return true;
    };

    const onMove = (x, y, event) => {
        if (mode === "idle" || sliding) return;
        const now = performance.now();
        vx = (x - lastX) / Math.max(now - lastT, 1);
        lastX = x;
        lastT = now;
        const dx = x - startX;
        const dy = y - startY;
        if (mode === "maybe") {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
                mode = "idle";
                return;
            }
            if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
                dir = dx < 0 ? 1 : -1;
                if (!startDrag(x)) {
                    mode = "idle";
                    return;
                }
                event.preventDefault();
            }
            return;
        }
        if (mode === "drag") {
            event.preventDefault();
            applyDrag(x);
        }
    };

    const onEnd = (event) => {
        if (mode === "drag") {
            if (event.type === "pointercancel") {
                settle(false);
                return;
            }
            const dx = lastX - startX;
            const progress = dir > 0 ? -dx / width : dx / width;
            const flick = dir > 0 ? vx < -0.35 : vx > 0.35;
            settle(progress > 0.18 || flick);
            return;
        }
        mode = "idle";
    };

    stageEl.addEventListener("pointerdown", (event) => {
        if (sliding || loading || !infoDlg.classList.contains("hidden")) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;
        if (event.target.closest("a, .info-btn, button, .stock-filter")) return;
        cancelRowEntrance();
        mode = "maybe";
        startX = lastX = event.clientX;
        startY = event.clientY;
        lastT = performance.now();
        vx = 0;
        try { stageEl.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
    });
    stageEl.addEventListener("pointermove", (event) => onMove(event.clientX, event.clientY, event), { passive: false });
    stageEl.addEventListener("pointerup", onEnd);
    stageEl.addEventListener("pointercancel", onEnd);
    stageEl.addEventListener("touchmove", (event) => {
        if (event.touches.length !== 1) return;
        onMove(event.touches[0].clientX, event.touches[0].clientY, event);
    }, { passive: false });
}

infoDlg.addEventListener("keydown", event => {
    if (event.key === "Escape") closeInfoDialog();
    if (event.key === "Tab") { event.preventDefault(); infoDlgOk.focus(); }
});
bindStageSwipe();

refreshBtn.addEventListener("click", () => loadData(true));
retryBtn.addEventListener("click", () => loadData(true));
webBtn.addEventListener("click", () => openExternal(SITE_URL));

initTelegram();
window.warehouseTheme.apply();
applySafeArea();
loadData(false);

window.addEventListener('resize', applySafeArea);
window.visualViewport?.addEventListener('resize', applySafeArea);
window.addEventListener('pageshow', applySafeArea);
window.addEventListener('orientationchange', applySafeArea);

function cancelRowEntrance() {
    entranceTimers.forEach(clearTimeout);
    entranceTimers = [];
    entranceAnimations.forEach(animation => animation.cancel());
    entranceAnimations = [];
}
function softHaptic() {
    if (document.hidden) return;
    const tg = window.Telegram?.WebApp;
    try {
        // The SDK is also loaded in browsers; use its native bridge only in a Mini App.
        if (tg?.initData && tg.HapticFeedback && (!tg.isVersionAtLeast || tg.isVersionAtLeast('6.1'))) {
            tg.HapticFeedback.impactOccurred('soft');
            return;
        }
        if (typeof navigator.vibrate === 'function' && navigator.userActivation?.hasBeenActive) navigator.vibrate(8);
    } catch { /* Haptics are optional and must never block the interface. */ }
}
function animateLoadedRows() {
    cancelRowEntrance();
    if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const pane = stageTrack.querySelector('.pane');
    if (!pane || typeof Element.prototype.animate !== 'function') return;
    const bounds = pane.getBoundingClientRect();
    const rows = [...pane.querySelectorAll('.row')].filter(row => {
        const rect = row.getBoundingClientRect();
        return rect.top < bounds.bottom && rect.bottom > bounds.top;
    });
    rows.forEach((row,index) => {
        const delay = index * 95;
        entranceAnimations.push(row.animate([
            {opacity:0},
            {opacity:1}
        ], {duration:340,delay,easing:'cubic-bezier(.2,.75,.25,1)',fill:'backwards'}));
        entranceTimers.push(setTimeout(() => {
            if (!row.isConnected || document.hidden || !infoDlg.classList.contains('hidden')) return;
            const rect=row.getBoundingClientRect(), area=pane.getBoundingClientRect();
            if(rect.top<area.bottom&&rect.bottom>area.top)softHaptic();
        },delay+95));
    });
}
document.addEventListener('visibilitychange',()=>{
    if(document.hidden){hiddenSince=Date.now();cancelRowEntrance();return;}
    if(hiddenSince && Date.now()-hiddenSince>15000 && Date.now()-lastDataLoad>15000)loadData(true);
    hiddenSince=0;
});
window.addEventListener('pagehide',cancelRowEntrance);
window.addEventListener('pageshow',event=>{if(event.persisted && Date.now()-lastDataLoad>1000)loadData(true);});
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',event=>{if(event.matches)cancelRowEntrance();});
