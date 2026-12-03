/* =========================================================
   FLUXO+ — datos de primeshows.org y sportsindx.st
   ========================================================= */
const CFG = {
  SHOWS: "https://primeshows.org",
  SPORTS: "https://sportsindx.st",
  REFRESCO: 45000,
  LIMITE: 8000,
  PROXIES: [
    u => "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(u),
    u => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u),
    u => "https://corsproxy.io/?url=" + encodeURIComponent(u)
  ]
};

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const esc = (t = "") => String(t).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

const SEMILLA = window.SEMILLA || { peliculas: [], series: [] };
const conLimite = (p, ms = CFG.LIMITE) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("Tiempo agotado")), ms))]);

/* ---------- red ---------- */
async function texto(url) {
  let ultimo;
  for (const p of CFG.PROXIES) {
    try {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), CFG.LIMITE);
      const r = await fetch(p(url), { signal: c.signal });
      clearTimeout(t);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const txt = await r.text();
      if (txt.length > 400) return txt;
      throw new Error("Vacío");
    } catch (e) { ultimo = e; }
  }
  throw ultimo || new Error("Sin conexión");
}

const docDe = async url => new DOMParser().parseFromString(await texto(url), "text/html");
const absoluta = u => !u ? "" : u.startsWith("http") ? u : CFG.SHOWS + u;

/* ---------- aviso ---------- */
function aviso(html) {
  const b = $("#aviso");
  if (!b) return;
  b.innerHTML = html;
  b.hidden = false;
}
if (location.protocol === "file:") {
  aviso(`Abriendo con <code>file://</code> — el catálogo local funciona, los datos en vivo necesitan servidor: <code>python -m http.server 8080</code>`);
}

/* ---------- parser ---------- */
function extraer(doc) {
  const salida = [], vistos = new Set();
  doc.querySelectorAll('a[href*="/movies/"], a[href*="/tv/"]').forEach(a => {
    const m = (a.getAttribute("href") || "").match(/\/(movies|tv)\/([a-z0-9-]+)/i);
    if (!m || vistos.has(m[2])) return;
    vistos.add(m[2]);
    const img = a.querySelector("img");
    const txt = (a.textContent || "").replace(/\s+/g, " ").trim();
    const nota = (txt.match(/^\s*(\d(?:\.\d)?)\b/) || [])[1] || "";
    const anio = (txt.match(/\b(19|20)\d{2}\b/g) || []).pop() || "";
    const titulo = (img?.alt || "").trim() ||
      txt.replace(/^\d(?:\.\d)?/, "").replace(/\b(Movie|TV|Anime)\b/, "").replace(/\b(19|20)\d{2}\b/, "").trim();
    if (!titulo) return;
    salida.push({
      clave: m[2],
      tipo: m[1] === "movies" ? "pelicula" : "serie",
      titulo,
      poster: absoluta(img?.getAttribute("src") || ""),
      nota: nota && nota !== "0" ? nota : "",
      anio,
      url: CFG.SHOWS + a.getAttribute("href")
    });
  });
  return salida;
}

const catalogo = async ruta => extraer(await docDe(CFG.SHOWS + ruta));

/* ---------- semilla ---------- */
const local = tipo => (tipo === "pelicula" ? SEMILLA.peliculas : SEMILLA.series).map(o => ({
  ...o, tipo, clave: o.slug,
  url: CFG.SHOWS + (tipo === "pelicula" ? "/movies/" : "/tv/") + o.slug
}));

/* ---------- Mi lista ---------- */
const CLAVE = "fluxo:lista";
const lista = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; } };
const guardar = l => { try { localStorage.setItem(CLAVE, JSON.stringify(l)); } catch {} };
const estaEnLista = k => lista().some(i => i.clave === k);

function alternar(item) {
  const l = lista(), i = l.findIndex(x => x.clave === item.clave);
  if (i > -1) { l.splice(i, 1); toast("Quitado de Mi lista"); }
  else { l.unshift(item); toast("Guardado en Mi lista"); }
  guardar(l);
}

let tToast;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("ver");
  clearTimeout(tToast);
  tToast = setTimeout(() => t.classList.remove("ver"), 2100);
}

/* ---------- tarjetas ---------- */
function tarjeta(it, i = 0) {
  const poster = it.poster
    ? `<img src="${esc(it.poster)}" alt="${esc(it.titulo)}" loading="lazy" onerror="this.closest('.tarjeta').classList.add('sin-img');this.remove()">`
    : "";
  return `<button class="tarjeta ${it.poster ? "" : "sin-img"}" data-abrir="${esc(it.clave)}" style="animation-delay:${Math.min(i, 12) * 22}ms">
    <div class="caja">
      ${it.nota ? `<span class="nota">★ ${esc(it.nota)}</span>` : ""}
      <span class="tipo">${it.tipo === "serie" ? "Serie" : "Película"}</span>
      ${poster}
      <span class="velo"><span><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg></span></span>
    </div>
    <p class="t">${esc(it.titulo)}</p>
    <p class="m">${esc(it.anio || "—")}</p>
  </button>`;
}

const esqueletos = (n = 8) => Array.from({ length: n }, () => `<div class="esqueleto"></div>`).join("");

/* ---------- router ---------- */
let token = 0, reloj = null;
const memoria = new Map();
const recordar = it => memoria.set(it.clave, it);

const RUTAS = {
  inicio: vInicio,
  peliculas: () => vCatalogo("pelicula"),
  series: () => vCatalogo("serie"),
  deportes: vDeportes,
  milista: vMiLista
};

async function navegar() {
  const ruta = (location.hash.replace("#", "") || "inicio").split("?")[0];
  const fn = RUTAS[ruta] || vInicio;
  const mio = ++token;
  clearInterval(reloj);
  $$("[data-ruta]").forEach(a => a.classList.toggle("activo", a.dataset.ruta === ruta));
  $("#vista").innerHTML = `<div class="cargador" role="status" aria-label="Cargando"></div>`;
  window.scrollTo(0, 0);
  try {
    const html = await conLimite(fn(), 14000);
    if (mio === token && html) $("#vista").innerHTML = html;
  } catch (e) {
    if (mio === token) $("#vista").innerHTML = `
      <div class="error"><strong>No se pudo cargar</strong>
      <p>${esc(e.message || "Error de red")}</p>
      <button class="btn btn-mini" style="margin-top:12px" onclick="navegar()">Reintentar</button></div>`;
  }
}

/* ---------- inicio ---------- */
function vInicio() {
  const peli = local("pelicula"), serie = local("serie");
  [...peli, ...serie].forEach(recordar);
  const hero = peli[0];

  setTimeout(mejorarInicio, 0);
  setTimeout(cargarVivoInicio, 0);

  return `<section class="hero">
    ${hero?.poster ? `<img class="hero-img" src="${esc(hero.poster)}" alt="" fetchpriority="high">` : ""}
    <div class="hero-in">
      <span class="hero-tag">★ Destacado hoy</span>
      <h2>${esc(hero?.titulo || "FLUXO+")}</h2>
      <p>Película${hero?.anio ? " · " + esc(hero.anio) : ""} · Ficha completa, reparto y tráiler.</p>
      <div class="hero-acciones">
        <button class="btn btn-primario" data-abrir="${esc(hero?.clave || "")}">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>Ver ahora</button>
        <button class="btn" data-abrir="${esc(hero?.clave || "")}">Más información</button>
      </div>
    </div></section>

    <section class="seccion"><div class="seccion-cab"><h2>En tendencia</h2><a class="mas" href="#peliculas">Ver todo</a></div>
      <div class="fila" id="fila-peli">${peli.map(tarjeta).join("")}</div></section>

    <section class="seccion"><div class="seccion-cab"><h2>Series que son tendencia</h2><a class="mas" href="#series">Ver todo</a></div>
      <div class="fila" id="fila-serie">${serie.map(tarjeta).join("")}</div></section>

    <section class="seccion"><div class="seccion-cab"><h2>Hoy en el deporte</h2><a class="mas" href="#deportes">Calendario</a></div>
      <div id="vivo-inicio"><p class="vacio">Cargando marcadores…</p></div></section>`;
}

async function mejorarInicio() {
  try {
    const [p, s] = await Promise.all([
      conLimite(catalogo("/section/trending/movie")),
      conLimite(catalogo("/section/trending/tv"))
    ]);
    if (p.length > 4) { p.forEach(recordar); $("#fila-peli").innerHTML = p.slice(0, 14).map(tarjeta).join(""); }
    if (s.length > 4) { s.forEach(recordar); $("#fila-serie").innerHTML = s.slice(0, 14).map(tarjeta).join(""); }
  } catch {}
}

async function cargarVivoInicio() {
  const cont = $("#vivo-inicio");
  if (!cont) return;
  try {
    const d = await conLimite(agenda(), 10000);
    const hoy = new Date().toDateString();
    const proy = d.flatMap(c => c.eventos).filter(e => new Date(e.ts).toDateString() === hoy).slice(0, 5);
    cont.innerHTML = proy.length ? proy.map(filaPartido).join("") : `<p class="vacio">Sin eventos programados para hoy.</p>`;
  } catch {
    cont.innerHTML = `<p class="vacio">Marcadores no disponibles ahora. <a class="mas" href="#deportes">Ver calendario</a></p>`;
  }
}

/* ---------- catálogos ---------- */
function vCatalogo(tipo) {
  const items = local(tipo);
  items.forEach(recordar);
  const esPeli = tipo === "pelicula";

  setTimeout(async () => {
    try {
      const vivos = await conLimite(catalogo(esPeli ? "/section/trending/movie" : "/section/trending/tv"));
      if (vivos.length > 4) {
        vivos.forEach(recordar);
        const r = $("#rejilla-cat");
        if (r) r.innerHTML = vivos.map(tarjeta).join("");
      }
    } catch {}
  }, 0);

  return `<section class="seccion">
    <div class="seccion-cab"><h2>${esPeli ? "Películas en tendencia" : "Series en tendencia"}</h2><span class="contador">${items.length}</span></div>
    <div class="rejilla" id="rejilla-cat">${items.map(tarjeta).join("")}</div></section>`;
}

/* ---------- deportes ---------- */
let agendaCache = null;

async function agenda() {
  if (agendaCache && Date.now() - agendaCache.t < 60000) return agendaCache.d;
  const doc = await docDe(CFG.SPORTS + "/new1");
  const cats = [];
  doc.querySelectorAll("details[data-category]").forEach(det => {
    const nombre = det.querySelector(".category-name")?.textContent?.trim() || det.dataset.category;
    const eventos = [];
    det.querySelectorAll("a.match-row").forEach(a => {
      const ts = Number(a.querySelector("[data-timestamp]")?.dataset.timestamp || 0);
      if (!ts) return;
      eventos.push({
        titulo: a.querySelector(".match-title")?.textContent?.trim() || a.textContent.trim(),
        ts,
        slug: (a.getAttribute("href") || "").split("/match/")[1],
        vivo: !!a.querySelector(".match-live-tag")
      });
    });
    if (eventos.length) cats.push({ nombre, eventos });
  });
  const d = cats.sort((a, b) => b.eventos.length - a.eventos.length);
  agendaCache = { t: Date.now(), d };
  return d;
}

function filaPartido(e) {
  const partes = e.titulo.split(/\s+vs\.?\s+|\s+at\s+/);
  const hora = new Date(e.ts).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  return `<button class="partido" data-partido="${esc(e.slug || "")}">
    <span class="equipo">${esc(partes[0] || e.titulo)}</span>
    <span class="hora">${e.vivo ? `<span class="pill-vivo">VIVO</span>` : hora}</span>
    <span class="equipo visita">${esc(partes[1] || "")}</span>
  </button>`;
}

async function vDeportes() {
  let cats;
  try { cats = await conLimite(agenda(), 12000); }
  catch {
    return `<section class="seccion">
      <div class="seccion-cab"><h2>Calendario deportivo</h2></div>
      <div class="error"><strong>No se pudo leer el calendario</strong>
        <p>El proxy está saturado o estás abriendo con <code>file://</code>.</p>
        <div style="display:flex;gap:8px;justify-content:center;margin-top:12px;flex-wrap:wrap">
          <button class="btn btn-mini" onclick="navegar()">Reintentar</button>
          <a class="btn btn-mini" href="${CFG.SPORTS}/new1" target="_blank" rel="noopener">Abrir SportsindX</a>
        </div>
      </div></section>`;
  }

  const todos = cats.flatMap(c => c.eventos);
  const vivos = todos.filter(e => e.vivo);
  const dias = [...new Set(todos.map(e => new Date(e.ts).toDateString()))];

  reloj = setInterval(() => {
    if (document.visibilityState === "visible" && location.hash.includes("deportes")) {
      agendaCache = null;
      navegar();
    }
  }, CFG.REFRESCO);

  const chips = [
    `<button class="chip" data-dia="vivo" aria-pressed="false">En vivo (${vivos.length})</button>`,
    ...dias.map((d, i) => `<button class="chip" data-dia="${i}" aria-pressed="${i === 0}">${new Date(d).toLocaleDateString("es", { weekday: "short", day: "numeric", month: "short" })}</button>`)
  ].join("");

  const grupoVivo = `<div data-grupo="vivo" hidden><p class="dia">Ahora mismo</p>${
    vivos.length ? vivos.map(filaPartido).join("") : `<p class="vacio">Nada en vivo ahora mismo.</p>`}</div>`;

  const grupos = dias.map((d, i) => {
    const bloques = cats.map(c => {
      const ev = c.eventos.filter(e => new Date(e.ts).toDateString() === d);
      if (!ev.length) return "";
      return `<p class="cat-tit">${esc(c.nombre)}<span class="n">${ev.length}</span></p>${ev.map(filaPartido).join("")}`;
    }).join("");
    return `<div data-grupo="${i}" ${i ? "hidden" : ""}>
      <p class="dia">${new Date(d).toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}</p>${bloques}</div>`;
  }).join("");

  return `<section class="seccion">
    <div class="seccion-cab"><h2>Calendario deportivo</h2><span class="contador">${todos.length} eventos</span></div>
    <div class="chips">${chips}</div>
    <div id="grupos">${grupoVivo}${grupos || `<p class="vacio">Sin eventos.</p>`}</div>
  </section>`;
}

/* ---------- mi lista ---------- */
function vMiLista() {
  const l = lista();
  if (!l.length) return `<section class="seccion"><div class="seccion-cab"><h2>Mi lista</h2></div>
    <p class="vacio">Todavía no guardaste nada. Abre una ficha y pulsa «Mi lista».</p></section>`;
  l.forEach(recordar);
  return `<section class="seccion"><div class="seccion-cab"><h2>Mi lista</h2><span class="contador">${l.length}</span></div>
    <div class="rejilla">${l.map(tarjeta).join("")}</div></section>`;
}

/* ---------- modal ---------- */
let focoPrevio = null;

function abrirModal(html) {
  focoPrevio = document.activeElement;
  const p = $("#modal-panel");
  p.innerHTML = html;
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
  p.focus();
}

function cerrarModal() {
  $("#modal").hidden = true;
  document.body.style.overflow = "";
  $("#modal-panel").innerHTML = "";
  focoPrevio?.focus?.();
}

async function ficha(clave) {
  const it = memoria.get(clave);
  if (!it) return;
  abrirModal(`<div class="cargador"></div>`);

  const url = it.url || (CFG.SHOWS + (it.tipo === "pelicula" ? "/movies/" : "/tv/") + it.clave);
  let d = null;
  try { d = await conLimite(docDe(url), 9000); } catch {}

  const desc = d?.querySelector('meta[name="description"]')?.content || "";
  const portada = d?.querySelector('meta[property="og:image"]')?.content || it.poster;
  const trailer = d?.querySelector('iframe[src*="youtube"]')?.getAttribute("src") || "";
  const sinopsis = d?.querySelector("h2")?.parentElement?.querySelector("p")?.textContent?.trim() || desc;
  const duracion = (d?.body?.textContent || "").match(/(\d{2,3})\s*minutes/)?.[1] || "";
  const generos = d ? [...new Set($$('a[href*="genre="]', d).map(a => a.textContent.trim()))].slice(0, 4) : [];
  const reparto = d ? $$("li button span", d).map(s => s.textContent.trim()).filter(Boolean).slice(0, 10) : [];
  const guardado = estaEnLista(clave);

  $("#modal-panel").innerHTML = `
    <button class="btn-icono btn-redondo modal-cerrar" data-cerrar aria-label="Cerrar">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    ${portada ? `<div class="modal-hero"><img src="${esc(portada)}" alt=""></div>` : ""}
    <div class="modal-cuerpo">
      <h2 id="modal-titulo">${esc(it.titulo)}</h2>
      <div class="modal-meta">
        ${it.anio ? `<span>${esc(it.anio)}</span>` : ""}
        <span>${it.tipo === "serie" ? "Serie" : "Película"}</span>
        ${it.nota ? `<span>★ ${esc(it.nota)}</span>` : ""}
        ${duracion ? `<span>${esc(duracion)} min</span>` : ""}
      </div>
      <div class="modal-acciones">
        <a class="btn btn-primario" href="${esc(url)}" target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>Ver en Primeshows</a>
        <button class="btn" data-lista="${esc(clave)}">${guardado ? "Quitar de Mi lista" : "＋ Mi lista"}</button>
      </div>
      ${trailer ? `<div class="trailer"><iframe src="${esc(trailer)}" title="Tráiler" allow="autoplay; encrypted-media; fullscreen" allowfullscreen loading="lazy"></iframe></div>` : ""}
      <p>${esc(sinopsis || "Sin sinopsis disponible.")}</p>
      ${generos.length ? `<p class="extra"><b>Géneros:</b> ${generos.map(esc).join(" · ")}</p>` : ""}
      ${reparto.length ? `<p class="extra"><b>Reparto:</b> ${reparto.map(esc).join(", ")}</p>` : ""}
    </div>`;
}

/* ---------- partido ---------- */
async function partido(slug) {
  if (!slug) return;
  abrirModal(`<div class="cargador"></div>`);
  const url = `${CFG.SPORTS}/match/${slug}`;
  let d = null;
  try { d = await conLimite(docDe(url), 9000); } catch {}

  const fila = d?.querySelector("[data-links]");
  let enlaces = [];
  try { enlaces = JSON.parse(fila?.dataset.links || "[]").filter(l => l.embedUrl); } catch {}

  const titulo = d?.querySelector("h1")?.textContent?.trim() || fila?.dataset.title || slug.replace(/-/g, " ");
  const arranque = Number(d?.querySelector("[data-kickoff]")?.dataset.kickoff || 0);

  $("#modal-panel").innerHTML = `
    <button class="btn-icono btn-redondo modal-cerrar" data-cerrar aria-label="Cerrar">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <div class="modal-cuerpo" style="margin-top:0;padding-top:22px">
      <h2 id="modal-titulo">${esc(titulo)}</h2>
      <div class="modal-meta">
        ${arranque ? `<span>${esc(new Date(arranque).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" }))}</span>` : ""}
        <span>SportsindX</span>
      </div>
      ${enlaces.length ? `
        <div class="servidores">${enlaces.map((l, i) =>
          `<button data-servidor="${i}" aria-pressed="${i === 0}">${esc(l.name || "Servidor " + (i + 1))}${l.hd ? " · HD" : ""}</button>`).join("")}</div>
        <div class="reproductor"><iframe id="repro" src="${esc(enlaces[0].embedUrl)}" title="${esc(titulo)}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
      : `<div class="aviso">Sin reproductores publicados todavía. Suelen abrirse 60 minutos antes del inicio.</div>`}
      <div class="modal-acciones">
        <a class="btn btn-primario" href="${esc(url)}" target="_blank" rel="noopener">Abrir en SportsindX</a>
        <button class="btn" data-cerrar>Volver</button>
      </div>
    </div>`;

  $("#modal-panel")._enlaces = enlaces;
}

/* ---------- búsqueda ---------- */
let tBuscar;
async function buscar(q) {
  const cont = $("#resultados");
  if (q.trim().length < 2) { cont.innerHTML = `<p class="vacio">Escribe al menos 2 letras.</p>`; return; }
  cont.innerHTML = `<div class="cargador"></div>`;
  try {
    const items = await conLimite(catalogo("/search?q=" + encodeURIComponent(q)), 10000);
    items.forEach(recordar);
    cont.innerHTML = items.length
      ? `<div class="rejilla">${items.map(tarjeta).join("")}</div>`
      : `<p class="vacio">Nada encontrado para «${esc(q)}».</p>`;
  } catch {
    const filtro = [...local("pelicula"), ...local("serie")]
      .filter(i => i.titulo.toLowerCase().includes(q.toLowerCase()));
    filtro.forEach(recordar);
    cont.innerHTML = filtro.length
      ? `<div class="rejilla">${filtro.map(tarjeta).join("")}</div><p class="vacio">Resultados del catálogo local.</p>`
      : `<p class="vacio">Sin conexión y nada parecido en el catálogo local.</p>`;
  }
}

/* ---------- eventos ---------- */
document.addEventListener("click", e => {
  const t = e.target.closest("[data-abrir],[data-cerrar],[data-lista],[data-dia],[data-partido],[data-servidor]");
  if (!t) return;

  if (t.dataset.abrir) { ficha(t.dataset.abrir); cerrarBuscador(); }
  if (t.hasAttribute("data-cerrar")) cerrarModal();

  if (t.dataset.lista) {
    const it = memoria.get(t.dataset.lista);
    if (it) {
      alternar(it);
      t.textContent = estaEnLista(it.clave) ? "Quitar de Mi lista" : "＋ Mi lista";
    }
  }

  if (t.dataset.dia !== undefined) {
    $$(".chip").forEach(c => c.setAttribute("aria-pressed", String(c === t)));
    $$("[data-grupo]").forEach(g => (g.hidden = g.dataset.grupo !== t.dataset.dia));
  }

  if (t.dataset.partido) partido(t.dataset.partido);

  if (t.dataset.servidor) {
    const enlaces = $("#modal-panel")._enlaces || [];
    const l = enlaces[Number(t.dataset.servidor)];
    const repro = $("#repro");
    if (l && repro) {
      repro.src = l.embedUrl;
      $$(".servidores button").forEach(b => b.setAttribute("aria-pressed", String(b === t)));
    }
  }
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape") { cerrarModal(); cerrarBuscador(); }
  if (e.key === "Tab" && !$("#modal").hidden) {
    const f = $$("button, a[href], iframe", $("#modal-panel")).filter(x => !x.disabled);
    if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
});

function abrirBuscador() {
  $("#buscador").hidden = false;
  $("#abrir-buscar").setAttribute("aria-expanded", "true");
  $("#q").focus();
}
function cerrarBuscador() {
  $("#buscador").hidden = true;
  $("#abrir-buscar").setAttribute("aria-expanded", "false");
}

$("#abrir-buscar").addEventListener("click", abrirBuscador);
$("#cerrar-buscar").addEventListener("click", cerrarBuscador);
$("#q").addEventListener("input", e => {
  clearTimeout(tBuscar);
  tBuscar = setTimeout(() => buscar(e.target.value), 420);
});

window.addEventListener("hashchange", navegar);
navegar();