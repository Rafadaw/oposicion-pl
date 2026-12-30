// Noticias: lo que el buscador automático encuentra en boletines y webs oficiales, por días y con su enlace.
import { esc, hoyISO, sumarDias, fechaLarga, mayus, avisar } from '../util.js';
import { cabecera, pastilla } from '../vista.js';
import { novedades, comprobar, paraMi, sinVer, marcarVistas, cuando, diasParado, PAGINA_ROBOT } from '../novedades.js';

// Categoría: nombre y tono
export const CATEGORIAS = {
  mia: ['Tu oposición', 't-lav'], conv: ['Convocatorias', 't-ros'], leyes: ['Leyes del temario', 't-cie'],
  valencia: ['Policía de València', 't-mel'], sector: ['Policías locales', 't-men'],
};
const PRENSA = 'https://news.google.com/search?q=' + encodeURIComponent('"policía local" oposiciones Valencia') + '&hl=es&gl=ES&ceid=ES:es';
const POR_PAGINA = 40;
const nuevas = new Set();     // las que no habías visto al entrar: conservan la marca hasta que cierres la app
let filtro = '', cuantas = POR_PAGINA;

const dia = f => f === hoyISO() ? 'Hoy' : f === sumarDias(hoyISO(), -1) ? 'Ayer' : mayus(fechaLarga(f)) + (f.slice(0, 4) === hoyISO().slice(0, 4) ? '' : ` de ${f.slice(0, 4)}`);

const noticia = n => {
  const [nombre, tono] = CATEGORIAS[n.cat] || CATEGORIAS.sector;
  return `<li class="noticia ${tono}">
    <div class="fila"><span class="chip-serie"><i></i>${nombre}</span>${nuevas.has(n.id) ? '<span class="estado-mini good">Nueva</span>' : ''}</div>
    <h3><a href="${esc(n.enlace)}" target="_blank" rel="noopener">${esc(n.titulo)}</a></h3>
    ${n.texto ? `<p>${esc(n.texto)}</p>` : ''}
    ${n.temas?.length ? `<div class="chips">${n.temas.map(t => `<a class="chip" href="#tema/${Number(t)}">Tema ${Number(t)}</a>`).join('')}</div>` : ''}
    <p class="peq"><a href="${esc(n.enlace)}" target="_blank" rel="noopener">${esc(n.fuente || 'Fuente oficial')} ↗</a>${n.conv ? ` · <a href="#convocatorias/${esc(encodeURIComponent(n.conv))}">Ver la convocatoria</a>` : ''}</p>
  </li>`;
};

// El programa que busca funciona solo; si se para, hay que decirlo
export const avisoParado = () => diasParado() >= 3
  ? `<div class="aviso-caja mal">El buscador automático no trae nada desde ${cuando(novedades().actualizado)}. Puede haberse parado: <a href="${PAGINA_ROBOT}" target="_blank" rel="noopener">míralo en GitHub</a> (si pone «disabled», pulsa «Enable workflow»).</div>` : '';

const fuentes = d => `<details class="tarjeta" id="fuentes"><summary><h2>De dónde salen</h2></summary>
  <p>Un programa gratuito lee estas páginas dos veces al día (por la mañana y a media tarde) y publica aquí lo que encuentra. Sigue reglas fijas, así que puede equivocarse o saltarse algo: lo que vale es siempre el enlace oficial.</p>
  <ul class="lista">${d.fuentes.map(f => `<li><div class="item"><span class="sema ${f.ok ? 'good' : 'warn'}" role="img" aria-label="${f.ok ? 'funciona' : 'no ha respondido'}"></span>
    <span class="espacio"><a href="${esc(f.enlace)}" target="_blank" rel="noopener">${esc(f.nombre)}</a>
    <span class="peq" style="display:block">${f.ok ? `Leída ${cuando(f.fecha)}` : `No ha respondido (${esc(f.error || 'sin detalle')}). ${f.fecha ? `Última lectura: ${cuando(f.fecha)}` : 'Aún no se ha podido leer'}`}</span></span></div></li>`).join('')}</ul>
  <p class="peq">No llega a todo: el boletín de la provincia de Alicante no deja leerlo a programas, así que las bolsas de sus ayuntamientos no salen (sus oposiciones sí, por el BOE y el DOGV). Tampoco salen las bolsas que un ayuntamiento anuncia solo en su web.</p>
</details>`;

export async function pantalla(main) {
  const d = novedades();
  const cab = cabecera({ titulo: 'Noticias', sub: d ? `Última búsqueda: ${cuando(d.actualizado)}` : 'Boletines y webs oficiales, dos veces al día',
    volver: '#agenda', textoVolver: 'Volver a Agenda', accion: pastilla({ id: 'mirar', i: 'sincro', texto: 'Actualizar' }), s: 'agenda' });
  const alMirar = async e => {
    e.currentTarget.disabled = true;
    const r = await comprobar();
    if (!location.hash.startsWith('#noticias')) return;
    avisar(r === null ? 'No se ha podido conectar: prueba más tarde' : r ? 'Noticias actualizadas' : `Ya tienes lo último (${cuando(novedades().actualizado)})`);
    if (!r) pantalla(main);      // si ha llegado algo nuevo, la pantalla se repinta sola
  };

  if (!d) {
    main.innerHTML = `${cab}<p class="vacio" id="espera" aria-live="polite">Descargando las noticias…</p>`;
    main.querySelector('#mirar').onclick = alMirar;
    comprobar().then(r => { const e = main.querySelector('#espera'); if (r === null && e) e.textContent = 'No se han podido descargar las noticias. Comprueba la conexión y pulsa «Actualizar».'; });
    return;
  }

  sinVer().forEach(n => nuevas.add(n.id));
  marcarVistas();
  const todas = paraMi();
  if (filtro && !todas.some(n => n.cat === filtro)) filtro = '';
  const vis = todas.filter(n => !filtro || n.cat === filtro);
  const porDia = Map.groupBy ? Map.groupBy(vis.slice(0, cuantas), n => n.fecha) : vis.slice(0, cuantas).reduce((m, n) => m.set(n.fecha, [...(m.get(n.fecha) || []), n]), new Map());
  main.innerHTML = `${cab}
    ${avisoParado()}
    <div class="chips" role="group" aria-label="Qué noticias ver" style="margin-bottom:.9rem">
      <button class="chip" data-cat="" aria-pressed="${!filtro}">Todas</button>
      ${Object.entries(CATEGORIAS).filter(([k]) => todas.some(n => n.cat === k)).map(([k, [nombre]]) => `<button class="chip" data-cat="${k}" aria-pressed="${filtro === k}">${nombre}</button>`).join('')}
    </div>
    ${[...porDia].map(([f, ns]) => `<p class="titulo-grupo">${dia(f)}</p><section class="tarjeta"><ul class="noticias">${ns.map(noticia).join('')}</ul></section>`).join('')
      || '<p class="vacio">No hay noticias de los últimos tres meses.</p>'}
    ${vis.length > cuantas ? '<p><button class="btn ancho" id="mas">Ver más antiguas</button></p>' : ''}
    <p class="peq">De otros ayuntamientos solo salen las bases y los plazos. Si marcas «Me interesa» en una convocatoria, también verás aquí sus listas, tribunales y fechas de examen.</p>
    <p style="margin-bottom:1rem"><a class="btn" href="${PRENSA}" target="_blank" rel="noopener">Buscar más en la prensa ↗</a></p>
    ${fuentes(d)}`;

  main.querySelector('#mirar').onclick = alMirar;
  main.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { filtro = b.dataset.cat; cuantas = POR_PAGINA; pantalla(main); });
  main.querySelector('#mas')?.addEventListener('click', () => { cuantas += POR_PAGINA; pantalla(main); });
}
