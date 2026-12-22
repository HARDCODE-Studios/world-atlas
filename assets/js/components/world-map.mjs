/**
 * World Atlas & Geography Explorer Controller
 * Retina 2D Web Mercator + 3D Orthographic Globe canvas engine with countries,
 * cities, flags, nationalities, languages, oceans, rivers, lakes, mountains,
 * volcanoes, Wikimedia photos, and Find / Identify learning modes.
 */

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const ATLAS_URL = 'data/world/world-atlas.json';
const STORAGE_KEY = 'sol-earth-world-atlas-v1';
const MASTERY_KEY = 'sol-earth-world-mastery-v1';

const CONTINENT_COLORS = {
    'Africa': '#e29f2d',
    'Europe': '#38bdf8',
    'Asia': '#f472b6',
    'North America': '#34d399',
    'South America': '#a78bfa',
    'Oceania': '#fb923c',
    'Antarctica': '#94a3b8',
    'Other': '#64748b',
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
const flagUrl = (iso2) => iso2 ? `https://flagcdn.com/${iso2.toLowerCase()}.svg` : '';

function formatNumber(n) {
    if (!Number.isFinite(n) || n <= 0) return 'N/A';
    if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e3) return Math.round(n).toLocaleString();
    return String(Math.round(n));
}

function hexToRgba(hex, alpha) {
    const clean = String(hex || '#38bdf8').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return `rgba(56, 189, 248, ${alpha})`;
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function mercY(lat) {
    const r = clamp(lat, -84.5, 84.5) * DEG;
    return Math.log(Math.tan(Math.PI / 4 + r / 2));
}

function invMercY(y) {
    return (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * RAD;
}

// DOM Elements
const stageEl = document.getElementById('wm-stage');
const canvas = document.getElementById('wm-canvas');
const ctx = canvas.getContext('2d');
const toastEl = document.getElementById('wm-toast');

const hoverDotEl = document.getElementById('wm-hover-dot');
const hoverNameEl = document.getElementById('wm-hover-name');
const hoverKindEl = document.getElementById('wm-hover-kind');
const coordsSepEl = document.getElementById('wm-coords-sep');
const coordsValEl = document.getElementById('wm-coords-val');
const zoomValEl = document.getElementById('wm-zoom-val');
const presetBtns = [...document.querySelectorAll('#wm-preset-strip [data-preset]')];

const btnMode3D = document.getElementById('wm-mode-3d');
const btnMode2D = document.getElementById('wm-mode-2d');
const btnSearch = document.getElementById('wm-btn-search');
const btnReset = document.getElementById('wm-btn-reset');
const btnFs = document.getElementById('wm-btn-fs');
const btnZoomIn = document.getElementById('wm-zoom-in');
const btnZoomOut = document.getElementById('wm-zoom-out');
const btnLearn = document.getElementById('wm-btn-learn');

const popButtons = [...document.querySelectorAll('[data-pop]')];
const popovers = {
    layers: document.getElementById('wm-pop-layers'),
    style: document.getElementById('wm-pop-style'),
};
const layerBtns = [...document.querySelectorAll('#wm-layers-grid [data-layer]')];
const colorModeBtns = [...document.querySelectorAll('#wm-color-mode [data-cmode]')];
const legendRowEl = document.getElementById('wm-legend-row');

const searchDrawer = document.getElementById('wm-search-drawer');
const searchInput = document.getElementById('wm-search-input');
const searchResultsEl = document.getElementById('wm-search-results');
const searchTabBtns = [...document.querySelectorAll('#wm-search-tabs [data-filter]')];

const inspectorEl = document.getElementById('wm-inspector');
const inspFlagEl = document.getElementById('wm-insp-flag');
const inspTitleEl = document.getElementById('wm-insp-title');
const inspSubEl = document.getElementById('wm-insp-sub');
const inspBadgeEl = document.getElementById('wm-insp-badge');
const inspPhotoStatusEl = document.getElementById('wm-insp-photo-status');
const inspImgEl = document.getElementById('wm-insp-img');
const inspCreditEl = document.getElementById('wm-insp-credit');
const inspFactsEl = document.getElementById('wm-insp-facts');
const inspBlurbEl = document.getElementById('wm-insp-blurb');
const inspCitiesWrap = document.getElementById('wm-insp-cities-wrap');
const inspCitiesEl = document.getElementById('wm-insp-cities');
const inspBordersWrap = document.getElementById('wm-insp-borders-wrap');
const inspBordersEl = document.getElementById('wm-insp-borders');
const inspLinksEl = document.getElementById('wm-insp-links');

const lightboxEl = document.getElementById('wm-lightbox');
const lightboxImgEl = document.getElementById('wm-lightbox-img');
const lightboxCaptionEl = document.getElementById('wm-lightbox-caption');
const lightboxCloseBtn = document.getElementById('wm-lightbox-close');

const quizPanelEl = document.getElementById('wm-quiz-panel');
const quizModeBtns = [...document.querySelectorAll('.wm-quiz-tab')];
const quizCatSelect = document.getElementById('wm-quiz-cat');
const quizRegionSelect = document.getElementById('wm-quiz-region');
const quizScoreEl = document.getElementById('wm-quiz-score');
const quizResetBtn = document.getElementById('wm-quiz-reset');
const quizCloseBtn = document.getElementById('wm-quiz-close');
const quizFlagEl = document.getElementById('wm-quiz-flag');
const quizTargetEl = document.getElementById('wm-quiz-target');
const quizSubEl = document.getElementById('wm-quiz-sub');
const quizHintBtn = document.getElementById('wm-quiz-hint');
const quizInspectBtn = document.getElementById('wm-quiz-inspect');
const quizNextBtn = document.getElementById('wm-quiz-next');
const quizChoicesEl = document.getElementById('wm-quiz-choices');
const quizFeedbackEl = document.getElementById('wm-quiz-feedback');

// Application State
const state = {
    loaded: false,
    continents: [],
    countries: [],
    countryByIso2: new Map(),
    cities: [],
    citiesByIso2: new Map(),
    oceans: [],
    rivers: [],
    lakes: [],
    mountains: [],
    volcanoes: [],

    // Projection & Camera
    mode: '3d', // '3d' | '2d'
    viewLon: 20,
    viewLat: -5,
    zoom: 1.0,
    velLon: 0,
    velLat: 0,
    flyTarget: null, // { lon, lat, zoom }

    // Canvas dimensions
    width: 1,
    height: 1,
    dpr: 1,

    // Hover & Selection
    hoveredCountry: null,
    hoverLonLat: null,
    selected: null, // { kind, item }
    hitPoints: [],

    // UI & Layers
    openPop: null,
    preset: 'all', // 'all' | 'political' | 'water' | 'terrain' | 'custom'
    searchFilter: 'all',
    colorMode: 'continent', // 'continent' | 'population' | 'uniform'
    layers: {
        countryLabels: true,
        continentLabels: true,
        cities: true,
        capitalsOnly: false,
        oceans: true,
        rivers: true,
        lakes: true,
        mountains: true,
        volcanoes: true,
        grid: true,
    },

    // Learn / Quiz
    quiz: {
        active: false,
        mode: 'find', // 'find' | 'identify'
        category: 'countries', // countries | flags | nationalities | cities | oceans | water | terrain
        region: 'all',
        target: null, // { kind, item, id, name, continent, lat, lon }
        choices: [],
        answered: false,
        hadWrong: false,
        usedHint: false,
        hintStep: 0,
        wrongItem: null,
        wrongUntilMs: 0,
        boardComplete: false,
        queue: [],
    },
};

// Local persistent mastery store: { "find:countries": { mastered: [...], missed: [...] }, ... }
let masteryStore = {};
let quizAutoTimer = null;
let resetConfirmTimer = null;
let resetConfirmArmed = false;

function loadMasteryStore() {
    try {
        const raw = localStorage.getItem(MASTERY_KEY);
        if (raw) masteryStore = JSON.parse(raw) || {};
    } catch { masteryStore = {}; }
}

function saveMasteryStore() {
    try { localStorage.setItem(MASTERY_KEY, JSON.stringify(masteryStore)); } catch {}
}

function getMasteryKey() {
    return `${state.quiz.mode}:${state.quiz.category}`;
}

function getMasteryBucket() {
    const k = getMasteryKey();
    if (!masteryStore[k]) masteryStore[k] = { mastered: [], missed: [] };
    return masteryStore[k];
}

function getMasteredSet() {
    return new Set(getMasteryBucket().mastered);
}

function isFeatureMastered(kind, item) {
    if (!state.quiz.active) return false;
    const m = getMasteredSet();
    if (!m.size) return false;
    const cat = state.quiz.category;
    if (kind === 'country') {
        if (cat === 'countries' || cat === 'flags') return m.has(`co_${item.iso2}`);
        if (cat === 'nationalities') return m.has(`nat_${item.iso2}`);
        return false;
    }
    if (kind === 'continent') return cat === 'oceans' && m.has(`ct_${item.id}`);
    if (kind === 'ocean') return cat === 'oceans' && m.has(`oc_${item.id}`);
    if (kind === 'city') return cat === 'cities' && m.has(item.id);
    if (kind === 'river' || kind === 'lake') return cat === 'water' && m.has(item.id);
    if (kind === 'mountain') return cat === 'terrain' && m.has(`m_${item.id}`);
    if (kind === 'volcano') return cat === 'terrain' && m.has(`v_${item.id}`);
    return false;
}

function recordMasteryOutcome(targetId, passed) {
    const b = getMasteryBucket();
    if (passed) {
        if (!b.mastered.includes(targetId)) b.mastered.push(targetId);
        b.missed = b.missed.filter((id) => id !== targetId);
    } else {
        b.mastered = b.mastered.filter((id) => id !== targetId);
        if (!b.missed.includes(targetId)) b.missed.push(targetId);
    }
    saveMasteryStore();
}

const infoCache = new Map();
let inspToken = 0;
let activeLightboxUrl = '';
let activeLightboxCaption = '';
let toastTimer = null;

function showToast(msg, type = 'info', ms = 3000) {
    toastEl.textContent = msg;
    toastEl.className = `wm-toast is-show${type === 'ok' ? ' is-ok' : type === 'err' ? ' is-err' : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), ms);
}

// =====================================================================
// Load Static World Atlas
// =====================================================================
async function loadAtlas() {
    try {
        const res = await fetch(ATLAS_URL);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        state.continents = data.continents || [];
        state.countries = data.countries || [];
        state.cities = data.cities || [];
        state.oceans = data.oceans || [];
        state.rivers = data.rivers || [];
        state.lakes = data.lakes || [];
        state.mountains = data.mountains || [];
        state.volcanoes = data.volcanoes || [];

        state.countryByIso2.clear();
        state.citiesByIso2.clear();
        for (const c of state.countries) {
            state.countryByIso2.set(c.iso2, c);
        }
        for (const ct of state.cities) {
            if (!state.citiesByIso2.has(ct.iso2)) state.citiesByIso2.set(ct.iso2, []);
            state.citiesByIso2.get(ct.iso2).push(ct);
        }

        state.loaded = true;
        renderLegend();
        renderSearchList();
    } catch (err) {
        console.error('Failed to load world atlas:', err);
        showToast('Could not load world atlas data.', 'err', 5000);
    }
}

// =====================================================================
// 3D Orthographic & 2D Web Mercator Projections
// =====================================================================
function getGlobeRadius() {
    return Math.min(state.width, state.height) * 0.43 * state.zoom;
}

function project3D(lon, lat) {
    const phi0 = state.viewLat * DEG;
    const phi = lat * DEG;
    const dLam = (lon - state.viewLon) * DEG;
    const sinPhi0 = Math.sin(phi0), cosPhi0 = Math.cos(phi0);
    const sinPhi = Math.sin(phi), cosPhi = Math.cos(phi);
    const cosDLam = Math.cos(dLam);
    const cosC = sinPhi0 * sinPhi + cosPhi0 * cosPhi * cosDLam;

    const R = getGlobeRadius();
    const x = state.width * 0.5 + R * cosPhi * Math.sin(dLam);
    const y = state.height * 0.5 - R * (cosPhi0 * sinPhi - sinPhi0 * cosPhi * cosDLam);
    return { x, y, visible: cosC >= 0, cosC };
}

function project2D(lon, lat, worldOffset = 0) {
    const scale = (state.width / (2 * Math.PI)) * state.zoom;
    const dLon = (lon + worldOffset * 360 - state.viewLon) * DEG;
    const x = state.width * 0.5 + dLon * scale;
    const y = state.height * 0.5 - (mercY(lat) - mercY(state.viewLat)) * scale;
    return { x, y, visible: true, cosC: 1 };
}

function projectPoint(lon, lat) {
    if (state.mode === '3d') {
        const p = project3D(lon, lat);
        return p.visible ? [p.x, p.y] : null;
    }
    // Pick nearest wrapped world copy to viewport center
    const dLon = wrapLon(lon - state.viewLon);
    const scale = (state.width / (2 * Math.PI)) * state.zoom;
    const x = state.width * 0.5 + dLon * DEG * scale;
    const y = state.height * 0.5 - (mercY(lat) - mercY(state.viewLat)) * scale;
    return [x, y];
}

function screenToLonLat(x, y) {
    if (state.mode === '3d') {
        const R = getGlobeRadius();
        const nx = (x - state.width * 0.5) / R;
        const ny = (state.height * 0.5 - y) / R;
        const rho = Math.hypot(nx, ny);
        if (rho > 1) return null;
        if (rho < 1e-6) return { lon: state.viewLon, lat: state.viewLat };
        const c = Math.asin(rho);
        const sinC = Math.sin(c), cosC = Math.cos(c);
        const phi0 = state.viewLat * DEG;
        const lat = Math.asin(clamp(cosC * Math.sin(phi0) + (ny * sinC * Math.cos(phi0)) / rho, -1, 1)) * RAD;
        const lon = wrapLon(state.viewLon + Math.atan2(nx * sinC, rho * Math.cos(phi0) * cosC - ny * Math.sin(phi0) * sinC) * RAD);
        return { lon, lat };
    }
    const scale = (state.width / (2 * Math.PI)) * state.zoom;
    const lon = wrapLon(state.viewLon + ((x - state.width * 0.5) / scale) * RAD);
    const my = mercY(state.viewLat) + (state.height * 0.5 - y) / scale;
    const lat = invMercY(my);
    if (lat < -85 || lat > 85) return null;
    return { lon, lat };
}

// =====================================================================
// Polygon Path Drawing (with clean 3D horizon & 2D dateline handling)
// =====================================================================
function traceRing3D(ring) {
    const n = ring.length;
    if (n < 3) return false;
    const R = getGlobeRadius();
    const cx = state.width * 0.5;
    const cy = state.height * 0.5;
    let anyVisible = false;
    const pts = new Array(n);

    for (let i = 0; i < n; i++) {
        const p = project3D(ring[i][0], ring[i][1]);
        if (p.visible) {
            anyVisible = true;
            pts[i] = [p.x, p.y];
        } else {
            // Project back-hemisphere vertex radially onto the globe horizon rim
            const dx = p.x - cx;
            const dy = p.y - cy;
            const d = Math.hypot(dx, dy) || 1;
            pts[i] = [cx + (dx / d) * (R + 1), cy + (dy / d) * (R + 1)];
        }
    }
    if (!anyVisible) return false;

    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < n; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
    return true;
}

function traceRing2D(ring, worldOffset) {
    const n = ring.length;
    if (n < 3) return false;
    const scale = (state.width / (2 * Math.PI)) * state.zoom;
    const cx = state.width * 0.5;
    const cy = state.height * 0.5;
    const my0 = mercY(state.viewLat);
    let prevLon = ring[0][0];
    let adjLon = prevLon;

    const x0 = cx + (adjLon + worldOffset * 360 - state.viewLon) * DEG * scale;
    const y0 = cy - (mercY(ring[0][1]) - my0) * scale;
    ctx.moveTo(x0, y0);

    for (let i = 1; i < n; i++) {
        let lon = ring[i][0];
        let d = lon - prevLon;
        if (d > 180) lon -= 360;
        else if (d < -180) lon += 360;
        // Keep unwrapped continuous longitude along ring to avoid dateline streaks
        while (lon - adjLon > 180) lon -= 360;
        while (lon - adjLon < -180) lon += 360;
        adjLon = lon;
        prevLon = ring[i][0];

        const x = cx + (adjLon + worldOffset * 360 - state.viewLon) * DEG * scale;
        const y = cy - (mercY(ring[i][1]) - my0) * scale;
        ctx.lineTo(x, y);
    }
    ctx.closePath();
    return true;
}

function drawPolyline(line) {
    const n = line.length;
    if (n < 2) return;
    if (state.mode === '3d') {
        let penDown = false;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
            const p = project3D(line[i][0], line[i][1]);
            if (p.visible) {
                if (!penDown) {
                    ctx.moveTo(p.x, p.y);
                    penDown = true;
                } else {
                    ctx.lineTo(p.x, p.y);
                }
            } else {
                penDown = false;
            }
        }
        ctx.stroke();
        return;
    }

    const scale = (state.width / (2 * Math.PI)) * state.zoom;
    const cx = state.width * 0.5;
    const cy = state.height * 0.5;
    const my0 = mercY(state.viewLat);
    for (const off of [-1, 0, 1]) {
        ctx.beginPath();
        let prevX = null;
        for (let i = 0; i < n; i++) {
            const x = cx + (line[i][0] + off * 360 - state.viewLon) * DEG * scale;
            const y = cy - (mercY(line[i][1]) - my0) * scale;
            if (prevX === null || Math.abs(x - prevX) > state.width * 0.45) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
            prevX = x;
        }
        ctx.stroke();
    }
}

// =====================================================================
// Country Colouring & Legend
// =====================================================================
function getCountryFill(c, isHover, isSelected, quizRole) {
    if (quizRole === 'correct') return 'rgba(52, 211, 153, 0.56)';
    if (quizRole === 'mastered') return 'rgba(16, 185, 129, 0.34)';
    if (quizRole === 'wrong') return 'rgba(248, 113, 113, 0.52)';
    if (quizRole === 'target') return 'rgba(226, 159, 45, 0.56)';
    if (isSelected) return 'rgba(226, 159, 45, 0.45)';

    let baseHex = CONTINENT_COLORS[c.continent] || '#64748b';
    let alpha = isHover ? 0.42 : 0.23;

    if (state.colorMode === 'population') {
        const pop = c.pop || 0;
        if (pop >= 150000000) { baseHex = '#f43f5e'; alpha = isHover ? 0.58 : 0.42; }
        else if (pop >= 50000000) { baseHex = '#fb923c'; alpha = isHover ? 0.52 : 0.36; }
        else if (pop >= 15000000) { baseHex = '#e29f2d'; alpha = isHover ? 0.48 : 0.32; }
        else if (pop >= 3000000) { baseHex = '#38bdf8'; alpha = isHover ? 0.44 : 0.26; }
        else { baseHex = '#64748b'; alpha = isHover ? 0.38 : 0.2; }
    } else if (state.colorMode === 'uniform') {
        baseHex = '#38bdf8';
        alpha = isHover ? 0.34 : 0.16;
    }

    if (state.quiz.active && state.quiz.mode === 'identify' && !state.quiz.answered) {
        alpha *= 0.45;
    } else if (state.preset === 'water' || state.preset === 'terrain') {
        alpha *= isHover ? 0.72 : 0.42;
    }
    return hexToRgba(baseHex, alpha);
}

function renderLegend() {
    legendRowEl.innerHTML = '';
    const items = state.colorMode === 'continent'
        ? Object.entries(CONTINENT_COLORS).filter(([k]) => k !== 'Other')
        : state.colorMode === 'population'
            ? [['150M+', '#f43f5e'], ['50M-150M', '#fb923c'], ['15M-50M', '#e29f2d'], ['3M-15M', '#38bdf8'], ['< 3M', '#64748b']]
            : [['Landmass', '#38bdf8'], ['Rivers & Lakes', '#0ea5e9'], ['Mountains', '#cbd5e1'], ['Volcanoes', '#f97316']];

    for (const [label, col] of items) {
        const span = document.createElement('span');
        span.className = 'wm-legend-item';
        span.innerHTML = `<span class="wm-legend-dot" style="background:${col}"></span>${label}`;
        legendRowEl.appendChild(span);
    }
}

// =====================================================================
// Point-in-Polygon & Feature Hit Testing
// =====================================================================
function pointInRing(lon, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0], yi = ring[i][1];
        const xj = ring[j][0], yj = ring[j][1];
        if (Math.abs(xi - xj) > 180) continue; // skip antimeridian jump edges
        const intersect = ((yi > lat) !== (yj > lat)) &&
            (lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

function findCountryAtLonLat(lon, lat) {
    for (const c of state.countries) {
        if (!c.polys.length) continue;
        const [minLon, minLat, maxLon, maxLat] = c.bbox;
        if (lat < minLat - 0.5 || lat > maxLat + 0.5) continue;
        if (maxLon - minLon < 300 && (lon < minLon - 0.5 || lon > maxLon + 0.5)) continue;
        for (const ring of c.polys) {
            if (pointInRing(lon, lat, ring)) return c;
        }
    }
    return null;
}

function pointToSegDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function findRiverAtScreen(x, y, maxDist = 14) {
    let best = null, bestD = maxDist;
    for (const r of state.rivers) {
        for (const line of r.lines) {
            let prev = null;
            for (const pt of line) {
                const p = projectPoint(pt[0], pt[1]);
                if (p && prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < state.width * 0.4) {
                    const d = pointToSegDist(x, y, prev[0], prev[1], p[0], p[1]);
                    if (d < bestD) { bestD = d; best = r; }
                }
                prev = p;
            }
        }
        const cp = projectPoint(r.lon, r.lat);
        if (cp) {
            const d = Math.hypot(cp[0] - x, cp[1] - y);
            if (d < bestD) { bestD = d; best = r; }
        }
    }
    return best;
}

// =====================================================================
// Canvas Rendering
// =====================================================================
function drawNonOverlappingLabel(text, x, y, font, color, align, placedBoxes, force = false) {
    ctx.font = font;
    const w = ctx.measureText(text).width + 6;
    const h = 13;
    const left = align === 'center' ? x - w * 0.5 : x;
    const top = y - h * 0.7;
    const box = [left, top, left + w, top + h];
    if (!force) {
        for (let i = 0; i < placedBoxes.length; i++) {
            const b = placedBoxes[i];
            if (box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]) return;
        }
    }
    placedBoxes.push(box);
    ctx.textAlign = align;
    ctx.fillStyle = 'rgba(4, 10, 20, 0.78)';
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function drawGrid() {
    ctx.save();
    ctx.lineWidth = 0.8;
    const step = state.zoom > 3 ? 15 : 30;

    // Parallels
    for (let lat = -60; lat <= 60; lat += step) {
        const isEq = lat === 0;
        ctx.strokeStyle = isEq ? 'rgba(226, 159, 45, 0.28)' : 'rgba(148, 163, 184, 0.1)';
        ctx.setLineDash(isEq ? [5, 4] : []);
        const line = [];
        for (let lon = -180; lon <= 180; lon += 6) line.push([lon, lat]);
        drawPolyline(line);
    }

    // Meridians
    ctx.setLineDash([]);
    for (let lon = -180; lon < 180; lon += step) {
        const isPrime = lon === 0;
        ctx.strokeStyle = isPrime ? 'rgba(56, 189, 248, 0.22)' : 'rgba(148, 163, 184, 0.09)';
        const line = [];
        for (let lat = -80; lat <= 80; lat += 6) line.push([lon, lat]);
        drawPolyline(line);
    }
    ctx.restore();
}

function drawCountries(nowMs, placedBoxes) {
    const q = state.quiz;
    const qActive = q.active && Boolean(q.target);
    const hideLabels = q.active;
    const qWrongIso = (qActive && q.wrongItem?.kind === 'country' && nowMs < q.wrongUntilMs) ? q.wrongItem.item.iso2 : null;
    const qTargetIso = (qActive && q.target.kind === 'country') ? q.target.item.iso2 : null;
    const qTargetCont = (qActive && q.target.kind === 'continent') ? q.target.item.name : null;

    const offsets = state.mode === '3d' ? [0] : [-1, 0, 1];

    for (const c of state.countries) {
        const isHover = state.hoveredCountry && state.hoveredCountry.iso2 === c.iso2;
        const isSel = state.selected?.kind === 'country' && state.selected.item.iso2 === c.iso2;

        let quizRole = null;
        if (q.active) {
            const isMastered = isFeatureMastered('country', c)
                || (q.category === 'oceans' && isFeatureMastered('continent', { id: state.continents.find((ct) => ct.name === c.continent)?.id }));
            if (qActive && c.iso2 === qWrongIso) quizRole = 'wrong';
            else if (qActive && c.iso2 === qTargetIso && q.answered && !q.hadWrong && !q.usedHint) quizRole = 'correct';
            else if (qActive && c.iso2 === qTargetIso && (q.mode === 'identify' || q.hintStep >= 2 || q.answered)) quizRole = 'target';
            else if (qActive && qTargetCont && c.continent === qTargetCont && (q.answered || q.mode === 'identify' || q.hintStep >= 2)) {
                quizRole = (q.answered && !q.hadWrong && !q.usedHint) ? 'correct' : 'target';
            } else if (isMastered) {
                quizRole = 'mastered';
            }
        }

        if (c.polys.length) {
            ctx.beginPath();
            let drew = false;
            for (const off of offsets) {
                for (const ring of c.polys) {
                    const ok = state.mode === '3d' ? traceRing3D(ring) : traceRing2D(ring, off);
                    if (ok) drew = true;
                }
            }
            if (drew) {
                ctx.fillStyle = getCountryFill(c, isHover, isSel, quizRole);
                ctx.fill();
                ctx.lineWidth = (quizRole === 'mastered') ? 1.1 : (quizRole || isSel || isHover) ? 1.5 : 0.7;
                ctx.strokeStyle = (quizRole === 'correct' || quizRole === 'mastered')
                    ? '#34d399'
                    : quizRole === 'wrong'
                        ? '#f87171'
                        : (quizRole === 'target' || isSel)
                            ? '#e29f2d'
                            : isHover
                                ? 'rgba(248, 250, 252, 0.75)'
                                : 'rgba(148, 163, 184, 0.32)';
                ctx.stroke();
            }
        }

        // Microstate clickable dot (Singapore, Mauritius, Malta, Bahrain, Maldives, etc.)
        if (c.isMicro && (state.zoom >= 1.5 || quizRole || isSel)) {
            const p = projectPoint(c.lon, c.lat);
            if (p && p[0] > -15 && p[0] < state.width + 15 && p[1] > -15 && p[1] < state.height + 15) {
                const r = (quizRole || isSel || isHover) ? 5.5 : 3.2;
                ctx.fillStyle = (quizRole === 'correct' || quizRole === 'mastered') ? '#34d399' : quizRole === 'wrong' ? '#f87171' : (quizRole === 'target' || isSel) ? '#e29f2d' : (CONTINENT_COLORS[c.continent] || '#38bdf8');
                ctx.beginPath();
                ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#040c18';
                ctx.lineWidth = 1;
                ctx.stroke();
                state.hitPoints.push({ x: p[0], y: p[1], r: 12, kind: 'country', item: c, priority: 2 });
            }
        }
    }

    // Country labels (zoom-tiered so map stays crisp; show mastered green labels during quiz)
    if (state.layers.countryLabels) {
        const minArea = state.zoom >= 4.5 ? 0 : state.zoom >= 2.6 ? 25000 : state.zoom >= 1.6 ? 180000 : 850000;
        for (const c of state.countries) {
            const isSel = state.selected?.kind === 'country' && state.selected.item.iso2 === c.iso2;
            const isQTarget = qActive && q.answered && c.iso2 === qTargetIso;
            const isMastered = q.active && isFeatureMastered('country', c);
            if (isQTarget) continue; // drawn cleanly once by drawQuizOverlay
            if (hideLabels && !isMastered) continue;
            if (!isSel && !isQTarget && !isMastered && c.area < minArea) continue;
            const p = projectPoint(c.lon, c.lat);
            if (!p || p[0] < -30 || p[0] > state.width + 30 || p[1] < -20 || p[1] > state.height + 20) continue;
            const col = (isQTarget || isMastered) ? '#6ee7b7' : isSel ? '#ffd37a' : 'rgba(226, 232, 240, 0.85)';
            const font = (isSel || isQTarget) ? '700 11.5px system-ui, sans-serif' : '500 10px system-ui, sans-serif';
            drawNonOverlappingLabel(c.name, p[0], p[1], font, col, 'center', placedBoxes, isSel || isQTarget);
        }
    }
}

function drawLakes(nowMs, placedBoxes) {
    const q = state.quiz;
    const hideLabels = q.active;
    const offsets = state.mode === '3d' ? [0] : [-1, 0, 1];
    const isWaterFocus = state.preset === 'water';

    for (const lk of state.lakes) {
        const isSel = state.selected?.kind === 'lake' && state.selected.item.id === lk.id;
        const isQTarget = q.active && q.target?.kind === 'lake' && q.target.item.id === lk.id;
        const isQWrong = q.active && q.wrongItem?.kind === 'lake' && q.wrongItem.item.id === lk.id && nowMs < q.wrongUntilMs;
        const isMastered = isFeatureMastered('lake', lk);
        const highlight = isSel || (isQTarget && (q.answered || q.mode === 'identify' || q.hintStep >= 2)) || isQWrong;

        if (lk.polys && lk.polys.length) {
            ctx.beginPath();
            let drew = false;
            for (const off of offsets) {
                for (const ring of lk.polys) {
                    const ok = state.mode === '3d' ? traceRing3D(ring) : traceRing2D(ring, off);
                    if (ok) drew = true;
                }
            }
            if (drew) {
                ctx.fillStyle = ((isQTarget && q.answered && !q.hadWrong && !q.usedHint) || isMastered) ? 'rgba(52, 211, 153, 0.72)' : isQWrong ? 'rgba(248, 113, 113, 0.78)' : highlight ? 'rgba(226, 159, 45, 0.78)' : (isWaterFocus ? 'rgba(14, 165, 233, 0.78)' : 'rgba(14, 165, 233, 0.6)');
                ctx.fill();
                ctx.strokeStyle = isMastered ? '#34d399' : highlight ? '#ffd37a' : (isWaterFocus ? '#7dd3fc' : 'rgba(125, 211, 252, 0.72)');
                ctx.lineWidth = (highlight || isMastered) ? 1.6 : (isWaterFocus ? 1.1 : 0.8);
                ctx.stroke();
            }
        }

        const p = projectPoint(lk.lon, lk.lat);
        if (!p || p[0] < -20 || p[0] > state.width + 20 || p[1] < -20 || p[1] > state.height + 20) continue;
        // Avoid dot clutter over polygons at 1.0x; draw marker dot only when water-focused, no polygon, or highlighted
        if (!lk.polys || !lk.polys.length || highlight || isMastered || (isWaterFocus && state.zoom < 2.2)) {
            ctx.fillStyle = isMastered ? '#34d399' : highlight ? '#e29f2d' : '#38bdf8';
            ctx.beginPath();
            ctx.arc(p[0], p[1], highlight ? 4.8 : (isMastered ? 3.8 : 2.6), 0, Math.PI * 2);
            ctx.fill();
        }
        state.hitPoints.push({ x: p[0], y: p[1], r: 14, kind: 'lake', item: lk, priority: 2 });
        if ((!hideLabels && (state.zoom >= 2.0 || isWaterFocus || highlight)) || isMastered) {
            drawNonOverlappingLabel(lk.name, p[0], p[1] - 6, '500 9.5px system-ui, sans-serif', isMastered ? '#6ee7b7' : highlight ? '#ffd37a' : '#7dd3fc', 'center', placedBoxes, highlight);
        }
    }
}

function drawRivers(nowMs, placedBoxes) {
    const q = state.quiz;
    const hideLabels = q.active;
    const isWaterFocus = state.preset === 'water';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const r of state.rivers) {
        const isSel = state.selected?.kind === 'river' && state.selected.item.id === r.id;
        const isQTarget = q.active && q.target?.kind === 'river' && q.target.item.id === r.id;
        const isQWrong = q.active && q.wrongItem?.kind === 'river' && q.wrongItem.item.id === r.id && nowMs < q.wrongUntilMs;
        const isMastered = isFeatureMastered('river', r);

        const highlight = isSel || (isQTarget && (q.answered || q.mode === 'identify' || q.hintStep >= 2)) || isQWrong;
        ctx.strokeStyle = isQWrong ? '#f87171' : ((isQTarget && q.answered && !q.hadWrong && !q.usedHint) || isMastered) ? '#34d399' : highlight ? '#e29f2d' : (isWaterFocus ? 'rgba(56, 189, 248, 0.88)' : 'rgba(56, 189, 248, 0.68)');
        ctx.lineWidth = (highlight || isMastered) ? 2.5 : (isWaterFocus ? (state.zoom > 2 ? 2.2 : 1.65) : (state.zoom > 2.5 ? 1.6 : 1.15));

        for (const line of r.lines) {
            drawPolyline(line);
        }

        const p = projectPoint(r.lon, r.lat);
        if (p && p[0] > -20 && p[0] < state.width + 20 && p[1] > -20 && p[1] < state.height + 20) {
            state.hitPoints.push({ x: p[0], y: p[1], r: 14, kind: 'river', item: r, priority: 2 });
            if ((!hideLabels && (state.zoom >= 1.9 || (isWaterFocus && (state.zoom >= 1.1 || r.lengthKm >= 3500)) || highlight)) || isMastered) {
                drawNonOverlappingLabel(r.name, p[0], p[1] - 5, 'italic 9.5px system-ui, sans-serif', isMastered ? '#6ee7b7' : highlight ? '#ffd37a' : '#7dd3fc', 'center', placedBoxes, highlight);
            }
        }
    }
    ctx.restore();
}

function drawMountainsAndVolcanoes(nowMs, placedBoxes) {
    const q = state.quiz;
    const hideLabels = q.active;
    const isTerrainFocus = state.preset === 'terrain';
    const isTerrainQuiz = q.active && q.category === 'terrain';

    const drawMarker = (item, kind) => {
        const isSel = state.selected?.kind === kind && state.selected.item.id === item.id;
        const isQTarget = q.active && q.target?.kind === kind && q.target.item.id === item.id;
        const isQWrong = q.active && q.wrongItem?.kind === kind && q.wrongItem.item.id === item.id && nowMs < q.wrongUntilMs;
        const isMastered = isFeatureMastered(kind, item);
        const highlight = isSel || (isQTarget && (q.answered || q.mode === 'identify' || q.hintStep >= 2)) || isQWrong;

        // Keep 1.0x world view crisp: show iconic highest peaks/volcanoes at 1.0x, reveal all on zoom or Terrain preset/quiz
        if (!highlight && !isMastered && !isTerrainFocus && !isTerrainQuiz && state.zoom < 1.55) {
            if (kind === 'mountain' && item.elevationM < 5600) return;
            if (kind === 'volcano' && item.elevationM < 3700 && !['vesuvius', 'etna', 'kilauea', 'krakatoa', 'eyjafjallajokull', 'santorini'].includes(item.id)) return;
        }

        const p = projectPoint(item.lon, item.lat);
        if (!p || p[0] < -20 || p[0] > state.width + 20 || p[1] < -20 || p[1] > state.height + 20) return;
        const [x, y] = p;

        const sz = highlight ? 7.5 : (isMastered || isTerrainFocus ? 6.2 : (state.zoom > 2 ? 5.4 : 4.2));
        ctx.beginPath();
        ctx.moveTo(x, y - sz);
        ctx.lineTo(x + sz * 0.9, y + sz * 0.78);
        ctx.lineTo(x - sz * 0.9, y + sz * 0.78);
        ctx.closePath();

        if (kind === 'volcano') {
            ctx.fillStyle = isQWrong ? '#f87171' : ((isQTarget && q.answered && !q.hadWrong && !q.usedHint) || isMastered) ? '#34d399' : highlight ? '#e29f2d' : '#f97316';
            ctx.fill();
            ctx.strokeStyle = '#040c18';
            ctx.lineWidth = 1;
            ctx.stroke();
            // Magma spark tip
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(x, y - sz + 1.5, Math.max(1.2, sz * 0.22), 0, Math.PI * 2);
            ctx.fill();
        } else {
            ctx.fillStyle = isQWrong ? '#f87171' : ((isQTarget && q.answered && !q.hadWrong && !q.usedHint) || isMastered) ? '#34d399' : highlight ? '#e29f2d' : '#94a3b8';
            ctx.fill();
            ctx.strokeStyle = '#040c18';
            ctx.lineWidth = 1;
            ctx.stroke();
            // Crisp snow-capped peak apex
            ctx.beginPath();
            ctx.moveTo(x, y - sz);
            ctx.lineTo(x + sz * 0.36, y - sz * 0.28);
            ctx.lineTo(x - sz * 0.36, y - sz * 0.28);
            ctx.closePath();
            ctx.fillStyle = '#f8fafc';
            ctx.fill();
        }

        state.hitPoints.push({ x, y, r: 14, kind, item, priority: 1 });
        if ((!hideLabels && (state.zoom >= 1.75 || isTerrainFocus || highlight)) || isMastered) {
            const col = isMastered ? '#6ee7b7' : highlight ? '#ffd37a' : (kind === 'volcano' ? '#fdba74' : '#e2e8f0');
            drawNonOverlappingLabel(item.name, x + sz + 4, y + 3, '500 9.5px system-ui, sans-serif', col, 'left', placedBoxes, highlight);
        }
    };

    if (state.layers.mountains) {
        for (const m of state.mountains) drawMarker(m, 'mountain');
    }
    if (state.layers.volcanoes) {
        for (const v of state.volcanoes) drawMarker(v, 'volcano');
    }
}

function drawCities(nowMs, placedBoxes) {
    const q = state.quiz;
    const hideLabels = q.active;
    const isCityQuiz = q.active && q.category === 'cities';

    for (const ct of state.cities) {
        if (state.layers.capitalsOnly && !ct.isCapital) continue;
        const isSel = state.selected?.kind === 'city' && state.selected.item.id === ct.id;
        const isQTarget = q.active && q.target?.kind === 'city' && q.target.item.id === ct.id;
        const isQWrong = q.active && q.wrongItem?.kind === 'city' && q.wrongItem.item.id === ct.id && nowMs < q.wrongUntilMs;
        const isMastered = isFeatureMastered('city', ct);
        const forceShow = isSel || isQTarget || isQWrong || isMastered;

        // Clean zoom-tiered city density so 1.0x world view stays readable
        if (!forceShow) {
            if (isCityQuiz) {
                if (!ct.isCapital && ct.pop < 2500000) continue;
            } else if (state.zoom < 1.55) {
                if (!(ct.isCapital && ct.pop >= 4500000) && ct.pop < 9500000) continue;
            } else if (state.zoom < 2.5) {
                if (!ct.isCapital && ct.pop < 2500000) continue;
            } else if (state.zoom < 4.0) {
                if (!ct.isCapital && ct.rank > 2) continue;
            }
        }

        const p = projectPoint(ct.lon, ct.lat);
        if (!p || p[0] < -15 || p[0] > state.width + 15 || p[1] < -15 || p[1] > state.height + 15) continue;
        const [x, y] = p;
        const highlight = isSel || (isQTarget && (q.answered || q.mode === 'identify' || q.hintStep >= 2)) || isQWrong;

        const r = highlight ? 5.2 : (isMastered ? 4.0 : (ct.isCapital ? (state.zoom > 2 ? 3.3 : 2.5) : 2.0));
        ctx.fillStyle = isQWrong ? '#f87171' : ((isQTarget && q.answered && !q.hadWrong && !q.usedHint) || isMastered) ? '#34d399' : highlight ? '#e29f2d' : (ct.isCapital ? '#fde68a' : '#f8fafc');
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        if (ct.isCapital || highlight || isMastered) {
            ctx.strokeStyle = '#040c18';
            ctx.lineWidth = 1;
            ctx.stroke();
        }

        state.hitPoints.push({ x, y, r: 12, kind: 'city', item: ct, priority: 1 });
        if ((!hideLabels && (state.zoom >= 2.0 || (ct.isCapital && ct.pop >= 6000000 && state.zoom >= 1.15) || forceShow)) || isMastered) {
            const col = isMastered ? '#6ee7b7' : highlight ? '#ffd37a' : (ct.isCapital ? '#fef08a' : '#cbd5e1');
            drawNonOverlappingLabel(ct.name, x + r + 4, y + 3, '500 9.5px system-ui, sans-serif', col, 'left', placedBoxes, isSel || isQTarget);
        }
    }
}

function drawOceansAndContinents(nowMs, placedBoxes) {
    const q = state.quiz;
    const hideLabels = q.active;
    const isWaterFocus = state.preset === 'water';

    if (state.layers.oceans) {
        for (const o of state.oceans) {
            const isSel = state.selected?.kind === 'ocean' && state.selected.item.id === o.id;
            const isQTarget = q.active && q.target?.kind === 'ocean' && q.target.item.id === o.id;
            const isMastered = isFeatureMastered('ocean', o);
            const highlight = isSel || (isQTarget && (q.answered || q.mode === 'identify' || q.hintStep >= 2));
            if (o.kind === 'sea' && state.zoom < 1.35 && !isWaterFocus && !highlight && !isMastered) continue;
            const p = projectPoint(o.lon, o.lat);
            if (!p || p[0] < -40 || p[0] > state.width + 40 || p[1] < -20 || p[1] > state.height + 20) continue;

            state.hitPoints.push({ x: p[0], y: p[1], r: o.kind === 'ocean' ? 42 : 24, kind: 'ocean', item: o, priority: 4 });
            if (!hideLabels || isMastered) {
                const font = o.kind === 'ocean' ? 'italic 600 11px system-ui, sans-serif' : 'italic 500 9.5px system-ui, sans-serif';
                const col = isMastered ? '#34d399' : highlight ? '#ffd37a' : (isWaterFocus ? 'rgba(125, 211, 252, 0.85)' : 'rgba(125, 211, 252, 0.58)');
                drawNonOverlappingLabel(o.name.toUpperCase(), p[0], p[1], font, col, 'center', placedBoxes, highlight);
            }
        }
    }

    if (state.layers.continentLabels && !hideLabels && state.zoom < 2.3) {
        for (const ct of state.continents) {
            const p = projectPoint(ct.lon, ct.lat);
            if (!p || p[0] < -40 || p[0] > state.width + 40 || p[1] < -20 || p[1] > state.height + 20) continue;
            const col = hexToRgba(ct.color, 0.72);
            drawNonOverlappingLabel(ct.name.toUpperCase(), p[0], p[1], '700 12px system-ui, sans-serif', col, 'center', placedBoxes, false);
        }
    }
}

function drawQuizOverlay(nowMs, placedBoxes) {
    const q = state.quiz;
    if (!q.active || !q.target) return;
    const t = q.target;
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.006);

    // Pulsing ring on target during Identify or Reveal
    if (!q.answered && (q.mode === 'identify' || q.hintStep >= 2)) {
        const p = projectPoint(t.lon, t.lat);
        if (p) {
            ctx.save();
            ctx.strokeStyle = '#e29f2d';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(p[0], p[1], 14 + pulse * 8, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }

    // Wrong tap flash label
    if (q.wrongItem && nowMs < q.wrongUntilMs) {
        const wp = projectPoint(q.wrongItem.item.lon, q.wrongItem.item.lat);
        if (wp) {
            drawNonOverlappingLabel(q.wrongItem.item.name, wp[0], wp[1] - 10, '700 11.5px system-ui, sans-serif', '#fca5a5', 'center', placedBoxes, true);
        }
    }

    // Revealed answer label
    if (q.answered) {
        const p = projectPoint(t.lon, t.lat);
        if (p) {
            const col = (!q.hadWrong && !q.usedHint) ? '#34d399' : '#ffd37a';
            drawNonOverlappingLabel(t.name, p[0], p[1] - 10, '700 12.5px system-ui, sans-serif', col, 'center', placedBoxes, true);
        }
    }
}

// =====================================================================
// Main 60fps Frame Loop
// =====================================================================
let lastMs = performance.now();
function frame(nowMs) {
    const dt = clamp((nowMs - lastMs) / 1000, 0, 0.1);
    lastMs = nowMs;

    // Smooth fly-to animation
    if (state.flyTarget) {
        const step = 1 - Math.exp(-7.5 * dt);
        const dLon = wrapLon(state.flyTarget.lon - state.viewLon);
        const dLat = state.flyTarget.lat - state.viewLat;
        const dZoom = state.flyTarget.zoom - state.zoom;
        state.viewLon = wrapLon(state.viewLon + dLon * step);
        state.viewLat = clamp(state.viewLat + dLat * step, -82, 82);
        state.zoom = clamp(state.zoom + dZoom * step, 0.85, 24);
        if (Math.abs(dLon) < 0.08 && Math.abs(dLat) < 0.08 && Math.abs(dZoom) < 0.015) {
            state.viewLon = state.flyTarget.lon;
            state.viewLat = state.flyTarget.lat;
            state.zoom = state.flyTarget.zoom;
            state.flyTarget = null;
        }
    } else if (!pointer.dragging && (Math.abs(state.velLon) > 0.05 || Math.abs(state.velLat) > 0.05)) {
        state.viewLon = wrapLon(state.viewLon + state.velLon * dt);
        state.viewLat = clamp(state.viewLat + state.velLat * dt, -82, 82);
        const damp = Math.exp(-6.5 * dt);
        state.velLon *= damp;
        state.velLat *= damp;
    }

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    const W = state.width, H = state.height;

    // Space / Ocean Backdrop
    ctx.fillStyle = state.mode === '3d' ? '#030914' : '#061529';
    ctx.fillRect(0, 0, W, H);

    state.hitPoints = [];
    const placedBoxes = [];

    if (state.mode === '3d') {
        const cx = W * 0.5, cy = H * 0.5, R = getGlobeRadius();

        // Subtle atmospheric limb halo
        const atmo = ctx.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.12);
        atmo.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
        atmo.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = atmo;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 1.12, 0, Math.PI * 2);
        ctx.fill();

        // Deep Ocean Sphere Fill
        const oceanGrad = ctx.createRadialGradient(cx - R * 0.28, cy - R * 0.28, R * 0.1, cx, cy, R);
        oceanGrad.addColorStop(0, '#0e2c4e');
        oceanGrad.addColorStop(0.65, '#081b33');
        oceanGrad.addColorStop(1, '#040e1d');
        ctx.fillStyle = oceanGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.fill();

        // Clip all globe layers cleanly to sphere circle
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.clip();

        if (state.loaded) {
            if (state.layers.grid) drawGrid();
            drawCountries(nowMs, placedBoxes);
            if (state.layers.lakes) drawLakes(nowMs, placedBoxes);
            if (state.layers.rivers) drawRivers(nowMs, placedBoxes);
            drawMountainsAndVolcanoes(nowMs, placedBoxes);
            if (state.layers.cities) drawCities(nowMs, placedBoxes);
            drawOceansAndContinents(nowMs, placedBoxes);
            if (state.quiz.active) drawQuizOverlay(nowMs, placedBoxes);
        }

        ctx.restore();

        // Crisp globe rim
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.stroke();
    } else {
        // 2D Web Mercator Map
        if (state.loaded) {
            if (state.layers.grid) drawGrid();
            drawCountries(nowMs, placedBoxes);
            if (state.layers.lakes) drawLakes(nowMs, placedBoxes);
            if (state.layers.rivers) drawRivers(nowMs, placedBoxes);
            drawMountainsAndVolcanoes(nowMs, placedBoxes);
            if (state.layers.cities) drawCities(nowMs, placedBoxes);
            drawOceansAndContinents(nowMs, placedBoxes);
            if (state.quiz.active) drawQuizOverlay(nowMs, placedBoxes);
        }
    }

    zoomValEl.textContent = `${state.zoom.toFixed(1)}x`;
    requestAnimationFrame(frame);
}

// =====================================================================
// Pointer Panning, Pinch Zoom, Hover & Click-to-Inspect / Quiz Tap
// =====================================================================
const pointer = {
    active: new Map(),
    dragging: false,
    didMultiTouch: false,
    suppressTapUntil: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    moved: 0,
    pinchDist: 0,
    pinchZoom: 1,
};

canvas.addEventListener('pointerdown', (e) => {
    closePopovers();
    canvas.setPointerCapture(e.pointerId);
    pointer.active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    state.flyTarget = null;

    if (pointer.active.size === 1) {
        pointer.didMultiTouch = false;
        pointer.dragging = true;
        pointer.lastX = e.clientX;
        pointer.lastY = e.clientY;
        pointer.lastTime = performance.now();
        pointer.moved = 0;
        state.velLon = 0;
        state.velLat = 0;
        canvas.classList.add('is-dragging');
    } else if (pointer.active.size >= 2) {
        pointer.didMultiTouch = true;
        const pts = [...pointer.active.values()];
        pointer.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        pointer.pinchZoom = state.zoom;
        pointer.dragging = false;
    }
});

function pickHoverFeature(lx, ly, ll) {
    let bestHit = null, bestScore = Infinity;
    for (const h of state.hitPoints) {
        const d = Math.hypot(h.x - lx, h.y - ly);
        if (d <= h.r) {
            const score = d + h.priority * 4;
            if (score < bestScore) { bestScore = score; bestHit = h; }
        }
    }
    if (bestHit && bestHit.priority <= 2) return bestHit;
    if (state.layers.rivers) {
        const riv = findRiverAtScreen(lx, ly, 10);
        if (riv) return { kind: 'river', item: riv };
    }
    if (ll) {
        const c = findCountryAtLonLat(ll.lon, ll.lat);
        if (c) return { kind: 'country', item: c };
    }
    if (bestHit) return bestHit;
    return null;
}

const KIND_META = {
    country: { label: '', color: '#e29f2d' },
    city: { label: 'City', color: '#fde68a' },
    ocean: { label: 'Water', color: '#38bdf8' },
    river: { label: 'River', color: '#38bdf8' },
    lake: { label: 'Lake', color: '#38bdf8' },
    mountain: { label: 'Mountain', color: '#e2e8f0' },
    volcano: { label: 'Volcano', color: '#f97316' },
};

canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;

    // Live hover readout + pointer cursor on desktop mouse/pen when not dragging
    if (!pointer.dragging && e.pointerType !== 'touch' && state.loaded) {
        const ll = screenToLonLat(lx, ly);
        state.hoverLonLat = ll;
        const hideHover = state.quiz.active;
        if (ll) {
            const feat = hideHover ? null : pickHoverFeature(lx, ly, ll);
            state.hoveredCountry = feat?.kind === 'country' ? feat.item : (hideHover ? findCountryAtLonLat(ll.lon, ll.lat) : null);
            canvas.classList.toggle('is-hover-feature', Boolean(feat) || (hideHover && Boolean(state.hoveredCountry)));
            coordsSepEl.hidden = false;
            coordsValEl.hidden = false;
            coordsValEl.textContent = `${ll.lat.toFixed(1)}°, ${ll.lon.toFixed(1)}°`;
            if (hideHover) {
                hoverDotEl.style.background = '#e29f2d';
                hoverNameEl.textContent = 'Quiz Active';
                hoverKindEl.hidden = true;
            } else if (feat) {
                const km = KIND_META[feat.kind] || { label: '', color: '#e29f2d' };
                hoverDotEl.style.background = km.color;
                hoverNameEl.textContent = feat.item.name;
                const kLabel = feat.kind === 'city' && feat.item.isCapital ? 'Capital' : km.label;
                hoverKindEl.textContent = kLabel;
                hoverKindEl.hidden = !kLabel;
            } else {
                hoverDotEl.style.background = '#38bdf8';
                hoverNameEl.textContent = 'Ocean';
                hoverKindEl.hidden = true;
            }
        } else {
            state.hoveredCountry = null;
            canvas.classList.remove('is-hover-feature');
            hoverDotEl.style.background = '#e29f2d';
            hoverNameEl.textContent = 'Earth';
            hoverKindEl.hidden = true;
            coordsSepEl.hidden = true;
            coordsValEl.hidden = true;
        }
    }

    if (!pointer.active.has(e.pointerId)) return;
    pointer.active.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointer.active.size >= 2) {
        pointer.didMultiTouch = true;
        const pts = [...pointer.active.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pointer.pinchDist > 10 && dist > 10) {
            const maxZ = state.mode === '3d' ? 12 : 24;
            state.zoom = clamp(pointer.pinchZoom * (dist / pointer.pinchDist), 0.85, maxZ);
        }
        return;
    }

    if (!pointer.dragging) return;
    const dx = e.clientX - pointer.lastX;
    const dy = e.clientY - pointer.lastY;
    const now = performance.now();
    const dt = Math.max(0.004, (now - pointer.lastTime) / 1000);
    pointer.moved += Math.hypot(dx, dy);

    let dLon, dLat;
    if (state.mode === '3d') {
        const degPerPx = 115 / getGlobeRadius();
        dLon = -dx * degPerPx;
        dLat = dy * degPerPx;
    } else {
        const scale = (state.width / (2 * Math.PI)) * state.zoom;
        dLon = -(dx / scale) * RAD;
        const my = mercY(state.viewLat) + dy / scale;
        dLat = invMercY(my) - state.viewLat;
    }

    state.viewLon = wrapLon(state.viewLon + dLon);
    state.viewLat = clamp(state.viewLat + dLat, -82, 82);
    state.velLon = clamp(dLon / dt, -220, 220);
    state.velLat = clamp(dLat / dt, -160, 160);

    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;
    pointer.lastTime = now;
});

function handlePointerUp(e) {
    const now = performance.now();
    const wasTap =
        !pointer.didMultiTouch &&
        now >= pointer.suppressTapUntil &&
        pointer.active.size === 1 &&
        pointer.moved < 8 &&
        e.type === 'pointerup';

    pointer.active.delete(e.pointerId);

    if (pointer.active.size === 0) {
        if (pointer.didMultiTouch) {
            pointer.suppressTapUntil = now + 260;
        }
        pointer.didMultiTouch = false;
        pointer.dragging = false;
        canvas.classList.remove('is-dragging');
    } else if (pointer.active.size === 1) {
        const rem = [...pointer.active.values()][0];
        pointer.lastX = rem.x;
        pointer.lastY = rem.y;
        pointer.lastTime = now;
        pointer.dragging = true;
    }

    if (wasTap && state.loaded) {
        const rect = canvas.getBoundingClientRect();
        handleCanvasTap(e.clientX - rect.left, e.clientY - rect.top);
    }
}
canvas.addEventListener('pointerup', handlePointerUp);
canvas.addEventListener('pointercancel', handlePointerUp);

canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.flyTarget = null;
    const factor = e.deltaY > 0 ? 0.87 : 1.15;
    const maxZ = state.mode === '3d' ? 12 : 24;
    const nextZ = clamp(state.zoom * factor, 0.85, maxZ);

    // In 2D mode, keep the geographic point under the cursor anchored while zooming
    if (state.mode === '2d' && nextZ !== state.zoom) {
        const rect = canvas.getBoundingClientRect();
        const lx = e.clientX - rect.left;
        const ly = e.clientY - rect.top;
        const before = screenToLonLat(lx, ly);
        state.zoom = nextZ;
        if (before) {
            const scale = (state.width / (2 * Math.PI)) * state.zoom;
            state.viewLon = wrapLon(before.lon - ((lx - state.width * 0.5) / scale) * RAD);
            const myTarget = mercY(before.lat) - (state.height * 0.5 - ly) / scale;
            state.viewLat = clamp(invMercY(myTarget), -82, 82);
        }
    } else {
        state.zoom = nextZ;
    }
}, { passive: false });

canvas.addEventListener('dblclick', (e) => {
    if (!state.loaded || performance.now() < pointer.suppressTapUntil) return;
    const rect = canvas.getBoundingClientRect();
    const ll = screenToLonLat(e.clientX - rect.left, e.clientY - rect.top);
    if (!ll) return;
    const maxZ = state.mode === '3d' ? 12 : 24;
    flyTo(ll.lon, ll.lat, clamp(state.zoom * 1.9, 1.4, maxZ));
});

function handleCanvasTap(x, y) {
    if (state.quiz.active) {
        if (state.quiz.mode === 'find' && !state.quiz.answered) {
            handleQuizFindTap(x, y);
        }
        return;
    }

    // 1. Check crisp point markers (cities, mountains, volcanoes, microstates, lakes)
    let bestHit = null, bestScore = Infinity;
    for (const h of state.hitPoints) {
        const d = Math.hypot(h.x - x, h.y - y);
        if (d <= h.r) {
            const score = d + h.priority * 4;
            if (score < bestScore) { bestScore = score; bestHit = h; }
        }
    }
    if (bestHit && bestHit.priority <= 2) {
        openInspector(bestHit.kind, bestHit.item);
        return;
    }

    // 2. Check river polylines if layer visible
    if (state.layers.rivers) {
        const riv = findRiverAtScreen(x, y, 11);
        if (riv) {
            openInspector('river', riv);
            return;
        }
    }

    // 3. Check country polygons
    const ll = screenToLonLat(x, y);
    if (ll) {
        const country = findCountryAtLonLat(ll.lon, ll.lat);
        if (country) {
            openInspector('country', country);
            return;
        }
    }

    // 4. Ocean label hit
    if (bestHit) {
        openInspector(bestHit.kind, bestHit.item);
        return;
    }

    if (inspectorEl.classList.contains('is-open')) {
        closeInspector();
    }
}

// =====================================================================
// Fly-To Helper (accounts for desktop right inspector & mobile bottom sheet / quiz)
// =====================================================================
function flyTo(lon, lat, zoom = null, quizOffset = false, forInspector = false) {
    const z = zoom !== null ? zoom : Math.max(state.zoom, 2.0);
    const maxZ = state.mode === '3d' ? 12 : 24;
    const clampedZ = clamp(z, 0.9, maxZ);
    let lonAdj = lon;
    let latAdj = lat;

    if (quizOffset) {
        latAdj = lat - (state.mode === '3d' ? 16 / clampedZ : 22 / clampedZ);
    } else if (forInspector) {
        if (state.width >= 768) {
            // Shift camera slightly east so target lands centered left of the 370px drawer
            const degShift = state.mode === '3d' ? (16 / clampedZ) : ((185 / ((state.width / (2 * Math.PI)) * clampedZ)) * RAD);
            lonAdj = lon + degShift;
        } else {
            // Shift camera south on mobile so target sits squarely in the top visible half above the bottom sheet
            latAdj = lat - (state.mode === '3d' ? 28 / clampedZ : 36 / clampedZ);
        }
    }
    state.flyTarget = { lon: wrapLon(lonAdj), lat: clamp(latAdj, -80, 80), zoom: clampedZ };
}

function flyToCountry(c, quizOffset = false, forInspector = false) {
    const spanLon = Math.min(180, Math.abs(c.bbox[2] - c.bbox[0]));
    const spanLat = Math.abs(c.bbox[3] - c.bbox[1]);
    const span = Math.max(spanLon, spanLat, 4);
    const desiredZoom = state.mode === '3d'
        ? clamp(55 / span, 1.3, 6.5)
        : clamp(130 / span, 1.5, 9.0);
    flyTo(c.lon, c.lat, desiredZoom, quizOffset, forInspector);
}

// =====================================================================
// Object Inspector & Wikimedia Photo Lookup
// =====================================================================
function closeInspector() {
    inspectorEl.classList.remove('is-open');
    inspectorEl.setAttribute('aria-hidden', 'true');
    stageEl.classList.remove('has-inspector');
    state.selected = null;
}

function addFact(label, value, wide = false) {
    if (!value || String(value).trim() === '') return;
    const div = document.createElement('div');
    if (wide) div.className = 'is-wide';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    div.appendChild(dt);
    div.appendChild(dd);
    inspFactsEl.appendChild(div);
}

function openInspector(kind, item) {
    state.selected = { kind, item };
    searchDrawer.classList.remove('is-open');
    searchDrawer.setAttribute('aria-hidden', 'true');

    inspTitleEl.textContent = item.name;
    inspFactsEl.innerHTML = '';
    inspCitiesWrap.hidden = true;
    inspCitiesEl.innerHTML = '';
    inspBordersWrap.hidden = true;
    inspBordersEl.innerHTML = '';
    inspBlurbEl.hidden = true;
    inspBlurbEl.textContent = '';
    inspLinksEl.hidden = true;
    inspLinksEl.innerHTML = '';

    // Flag icon
    const iso2 = kind === 'country' ? item.iso2 : (kind === 'city' ? item.iso2 : '');
    if (iso2) {
        inspFlagEl.src = flagUrl(iso2);
        inspFlagEl.alt = `${item.name} flag`;
        inspFlagEl.hidden = false;
    } else {
        inspFlagEl.hidden = true;
    }

    if (kind === 'country') {
        inspSubEl.textContent = item.subregion || item.continent;
        inspBadgeEl.textContent = `${item.iso2} · ${item.continent}`;
        if (item.official && item.official !== item.name) addFact('Official Name', item.official, true);
        addFact('Capital', item.capitals?.length ? item.capitals.join(', ') : 'None');
        addFact('Nationality', item.demonym || 'N/A');
        addFact('Population', formatNumber(item.pop));
        addFact('Area', item.area ? `${Math.round(item.area).toLocaleString()} km²` : 'N/A');
        if (item.pop && item.area > 0) addFact('Density', `${Math.round(item.pop / item.area).toLocaleString()} / km²`);
        addFact('Coastline', item.landlocked ? 'Landlocked' : 'Coastal / Island');
        if (item.languages?.length) addFact('Languages', item.languages.join(', '), true);
        if (item.currencies?.length) addFact('Currency', item.currencies.join(', '), true);

        const cities = state.citiesByIso2.get(item.iso2) || [];
        if (cities.length) {
            inspCitiesWrap.hidden = false;
            for (const ct of cities.slice(0, 12)) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'wm-tag-btn';
                btn.textContent = ct.isCapital ? `${ct.name} (Capital)` : ct.name;
                btn.addEventListener('click', () => {
                    flyTo(ct.lon, ct.lat, state.mode === '3d' ? 4.2 : 6.0, false, true);
                    openInspector('city', ct);
                });
                inspCitiesEl.appendChild(btn);
            }
        }

        if (item.borders?.length) {
            inspBordersWrap.hidden = false;
            for (const bIso of item.borders) {
                const neighbor = state.countryByIso2.get(bIso);
                if (!neighbor) continue;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'wm-tag-btn';
                btn.textContent = neighbor.name;
                btn.addEventListener('click', () => {
                    flyToCountry(neighbor, false, true);
                    openInspector('country', neighbor);
                });
                inspBordersEl.appendChild(btn);
            }
        }
    } else if (kind === 'city') {
        inspSubEl.textContent = item.isCapital ? `Capital of ${item.country}` : `City in ${item.country}`;
        inspBadgeEl.textContent = item.continent;
        addFact('Country', item.country);
        addFact('Continent', item.continent);
        addFact('Population', formatNumber(item.pop));
        addFact('Coordinates', `${item.lat.toFixed(2)}°, ${item.lon.toFixed(2)}°`);
        const parent = state.countryByIso2.get(item.iso2);
        if (parent) {
            if (parent.demonym) addFact('Nationality', parent.demonym);
            if (parent.languages?.length) addFact('Languages', parent.languages.slice(0, 4).join(', '), true);
            inspBordersWrap.hidden = false;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'wm-tag-btn';
            btn.textContent = `Open ${parent.name}`;
            btn.addEventListener('click', () => {
                flyToCountry(parent, false, true);
                openInspector('country', parent);
            });
            inspBordersEl.appendChild(btn);
        }
    } else if (kind === 'ocean') {
        inspSubEl.textContent = item.kind === 'ocean' ? 'Major Ocean' : 'Major Sea';
        inspBadgeEl.textContent = 'Hydrosphere';
        addFact('Surface Area', `${item.areaKm2.toLocaleString()} km²`);
        addFact('Max Depth', `${item.maxDepthM.toLocaleString()} m`);
        addFact('Deepest Point', item.deepestPoint, true);
        if (item.fact) { inspBlurbEl.textContent = item.fact; inspBlurbEl.hidden = false; }
    } else if (kind === 'river') {
        inspSubEl.textContent = `Major River · ${item.continent}`;
        inspBadgeEl.textContent = `${item.lengthKm.toLocaleString()} km`;
        addFact('Length', `${item.lengthKm.toLocaleString()} km`);
        addFact('Outflow / Mouth', item.mouth);
        addFact('Countries Spanned', item.countries, true);
    } else if (kind === 'lake') {
        inspSubEl.textContent = `${item.waterType} Lake · ${item.continent}`;
        inspBadgeEl.textContent = `${item.areaKm2.toLocaleString()} km²`;
        addFact('Surface Area', `${item.areaKm2.toLocaleString()} km²`);
        addFact('Max Depth', `${item.maxDepthM.toLocaleString()} m`);
        addFact('Water Type', item.waterType);
        addFact('Countries', item.countries, true);
    } else if (kind === 'mountain') {
        inspSubEl.textContent = item.kind === 'range' ? 'Mountain Range' : 'Mountain Peak';
        inspBadgeEl.textContent = `${item.elevationM.toLocaleString()} m`;
        addFact('Elevation', `${item.elevationM.toLocaleString()} m (${Math.round(item.elevationM * 3.281).toLocaleString()} ft)`);
        addFact('Range', item.range);
        addFact('Location', item.country, true);
        if (item.fact) { inspBlurbEl.textContent = item.fact; inspBlurbEl.hidden = false; }
    } else if (kind === 'volcano') {
        inspSubEl.textContent = `${item.vtype} · ${item.continent}`;
        inspBadgeEl.textContent = `${item.elevationM.toLocaleString()} m`;
        addFact('Elevation', `${item.elevationM.toLocaleString()} m`);
        addFact('Status', item.status);
        addFact('Last Eruption', item.lastEruption);
        addFact('Location', item.country);
        if (item.fact) { inspBlurbEl.textContent = item.fact; inspBlurbEl.hidden = false; }
    } else if (kind === 'continent') {
        inspSubEl.textContent = 'Continent';
        inspBadgeEl.textContent = item.id;
        addFact('Area', `${item.areaKm2.toLocaleString()} km²`);
        addFact('Population', formatNumber(item.pop));
        addFact('Highest Peak', item.highestPeak, true);
        if (item.fact) { inspBlurbEl.textContent = item.fact; inspBlurbEl.hidden = false; }
    }

    // Fetch Wikimedia photo & Wikipedia extract
    const token = ++inspToken;
    activeLightboxUrl = '';
    inspImgEl.hidden = true;
    inspImgEl.removeAttribute('src');
    inspCreditEl.hidden = true;
    inspPhotoStatusEl.hidden = false;
    inspPhotoStatusEl.textContent = 'Loading Wikimedia photo...';

    inspectorEl.classList.add('is-open');
    inspectorEl.setAttribute('aria-hidden', 'false');
    stageEl.classList.add('has-inspector');

    fetchWorldInfo(kind, item, token);
}

async function fetchWorldInfo(kind, item, token) {
    const ctxHint = kind === 'city' ? item.country : '';
    const params = new URLSearchParams({ kind, name: item.name, ctx: ctxHint });
    const key = params.toString();

    const apply = (data) => {
        if (token !== inspToken) return;
        if (data?.image) {
            activeLightboxUrl = data.imageFull || data.image;
            activeLightboxCaption = data.credit ? `${item.name} - ${data.credit}` : item.name;
            inspImgEl.onload = () => {
                inspPhotoStatusEl.hidden = true;
                inspImgEl.hidden = false;
            };
            inspImgEl.onerror = () => {
                inspImgEl.hidden = true;
                inspPhotoStatusEl.textContent = 'Photo preview unavailable.';
            };
            inspImgEl.src = data.image;
            inspImgEl.alt = item.name;
            inspCreditEl.textContent = data.credit || 'Wikimedia Commons';
            inspCreditEl.hidden = false;
        } else {
            inspPhotoStatusEl.textContent = 'No photo found on Wikimedia.';
        }

        if (data?.summary) {
            inspBlurbEl.textContent = data.summary;
            inspBlurbEl.hidden = false;
        }

        inspLinksEl.innerHTML = '';
        const links = [
            [data?.wikiUrl, 'Wikipedia', 'fas fa-book-open'],
            [data?.commonsUrl, 'Wikimedia', 'fas fa-images'],
        ].filter(([u]) => Boolean(u));
        if (links.length) {
            for (const [href, label, icon] of links) {
                const a = document.createElement('a');
                a.className = 'wm-ext-link';
                a.href = href;
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
                a.innerHTML = `<i class="${icon}" aria-hidden="true"></i> ${label}`;
                inspLinksEl.appendChild(a);
            }
            inspLinksEl.hidden = false;
        }
    };

    if (infoCache.has(key)) {
        apply(infoCache.get(key));
        return;
    }
    try {
        const res = await fetch(`api/world_object.php?${key}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        infoCache.set(key, data);
        apply(data);
    } catch {
        if (token === inspToken) inspPhotoStatusEl.textContent = 'Could not load Wikimedia info.';
    }
}

// =====================================================================
// Search Drawer (Universal cross-category search with relevance ranking)
// =====================================================================
let currentSearchRows = [];

function scoreMatch(title, hay, q) {
    if (!q) return 0;
    const t = title.toLowerCase();
    if (t === q) return 100;
    if (t.startsWith(q)) return 60;
    if (t.includes(q)) return 30;
    if (hay.includes(q)) return 10;
    return -1;
}

function collectSearchRows(filter, q) {
    const rows = [];
    const want = (cat) => filter === 'all' || filter === cat;

    if (want('countries')) {
        for (const c of state.countries) {
            const hay = `${c.name} ${c.official} ${c.iso2} ${c.demonym} ${(c.capitals || []).join(' ')} ${(c.languages || []).join(' ')} ${c.continent} ${c.subregion}`.toLowerCase();
            const sc = scoreMatch(c.name, hay, q);
            if (sc < 0) continue;
            rows.push({
                sc: sc + (c.pop > 1e7 ? 2 : 0),
                kind: 'country', item: c, title: c.name,
                sub: `${c.demonym || c.continent}${c.capitals?.[0] ? ` · ${c.capitals[0]}` : ''}`,
                right: formatNumber(c.pop), flag: flagUrl(c.iso2),
            });
        }
    }
    if (want('cities')) {
        for (const ct of state.cities) {
            const hay = `${ct.name} ${ct.country} ${ct.continent}`.toLowerCase();
            const sc = scoreMatch(ct.name, hay, q);
            if (sc < 0) continue;
            rows.push({
                sc: sc + (ct.isCapital ? 1 : 0),
                kind: 'city', item: ct, title: ct.name,
                sub: `${ct.isCapital ? 'Capital · ' : 'City · '}${ct.country}`,
                right: formatNumber(ct.pop), flag: flagUrl(ct.iso2),
            });
        }
    }
    if (want('oceans')) {
        for (const o of state.oceans) {
            const hay = `${o.name} ${o.kind} ocean sea`.toLowerCase();
            const sc = scoreMatch(o.name, hay, q);
            if (sc < 0) continue;
            rows.push({ sc: sc + 2, kind: 'ocean', item: o, title: o.name, sub: o.kind === 'ocean' ? 'Ocean' : 'Major Sea', right: `${o.maxDepthM.toLocaleString()} m` });
        }
    }
    if (want('water')) {
        for (const r of state.rivers) {
            const hay = `${r.name} ${r.countries} ${r.continent} river`.toLowerCase();
            const sc = scoreMatch(r.name, hay, q);
            if (sc < 0) continue;
            rows.push({ sc: sc + 2, kind: 'river', item: r, title: r.name, sub: `River · ${r.continent}`, right: `${r.lengthKm.toLocaleString()} km` });
        }
        for (const l of state.lakes) {
            const hay = `${l.name} ${l.countries} ${l.continent} lake`.toLowerCase();
            const sc = scoreMatch(l.name, hay, q);
            if (sc < 0) continue;
            rows.push({ sc: sc + 2, kind: 'lake', item: l, title: l.name, sub: `${l.waterType} Lake`, right: `${l.areaKm2.toLocaleString()} km²` });
        }
    }
    if (want('terrain')) {
        for (const m of state.mountains) {
            const hay = `${m.name} ${m.range} ${m.country} mountain peak`.toLowerCase();
            const sc = scoreMatch(m.name, hay, q);
            if (sc < 0) continue;
            rows.push({ sc: sc + 2, kind: 'mountain', item: m, title: m.name, sub: `Peak · ${m.range} · ${m.country}`, right: `${m.elevationM.toLocaleString()} m` });
        }
        for (const v of state.volcanoes) {
            const hay = `${v.name} ${v.country} ${v.vtype} volcano`.toLowerCase();
            const sc = scoreMatch(v.name, hay, q);
            if (sc < 0) continue;
            rows.push({ sc: sc + 2, kind: 'volcano', item: v, title: v.name, sub: `Volcano · ${v.country}`, right: `${v.elevationM.toLocaleString()} m` });
        }
    }
    if (want('continents')) {
        for (const ct of state.continents) {
            const hay = `${ct.name} continent ${ct.highestPeak}`.toLowerCase();
            const sc = scoreMatch(ct.name, hay, q);
            if (sc < 0) continue;
            rows.push({ sc: sc + 3, kind: 'continent', item: ct, title: ct.name, sub: `Continent · ${ct.highestPeak}`, right: formatNumber(ct.pop) });
        }
    }
    if (q) rows.sort((a, b) => b.sc - a.sc);
    return rows;
}

function selectSearchRow(r) {
    if (r.kind === 'country') flyToCountry(r.item, false, true);
    else if (r.kind === 'continent') flyTo(r.item.lon, r.item.lat, 1.8, false, true);
    else if (r.kind === 'ocean') flyTo(r.item.lon, r.item.lat, r.item.kind === 'ocean' ? 1.4 : 2.8, false, true);
    else flyTo(r.item.lon, r.item.lat, state.mode === '3d' ? 3.8 : 5.5, false, true);
    openInspector(r.kind, r.item);
}

function renderSearchList() {
    if (!state.loaded) return;
    const q = searchInput.value.trim().toLowerCase();
    const f = state.searchFilter;

    // If user typed a query on a narrow tab with no hits, auto-search everything
    let rows = collectSearchRows(f, q);
    if (q.length >= 2 && f !== 'all' && rows.length === 0) {
        rows = collectSearchRows('all', q);
    }

    searchResultsEl.innerHTML = '';
    currentSearchRows = rows.slice(0, 90);
    if (!currentSearchRows.length) {
        searchResultsEl.innerHTML = '<p class="wm-tip-text">No matches found.</p>';
        return;
    }

    for (const r of currentSearchRows) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'wm-list-item';
        const left = document.createElement('div');
        left.className = 'wm-item-left';
        if (r.flag) {
            const img = document.createElement('img');
            img.className = 'wm-item-flag';
            img.src = r.flag;
            img.alt = '';
            img.loading = 'lazy';
            left.appendChild(img);
        }
        const txt = document.createElement('div');
        txt.innerHTML = `<div class="wm-item-title"></div><div class="wm-item-sub"></div>`;
        txt.querySelector('.wm-item-title').textContent = r.title;
        txt.querySelector('.wm-item-sub').textContent = r.sub;
        left.appendChild(txt);

        const right = document.createElement('span');
        right.className = 'wm-item-right';
        right.textContent = r.right || '';
        btn.appendChild(left);
        btn.appendChild(right);

        btn.addEventListener('click', () => selectSearchRow(r));
        searchResultsEl.appendChild(btn);
    }
}

// =====================================================================
// Learn / Quiz Engine (Find on Map & Identify across 7 topics)
// =====================================================================
function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function getQuizPool() {
    const cat = state.quiz.category;
    const reg = state.quiz.region;
    const regMatch = (cont) => reg === 'all' || String(cont || '').includes(reg);
    let pool = [];

    if (cat === 'countries' || cat === 'flags') {
        pool = state.countries
            .filter((c) => c.unMember && regMatch(c.continent))
            .map((c) => ({ kind: 'country', item: c, id: `co_${c.iso2}`, name: c.name, continent: c.continent, lat: c.lat, lon: c.lon }));
    } else if (cat === 'nationalities') {
        pool = state.countries
            .filter((c) => c.unMember && c.demonym && regMatch(c.continent))
            .map((c) => ({ kind: 'country', item: c, id: `nat_${c.iso2}`, name: c.name, answerLabel: c.demonym, continent: c.continent, lat: c.lat, lon: c.lon }));
    } else if (cat === 'cities') {
        pool = state.cities
            .filter((ct) => (ct.isCapital || ct.pop >= 2500000) && regMatch(ct.continent))
            .map((ct) => ({ kind: 'city', item: ct, id: ct.id, name: ct.name, continent: ct.continent, lat: ct.lat, lon: ct.lon }));
    } else if (cat === 'oceans') {
        pool = [
            ...state.continents.map((c) => ({ kind: 'continent', item: c, id: `ct_${c.id}`, name: c.name, continent: c.name, lat: c.lat, lon: c.lon })),
            ...state.oceans.map((o) => ({ kind: 'ocean', item: o, id: `oc_${o.id}`, name: o.name, continent: 'World', lat: o.lat, lon: o.lon })),
        ];
    } else if (cat === 'water') {
        pool = [
            ...state.rivers.filter((r) => regMatch(r.continent)).map((r) => ({ kind: 'river', item: r, id: r.id, name: r.name, continent: r.continent, lat: r.lat, lon: r.lon })),
            ...state.lakes.filter((l) => regMatch(l.continent)).map((l) => ({ kind: 'lake', item: l, id: l.id, name: l.name, continent: l.continent, lat: l.lat, lon: l.lon })),
        ];
    } else if (cat === 'terrain') {
        pool = [
            ...state.mountains.filter((m) => regMatch(m.continent)).map((m) => ({ kind: 'mountain', item: m, id: `m_${m.id}`, name: m.name, continent: m.continent, lat: m.lat, lon: m.lon })),
            ...state.volcanoes.filter((v) => regMatch(v.continent)).map((v) => ({ kind: 'volcano', item: v, id: `v_${v.id}`, name: v.name, continent: v.continent, lat: v.lat, lon: v.lon })),
        ];
    }
    return pool;
}

function setQuizFeedback(msg = '', tone = '') {
    quizFeedbackEl.textContent = msg;
    quizFeedbackEl.hidden = !msg;
    quizFeedbackEl.className = `wm-quiz-feedback${tone ? ` is-${tone}` : ''}`;
}

function updateQuizScoreUI() {
    const pool = getQuizPool();
    const m = getMasteredSet();
    let done = 0;
    for (const x of pool) if (m.has(x.id)) done += 1;
    quizScoreEl.textContent = `${done}/${pool.length}`;
}

function disarmResetBtn() {
    resetConfirmArmed = false;
    clearTimeout(resetConfirmTimer);
    quizResetBtn.classList.remove('is-confirm');
    quizResetBtn.innerHTML = '<i class="fas fa-undo" aria-hidden="true"></i>';
}

function handleQuizResetClick() {
    if (!resetConfirmArmed) {
        resetConfirmArmed = true;
        quizResetBtn.classList.add('is-confirm');
        quizResetBtn.textContent = 'Reset?';
        clearTimeout(resetConfirmTimer);
        resetConfirmTimer = setTimeout(disarmResetBtn, 3200);
        return;
    }
    disarmResetBtn();
    const poolIds = new Set(getQuizPool().map((x) => x.id));
    const b = getMasteryBucket();
    b.mastered = b.mastered.filter((id) => !poolIds.has(id));
    b.missed = b.missed.filter((id) => !poolIds.has(id));
    saveMasteryStore();
    state.quiz.queue = [];
    state.quiz.boardComplete = false;
    showToast('Board progress reset.', 'ok', 2000);
    nextQuizQuestion();
}

function ensureLayersForQuizCategory(cat) {
    if (cat === 'cities') { state.layers.cities = true; state.layers.capitalsOnly = false; syncLayerButtons(); }
    if (cat === 'oceans') { state.layers.oceans = true; syncLayerButtons(); }
    if (cat === 'water') { state.layers.rivers = true; state.layers.lakes = true; syncLayerButtons(); }
    if (cat === 'terrain') { state.layers.mountains = true; state.layers.volcanoes = true; syncLayerButtons(); }
    quizRegionSelect.disabled = cat === 'oceans';
    if (cat === 'oceans') quizRegionSelect.value = 'all';
}

function nextQuizQuestion() {
    clearTimeout(quizAutoTimer);
    disarmResetBtn();
    const q = state.quiz;
    const pool = getQuizPool();
    if (pool.length < 4) {
        showToast('Not enough items in that region. Switched to Whole World.', 'info', 2400);
        q.region = 'all';
        quizRegionSelect.value = 'all';
        return nextQuizQuestion();
    }

    ensureLayersForQuizCategory(q.category);
    const mastered = getMasteredSet();
    const remaining = pool.filter((x) => !mastered.has(x.id));

    if (!remaining.length) {
        q.target = null;
        q.boardComplete = true;
        q.answered = true;
        renderQuizUI();
        return;
    }

    q.boardComplete = false;
    const remIds = new Set(remaining.map((x) => x.id));
    q.queue = q.queue.filter((id) => remIds.has(id));
    if (!q.queue.length) q.queue = shuffle(remaining.map((x) => x.id));
    if (q.target && q.queue.length > 1 && q.queue[0] === q.target.id) q.queue.push(q.queue.shift());

    const nextId = q.queue.shift();
    const target = remaining.find((x) => x.id === nextId) || remaining[0];

    q.target = target;
    q.answered = false;
    q.hadWrong = false;
    q.usedHint = false;
    q.hintStep = 0;
    q.wrongItem = null;
    q.wrongUntilMs = 0;
    closeInspector();

    // Build 4 smart choices (prefer same continent / nearby from full pool)
    const others = pool.filter((x) => x.id !== target.id && (q.category !== 'nationalities' || x.answerLabel !== target.answerLabel));
    const scored = others.map((x) => {
        const d = Math.hypot(x.lat - target.lat, wrapLon(x.lon - target.lon));
        return { x, s: d + Math.random() * 50 };
    }).sort((a, b) => a.s - b.s);
    q.choices = shuffle([target, ...scored.slice(0, 3).map((k) => k.x)]);

    if (q.mode === 'identify') {
        if (target.kind === 'country') flyToCountry(target.item, true);
        else if (target.kind === 'continent') flyTo(target.lon, target.lat, 1.5, true);
        else if (target.kind === 'ocean') flyTo(target.lon, target.lat, target.item.kind === 'ocean' ? 1.2 : 2.3, true);
        else flyTo(target.lon, target.lat, state.mode === '3d' ? 2.6 : 3.6, true);
    }

    renderQuizUI();
}

function renderQuizUI() {
    const q = state.quiz;

    quizModeBtns.forEach((b) => {
        const active = b.dataset.qmode === q.mode;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    updateQuizScoreUI();

    if (q.boardComplete) {
        quizFlagEl.hidden = true;
        quizTargetEl.hidden = false;
        quizTargetEl.textContent = 'Board complete';
        quizSubEl.hidden = false;
        quizSubEl.textContent = `All ${getQuizPool().length} mastered`;
        quizHintBtn.hidden = true;
        quizInspectBtn.hidden = true;
        quizNextBtn.innerHTML = '<i class="fas fa-undo" aria-hidden="true"></i> Reset';
        quizChoicesEl.hidden = true;
        quizChoicesEl.innerHTML = '';
        setQuizFeedback('');
        return;
    }

    const t = q.target;
    if (!t) return;

    quizNextBtn.innerHTML = 'Next <i class="fas fa-arrow-right" aria-hidden="true"></i>';
    quizInspectBtn.hidden = !q.answered;
    quizHintBtn.hidden = q.mode !== 'find' || q.answered;
    quizHintBtn.innerHTML = q.hintStep === 0
        ? '<i class="fas fa-lightbulb" aria-hidden="true"></i> Hint'
        : '<i class="fas fa-crosshairs" aria-hidden="true"></i> Reveal';

    const showFlag = (q.category === 'flags' && t.item.iso2) || (q.answered && t.item.iso2);
    if (showFlag) {
        quizFlagEl.src = flagUrl(t.item.iso2);
        quizFlagEl.hidden = false;
    } else {
        quizFlagEl.hidden = true;
    }

    if (q.mode === 'find') {
        quizChoicesEl.hidden = true;
        quizChoicesEl.innerHTML = '';
        if (q.category === 'flags') {
            quizTargetEl.hidden = !q.answered;
            quizTargetEl.textContent = q.answered ? t.name : '';
            quizSubEl.hidden = true;
        } else if (q.category === 'nationalities') {
            quizTargetEl.hidden = false;
            quizTargetEl.textContent = t.item.demonym;
            quizSubEl.hidden = !q.answered;
            quizSubEl.textContent = q.answered ? t.name : '';
        } else {
            quizTargetEl.hidden = false;
            quizTargetEl.textContent = t.name;
            const sub = q.category === 'cities'
                ? (t.item.isCapital ? `Capital · ${t.continent}` : t.continent)
                : (q.category === 'terrain' ? `${t.kind === 'volcano' ? 'Volcano' : 'Peak'} · ${t.continent}` : (q.category === 'water' ? `${t.kind === 'river' ? 'River' : 'Lake'} · ${t.continent}` : ''));
            quizSubEl.textContent = sub;
            quizSubEl.hidden = !sub;
        }
        if (!q.answered && q.hintStep === 0) setQuizFeedback('');
    } else {
        quizChoicesEl.hidden = false;
        quizChoicesEl.innerHTML = '';
        if (q.category === 'nationalities') {
            quizTargetEl.hidden = false;
            quizTargetEl.textContent = t.name;
            quizSubEl.hidden = !q.answered;
            quizSubEl.textContent = q.answered ? t.item.demonym : '';
        } else {
            quizTargetEl.hidden = !q.answered;
            quizTargetEl.textContent = q.answered ? t.name : '';
            const sub = q.answered
                ? (t.kind === 'country' ? (t.item.capitals?.[0] || t.continent) : (t.item.country || t.continent))
                : '';
            quizSubEl.textContent = sub;
            quizSubEl.hidden = !sub;
        }

        q.choices.forEach((choice, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'wm-quiz-choice';
            btn.dataset.choiceId = choice.id;
            const label = q.category === 'nationalities' ? choice.answerLabel : choice.name;
            btn.innerHTML = `<span></span><span class="wm-choice-key">${idx + 1}</span>`;
            btn.firstChild.textContent = label;
            btn.addEventListener('click', () => handleQuizChoice(choice.id));
            quizChoicesEl.appendChild(btn);
        });
        if (!q.answered) setQuizFeedback('');
    }
}

function handleQuizFindTap(x, y) {
    const q = state.quiz;
    const t = q.target;
    if (!t || q.answered) return;

    let clicked = null;
    const ll = screenToLonLat(x, y);

    if (t.kind === 'country') {
        for (const h of state.hitPoints) {
            if (h.kind === 'country' && Math.hypot(h.x - x, h.y - y) <= 18) {
                clicked = { kind: 'country', item: h.item, id: h.item.iso2 };
                break;
            }
        }
        if (!clicked && ll) {
            const c = findCountryAtLonLat(ll.lon, ll.lat);
            if (c) clicked = { kind: 'country', item: c, id: c.iso2 };
        }
    } else if (t.kind === 'continent') {
        if (ll) {
            const c = findCountryAtLonLat(ll.lon, ll.lat);
            if (c) {
                const ct = state.continents.find((k) => k.name === c.continent);
                if (ct) clicked = { kind: 'continent', item: ct, id: ct.id };
            }
        }
    } else if (t.kind === 'river') {
        const riv = findRiverAtScreen(x, y, 22);
        if (riv) clicked = { kind: 'river', item: riv, id: riv.id };
    } else {
        let best = null, bestD = 30;
        for (const h of state.hitPoints) {
            const validKind = (t.kind === 'ocean' && h.kind === 'ocean')
                || (t.kind === 'city' && h.kind === 'city')
                || (t.kind === 'lake' && (h.kind === 'lake' || h.kind === 'river'))
                || ((t.kind === 'mountain' || t.kind === 'volcano') && (h.kind === 'mountain' || h.kind === 'volcano'));
            if (!validKind) continue;
            const d = Math.hypot(h.x - x, h.y - y);
            if (d < bestD) { bestD = d; best = h; }
        }
        if (best) clicked = { kind: best.kind, item: best.item, id: best.item.id };
    }

    if (!clicked) {
        const landed = ll ? findCountryAtLonLat(ll.lon, ll.lat) : null;
        if (landed && t.kind !== 'country' && t.kind !== 'continent') {
            setQuizFeedback(`Inside ${landed.name} (tap the ${t.kind} marker)`, 'hint');
        }
        return;
    }

    const targetMatchId = t.kind === 'country' ? t.item.iso2 : t.item.id;
    if (clicked.kind === t.kind && clicked.id === targetMatchId) {
        q.answered = true;
        q.wrongItem = null;
        const cleanPass = !q.hadWrong && !q.usedHint;
        recordMasteryOutcome(t.id, cleanPass);
        renderQuizUI();
        if (cleanPass) {
            setQuizFeedback(t.name, 'ok');
            quizAutoTimer = setTimeout(nextQuizQuestion, 850);
        } else {
            // Re-insert into queue so missed items return later
            q.queue.push(t.id);
            setQuizFeedback(q.usedHint ? 'Revealed - will ask again' : 'Missed earlier - will ask again', 'hint');
        }
    } else {
        q.hadWrong = true;
        recordMasteryOutcome(t.id, false);
        q.wrongItem = clicked;
        q.wrongUntilMs = performance.now() + 2200;
        setQuizFeedback(`That is ${clicked.item.name}`, 'err');
    }
}

function handleQuizChoice(choiceId) {
    const q = state.quiz;
    const t = q.target;
    if (!t || q.answered) return;

    q.answered = true;
    const right = choiceId === t.id;
    q.hadWrong = !right;
    recordMasteryOutcome(t.id, right);

    quizChoicesEl.querySelectorAll('.wm-quiz-choice').forEach((btn) => {
        btn.disabled = true;
        if (btn.dataset.choiceId === t.id) btn.classList.add('is-correct');
        else if (btn.dataset.choiceId === choiceId && !right) btn.classList.add('is-wrong');
    });

    quizTargetEl.hidden = false;
    quizTargetEl.textContent = t.name;
    const sub = q.category === 'nationalities' ? t.item.demonym : (t.kind === 'country' ? (t.item.capitals?.[0] || t.continent) : (t.item.country || t.continent));
    quizSubEl.textContent = sub;
    quizSubEl.hidden = !sub;
    if (t.item.iso2) { quizFlagEl.src = flagUrl(t.item.iso2); quizFlagEl.hidden = false; }
    quizInspectBtn.hidden = false;
    updateQuizScoreUI();

    if (right) {
        setQuizFeedback('');
        quizAutoTimer = setTimeout(nextQuizQuestion, 850);
    } else {
        q.queue.push(t.id);
        setQuizFeedback('Not mastered yet - will ask again later', 'err');
    }
}

function handleQuizHint() {
    const q = state.quiz;
    const t = q.target;
    if (!t || q.answered || q.mode !== 'find') return;

    if (q.hintStep === 0) {
        q.hintStep = 1;
        const hint = t.kind === 'country'
            ? `${t.item.subregion || t.continent}${t.item.languages?.[0] ? ` · ${t.item.languages[0]}` : ''}`
            : `${t.item.country || t.continent}`;
        setQuizFeedback(hint, 'hint');
        quizHintBtn.innerHTML = '<i class="fas fa-crosshairs" aria-hidden="true"></i> Reveal';
    } else {
        q.hintStep = 2;
        q.usedHint = true;
        recordMasteryOutcome(t.id, false);
        if (t.kind === 'country') flyToCountry(t.item, true);
        else flyTo(t.lon, t.lat, state.mode === '3d' ? 3.2 : 4.5, true);
        setQuizFeedback('Revealed - will ask again later', 'hint');
    }
}

function startQuiz() {
    if (!state.loaded) return;
    closePopovers();
    closeInspector();
    searchDrawer.classList.remove('is-open');
    state.quiz.active = true;
    stageEl.classList.add('has-quiz');
    btnLearn.classList.add('is-active');
    btnLearn.setAttribute('aria-pressed', 'true');
    quizPanelEl.hidden = false;
    nextQuizQuestion();
}

function stopQuiz() {
    clearTimeout(quizAutoTimer);
    disarmResetBtn();
    state.quiz.active = false;
    state.quiz.target = null;
    state.quiz.answered = false;
    stageEl.classList.remove('has-quiz');
    btnLearn.classList.remove('is-active');
    btnLearn.setAttribute('aria-pressed', 'false');
    quizPanelEl.hidden = true;
}

// =====================================================================
// Popovers, Layers, Projection Switch & Events
// =====================================================================
function closePopovers() {
    state.openPop = null;
    Object.values(popovers).forEach((el) => { el.hidden = true; });
    popButtons.forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-expanded', 'false');
    });
}

function togglePopover(name) {
    if (state.openPop === name) { closePopovers(); return; }
    closePopovers();
    if (!popovers[name]) return;
    state.openPop = name;
    popovers[name].hidden = false;
    popButtons.forEach((b) => {
        const on = b.dataset.pop === name;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
}

function syncLayerButtons() {
    layerBtns.forEach((b) => {
        const on = Boolean(state.layers[b.dataset.layer]);
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
}

const MAP_PRESETS = {
    all: {
        countryLabels: true, continentLabels: true, cities: true, capitalsOnly: false,
        oceans: true, rivers: true, lakes: true, mountains: true, volcanoes: true, grid: true,
    },
    political: {
        countryLabels: true, continentLabels: true, cities: true, capitalsOnly: false,
        oceans: true, rivers: false, lakes: false, mountains: false, volcanoes: false, grid: true,
    },
    water: {
        countryLabels: false, continentLabels: false, cities: false, capitalsOnly: false,
        oceans: true, rivers: true, lakes: true, mountains: false, volcanoes: false, grid: true,
    },
    terrain: {
        countryLabels: false, continentLabels: false, cities: false, capitalsOnly: false,
        oceans: false, rivers: false, lakes: false, mountains: true, volcanoes: true, grid: true,
    },
};

function savePrefs() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            mode: state.mode,
            colorMode: state.colorMode,
            preset: state.preset,
        }));
    } catch {}
}

function applyPreset(name, save = true) {
    const cfg = MAP_PRESETS[name];
    if (!cfg) return;
    state.preset = name;
    Object.assign(state.layers, cfg);
    presetBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.preset === name));
    syncLayerButtons();
    if (save) savePrefs();
}

function loadPrefs() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const p = JSON.parse(raw);
        if (p.mode === '2d' || p.mode === '3d') setMapMode(p.mode, false);
        if (['continent', 'population', 'uniform'].includes(p.colorMode)) {
            state.colorMode = p.colorMode;
            colorModeBtns.forEach((x) => x.classList.toggle('is-active', x.dataset.cmode === p.colorMode));
        }
        if (p.preset && MAP_PRESETS[p.preset]) applyPreset(p.preset, false);
    } catch {}
}

function setMapMode(mode, save = true) {
    state.mode = mode;
    btnMode3D.classList.toggle('is-active', mode === '3d');
    btnMode3D.setAttribute('aria-pressed', mode === '3d' ? 'true' : 'false');
    btnMode2D.classList.toggle('is-active', mode === '2d');
    btnMode2D.setAttribute('aria-pressed', mode === '2d' ? 'true' : 'false');
    if (mode === '3d' && state.zoom > 12) state.zoom = 12;
    if (save) savePrefs();
}

function handleResize() {
    const rect = stageEl.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(1, Math.floor(rect.width));
    state.height = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
}

// Wire controls
btnMode3D.addEventListener('click', () => setMapMode('3d'));
btnMode2D.addEventListener('click', () => setMapMode('2d'));
btnReset.addEventListener('click', () => flyTo(20, 10, 1.0));
btnZoomIn.addEventListener('click', () => { state.flyTarget = null; state.zoom = clamp(state.zoom * 1.35, 0.85, state.mode === '3d' ? 12 : 24); });
btnZoomOut.addEventListener('click', () => { state.flyTarget = null; state.zoom = clamp(state.zoom / 1.35, 0.85, state.mode === '3d' ? 12 : 24); });

btnFs.addEventListener('click', async () => {
    try {
        if (!document.fullscreenElement) await stageEl.requestFullscreen();
        else await document.exitFullscreen();
    } catch {
        stageEl.classList.toggle('is-fs');
        handleResize();
    }
});

popButtons.forEach((b) => b.addEventListener('click', () => togglePopover(b.dataset.pop)));
document.querySelectorAll('[data-close-pop]').forEach((b) => b.addEventListener('click', closePopovers));

presetBtns.forEach((b) => b.addEventListener('click', () => applyPreset(b.dataset.preset)));

layerBtns.forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.layer;
    state.layers[k] = !state.layers[k];
    state.preset = 'custom';
    presetBtns.forEach((p) => p.classList.remove('is-active'));
    syncLayerButtons();
}));

colorModeBtns.forEach((b) => b.addEventListener('click', () => {
    state.colorMode = b.dataset.cmode;
    colorModeBtns.forEach((x) => x.classList.toggle('is-active', x === b));
    renderLegend();
    savePrefs();
}));

document.querySelectorAll('#wm-region-jump button').forEach((b) => b.addEventListener('click', () => {
    flyTo(parseFloat(b.dataset.lon), parseFloat(b.dataset.lat), parseFloat(b.dataset.z));
    closePopovers();
}));

btnSearch.addEventListener('click', () => {
    closePopovers();
    const open = !searchDrawer.classList.contains('is-open');
    searchDrawer.classList.toggle('is-open', open);
    searchDrawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (open) { renderSearchList(); searchInput.focus(); }
});
document.getElementById('wm-search-close').addEventListener('click', () => {
    searchDrawer.classList.remove('is-open');
    searchDrawer.setAttribute('aria-hidden', 'true');
});
searchInput.addEventListener('input', renderSearchList);
searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && currentSearchRows.length) {
        e.preventDefault();
        selectSearchRow(currentSearchRows[0]);
    }
});
searchTabBtns.forEach((b) => b.addEventListener('click', () => {
    state.searchFilter = b.dataset.filter;
    searchTabBtns.forEach((x) => x.classList.toggle('is-active', x === b));
    renderSearchList();
}));

document.getElementById('wm-insp-close').addEventListener('click', closeInspector);
inspImgEl.addEventListener('click', () => {
    if (!activeLightboxUrl) return;
    lightboxImgEl.src = activeLightboxUrl;
    lightboxCaptionEl.textContent = activeLightboxCaption;
    lightboxEl.hidden = false;
});
const closeLightbox = () => { lightboxEl.hidden = true; lightboxImgEl.removeAttribute('src'); };
lightboxCloseBtn.addEventListener('click', closeLightbox);
lightboxEl.addEventListener('click', (e) => { if (e.target === lightboxEl) closeLightbox(); });

btnLearn.addEventListener('click', () => state.quiz.active ? stopQuiz() : startQuiz());
quizCloseBtn.addEventListener('click', stopQuiz);
quizModeBtns.forEach((b) => b.addEventListener('click', () => {
    state.quiz.mode = b.dataset.qmode;
    nextQuizQuestion();
}));
quizCatSelect.addEventListener('change', () => {
    state.quiz.category = quizCatSelect.value;
    state.quiz.queue = [];
    nextQuizQuestion();
});
const REGION_VIEWS = {
    'Africa': [20, 0, 2.0],
    'Europe': [15, 52, 3.0],
    'Asia': [95, 32, 1.9],
    'North America': [-98, 42, 2.0],
    'South America': [-60, -18, 2.2],
    'Oceania': [138, -22, 2.3],
};

quizRegionSelect.addEventListener('change', () => {
    state.quiz.region = quizRegionSelect.value;
    state.quiz.queue = [];
    if (state.quiz.mode === 'find' && REGION_VIEWS[state.quiz.region]) {
        const [lon, lat, z] = REGION_VIEWS[state.quiz.region];
        flyTo(lon, lat, z, true);
    }
    nextQuizQuestion();
});
quizHintBtn.addEventListener('click', handleQuizHint);
quizResetBtn.addEventListener('click', handleQuizResetClick);
quizNextBtn.addEventListener('click', () => {
    if (state.quiz.boardComplete) {
        resetConfirmArmed = true;
        handleQuizResetClick();
    } else {
        nextQuizQuestion();
    }
});
quizInspectBtn.addEventListener('click', () => {
    clearTimeout(quizAutoTimer);
    if (state.quiz.target) openInspector(state.quiz.target.kind, state.quiz.target.item);
});

window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') {
        if (e.key === 'Escape') { closePopovers(); searchDrawer.classList.remove('is-open'); }
        return;
    }
    if (e.key === 'Escape') {
        if (!lightboxEl.hidden) { closeLightbox(); return; }
        if (state.quiz.active) { stopQuiz(); return; }
        closePopovers();
        closeInspector();
        searchDrawer.classList.remove('is-open');
    } else if (state.quiz.active && state.quiz.mode === 'identify' && !state.quiz.answered && ['1', '2', '3', '4'].includes(e.key)) {
        const ch = state.quiz.choices[Number(e.key) - 1];
        if (ch) handleQuizChoice(ch.id);
    } else if (state.quiz.active && state.quiz.answered && (e.key === 'Enter' || e.key.toLowerCase() === 'n')) {
        nextQuizQuestion();
    } else if (e.key === '/') {
        e.preventDefault();
        btnSearch.click();
    }
});

window.addEventListener('resize', handleResize);
document.addEventListener('fullscreenchange', handleResize);

// Boot
handleResize();
loadPrefs();
loadMasteryStore();
syncLayerButtons();
loadAtlas();
requestAnimationFrame(frame);
