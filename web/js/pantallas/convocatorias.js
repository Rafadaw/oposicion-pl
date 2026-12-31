// Convocatorias: oposiciones de agente, bolsas de interinos y otras fechas clave de la Comunitat Valenciana. Se juntan tres listas:
// - la revisada a mano que trae la app (contenido/convocatorias.json);
// - las que el buscador automático detecta en los boletines (novedades.js). Si una es de la lista revisada, solo le añade lo nuevo;
// - las tuyas y tus correcciones, en el almacén «convocatorias»: con la misma clave, sustituyen a la de la app.
import { db, nuevoId } from '../db.js';
import { esc, estado, hoyISO, aISO, deISO, fechaCorta, diasHasta, abrirDialogo, avisar, cambiarAjustes, descargar, elegirArchivo, cuantos } from '../util.js';
import { cabecera, pastilla } from '../vista.js';
import { novedades, cuando } from '../novedades.js';
import { actualizarTodo } from '../actualizar.js';
import { avisoParado } from './noticias.js';
import { aICS } from '../ics.js';

export const TIPOS = { oposicion: 'Oposición', bolsa: 'Bolsa de interinos', oep: 'Oferta de empleo', curso: 'Curso IVASPE', otro: 'Otro' };
const PROVINCIAS = ['Valencia', 'Alicante', 'Castellón'];
const ETQ_FECHA = { bases: 'Bases publicadas', inscripcionDesde: 'Inscripción desde', inscripcionHasta: 'Inscripción hasta', examen: 'Examen' };
// Las ofertas de empleo de Policía Local en el buscador de la Generalitat (para mirar las bolsas de Alicante, que no llegan aquí)
const BUSCADOR_GVA = 'https://sede.gva.es/es/cercador-ocupacio-publica?descripcion=policia+local&tipoOrganismo=EELL';

let lista_ = null;
async function deLaApp() {
  if (!lista_) lista_ = await fetch('contenido/convocatorias.json').then(r => r.ok ? r.json() : []).catch(() => []);
  return lista_;
}
const esMarco = c => c.id.startsWith('marco-');
const sinTildes = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const unDia = f => /^\d{4}-\d{2}-\d{2}$/.test(f || '') && aISO(deISO(f)) === f ? f : null;      // solo fechas de verdad

// Lo que se puede corregir de una ficha. De las de la app se apunta en «cambiada» qué has tocado: el resto sigue al día con lo que ella traiga
const CLAVES = ['organismo', 'titulo', 'tipo', 'provincia', 'plazas', 'sistema', 'estado', 'tasa', 'requisitos', 'boletin', 'enlace', 'notas',
  'fechas.bases', 'fechas.inscripcionDesde', 'fechas.inscripcionHasta', 'fechas.examen', 'fechas.otras'];
const valor = (c, k) => k.startsWith('fechas.') ? c.fechas?.[k.slice(7)] : c[k];
const poner = (c, k, v) => { if (k.startsWith('fechas.')) c.fechas[k.slice(7)] = v; else c[k] = v; };
const vacio = v => v == null || v === '' || (Array.isArray(v) && !v.length);
const distintas = (a, b) => CLAVES.filter(k => !(vacio(valor(a, k)) && vacio(valor(b, k))) && JSON.stringify(valor(a, k)) !== JSON.stringify(valor(b, k)));
// Las corregidas con la versión 21 o una anterior no dicen qué se tocó: valen enteras (y si allí se corrige una de estas, la lista se quita sola)
const tocado = mia => Array.isArray(mia.cambiada) ? mia.cambiada : null;
function conLoMio(c, mia) {
  const suyo = tocado(mia);
  if (!suyo) return mia;
  const r = { ...c, fechas: { ...c.fechas } };
  suyo.forEach(k => poner(r, k, valor(mia, k)));
  if (suyo.some(k => k.startsWith('fechas.inscripcion'))) Object.assign(r, { calculada: false, plazo: null });
  return r;
}

// A una ficha revisada se le suma lo que el buscador ha visto después de revisarla y, si le faltaba, el plazo
function conNovedades(c, a) {
  if (!a) return c;
  const f = c.fechas || {}, g = a.fechas, rev = c.revisado || '';
  const r = { ...c, hitos: a.hitos, nuevos: a.hitos.filter(h => h.fecha > rev), movilidad: c.movilidad ?? (a.plazas === c.plazas ? a.movilidad : null) };
  if (g.inscripcionHasta && (!f.inscripcionHasta || (g.inscripcionDesde > rev && g.inscripcionHasta > f.inscripcionHasta))) {
    Object.assign(r, { fechas: { ...f, inscripcionDesde: g.inscripcionDesde, inscripcionHasta: g.inscripcionHasta }, plazo: a.plazo, calculada: true });
  }
  return r;
}

// Todas, con tus cambios encima. Las que has quitado van aparte
export async function todas({ quitadas = false } = {}) {
  const propias = new Map((await db.todos('convocatorias')).map(c => [c.id, c]));
  const revisadas = await deLaApp(), nov = novedades(), auto = nov?.convocatorias || [];
  const ids = new Set(revisadas.map(c => c.id)), porFicha = new Map(auto.filter(a => a.ficha).map(a => [a.ficha, a]));
  // Si una detectada pasa a tener ficha revisada, lo que hicieras con ella (seguirla, corregirla o quitarla) pasa a la ficha
  const suFicha = id => auto.find(a => a.id === id && ids.has(a.ficha))?.ficha || id;
  const alDia = lista => [...new Set((lista || []).map(suFicha))];
  if (alDia(estado.ajustes.seguidas).join() !== (estado.ajustes.seguidas || []).join()) await cambiarAjustes(a => ({ seguidas: alDia(a.seguidas) }));
  for (const c of [...propias.values()]) {
    const id = suFicha(c.id);
    if (id === c.id) continue;
    const { _uid, _mod, ...resto } = c;
    if (!propias.has(id)) { propias.set(id, { ...resto, id }); await db.guardar('convocatorias', propias.get(id)); }
    propias.delete(c.id);
    await db.borrar('convocatorias', c.id);
  }
  const base = [...revisadas.map(c => conNovedades(c, porFicha.get(c.id))), ...auto.filter(a => !ids.has(a.ficha)).map(a => ({ ...a, auto: true, calculada: !!a.fechas.inscripcionHasta }))];
  const res = base.map(c => {
    const mia = propias.get(c.id);
    const suyo = { documentos: nov?.miOposicion?.ficha === c.id ? nov.documentos : null, hitos: c.hitos, deApp: true };
    if (!mia) return { ...c, ...suyo };
    const tuya = mia.revisado || '', masNueva = (c.revisado || '') > tuya, t = tocado(mia);      // masNueva: ¿la app la ha revisado después que tú?
    return { ...conLoMio(c, mia), ...suyo, oculta: mia.oculta, mia, base: c, cambiada: !t || t.length > 0,
      nuevos: (c.hitos || []).filter(h => h.fecha > (masNueva && t ? c.revisado : tuya)),
      masNueva: masNueva && (!t || t.some(k => k !== 'notas')) };
  });
  for (const c of propias.values()) if (!c.oculta && !base.some(x => x.id === c.id)) res.push({ ...c, mia: c, propia: true });
  return res.filter(c => !c.oculta === !quitadas);
}

// Estado según las fechas (si las hay) y, si no, el que pone la ficha
export function estadoDe(c) {
  const h = hoyISO(), f = c.fechas || {}, desde = unDia(f.inscripcionDesde), hasta = unDia(f.inscripcionHasta);
  if (desde && h < desde) return 'proxima';
  if (hasta && h <= hasta) return 'abierta';
  if (f.examen && h <= f.examen) return 'en curso';
  if (hasta) return ['cerrada', 'resuelta'].includes(c.estado) ? c.estado : 'en curso';      // ha pasado el plazo, pero quedan listas y exámenes
  // Se ha abierto, pero no se sabe hasta cuándo: se da por abierta durante un mes
  if (['mirar', 'abierta'].includes(c.estado) || (!c.estado && desde)) return diasHasta(desde || unDia(f.bases) || unDia(c.revisado) || h) >= -30 ? 'abierta' : 'en curso';
  return c.estado || (f.examen ? 'en curso' : 'anunciada');
}
const NOMBRE_ESTADO = { abierta: 'Inscripción abierta', proxima: 'Inscripción próxima', anunciada: 'Anunciada', 'en curso': 'En curso', cerrada: 'Cerrada', resuelta: 'Resuelta' };
const CLASE_ESTADO = { abierta: 'dominado', proxima: 'repasado', anunciada: 'repasado', 'en curso': 'primera', cerrada: '', resuelta: '' };

// Todas las fechas de una convocatoria, ordenadas
export function fechasDe(c) {
  const f = c.fechas || {};
  const otras = (Array.isArray(f.otras) ? f.otras : []).filter(o => unDia(o?.fecha)).map(o => ({ fecha: o.fecha, que: o.que }));
  // si una fecha «otra» ya cuenta lo mismo con más detalle (p. ej. el examen), no se repite la genérica (salvo los plazos de inscripción)
  const generales = Object.entries(ETQ_FECHA).filter(([k]) => unDia(f[k])).map(([k, que]) => ({ fecha: f[k], que, clave: k }))
    .filter(x => x.clave.startsWith('inscripcion') || !otras.some(o => o.fecha === x.fecha));
  return [...generales, ...otras].sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// Próximas fechas de las convocatorias que sigues (para la pantalla Hoy)
export async function proximosPlazos(dias = 60) {
  const seg = new Set(estado.ajustes.seguidas || []);
  if (!seg.size) return [];
  const h = hoyISO();
  return (await todas()).filter(c => seg.has(c.id)).flatMap(c => fechasDe(c).filter(x => x.fecha >= h && diasHasta(x.fecha) <= dias).map(x => ({ ...x, c })))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// ---------- Pantalla ----------
const GRUPOS = {
  abiertas: ['Abiertas', ['abierta']], anunciadas: ['Anunciadas', ['proxima', 'anunciada']], curso: ['En curso', ['en curso']], cerradas: ['Cerradas', ['cerrada', 'resuelta']],
};
const EXPLICA = {
  abiertas: 'Puedes apuntarte ahora. Primero, las que antes acaban.',
  anunciadas: 'Tienen las bases publicadas, pero el plazo aún no se ha abierto. En las oposiciones se abre cuando salen en el BOE.',
  curso: 'El plazo ya ha pasado: listas, tribunales y exámenes.',
  cerradas: 'Terminadas o con el plazo cerrado.',
  sigo: 'Las que has marcado con «Me interesa». Sus plazos salen en Inicio y sus novedades, en Noticias.',
};
const filtro = { grupo: 'abiertas', provincia: '', tipo: '', texto: '' };
let cuantas = 40;

// «Ajuntament d'Oriola / Ayuntamiento de Orihuela» → «Oriola / Orihuela»
const pueblo = c => (c.organismo || '').replace(/(?:Ajuntament|Ayuntamiento)\s+(?:del\s+|de\s+|d['’])?/gi, '').trim() || c.titulo;
const ultimoPaso = c => [...(c.nuevos || []), ...(c.hitos || [])].at(-1);
const movida = c => ultimoPaso(c)?.fecha || fechasDe(c).filter(x => x.fecha <= hoyISO()).at(-1)?.fecha || '';

// Las que están desplegadas (y «Quitadas»)
const desplegable = (main, id) => { const c = main.querySelector('#' + CSS.escape(id)); return c?.matches('details') ? c : c?.querySelector('details'); };
const desplegadas = main => [...main.querySelectorAll('[id]')].map(x => x.id).filter(id => /^(c-|quitadas$)/.test(id) && desplegable(main, id)?.open);

export async function pantalla(main, params = [], anterior = '', nueva = true) {
  const lista = await todas(), fuera = await todas({ quitadas: true }), nov = novedades();
  const seg = new Set(estado.ajustes.seguidas || []);
  const grupoDe = c => Object.keys(GRUPOS).find(g => GRUPOS[g][1].includes(estadoDe(c))) || 'curso';
  // Si vienes de una noticia (#convocatorias/clave), se enseña esa
  const pide = nueva && params[0], ficha = nov?.convocatorias.find(a => a.id === pide)?.ficha;      // si solo se repinta, no te mueve de donde estés
  const pedida = pide && lista.find(c => c.id === pide || c.id === ficha);
  if (pide && !pedida) avisar(fuera.some(c => c.id === pide || c.id === ficha) ? 'La quitaste: está al final, en «Quitadas»' : 'Esa convocatoria ya no está en la lista');
  if (pedida && !esMarco(pedida)) Object.assign(filtro, { grupo: grupoDe(pedida), provincia: '', tipo: '', texto: '' });
  // Las fichas «marco-…» explican la norma (p. ej. los interinos): van aparte, al final
  const normales = lista.filter(c => !esMarco(c)), marcos = lista.filter(esMarco);
  const cuenta = g => normales.filter(c => grupoDe(c) === g).length;
  const mias = normales.filter(c => seg.has(c.id)).length;
  if (filtro.grupo === 'sigo' && !mias) filtro.grupo = 'abiertas';
  if (!normales.some(c => c.tipo === filtro.tipo)) filtro.tipo = '';      // ya no queda ninguna de ese tipo
  const abiertas = nueva ? [] : desplegadas(main);

  main.innerHTML = `
    ${cabecera({ titulo: 'Convocatorias', sub: `${nov ? `Última búsqueda: ${cuando(nov.actualizado)}` : 'Oposiciones de agente y bolsas de interinos'} · <button type="button" class="btn-txt en-linea" id="mirar">Actualizar</button>`, volver: '#agenda', textoVolver: 'Volver a Agenda',
      accion: pastilla({ id: 'nueva', texto: 'Añadir' }), s: 'conv' })}
    ${avisoParado()}
    <div class="chips" role="group" aria-label="Qué convocatorias ver">
      ${Object.entries(GRUPOS).map(([g, [nombre]]) => `<button class="chip" data-g="${g}" aria-pressed="${filtro.grupo === g}">${nombre} (${cuenta(g)})</button>`).join('')}
      ${mias ? `<button class="chip" data-g="sigo" aria-pressed="${filtro.grupo === 'sigo'}">★ Me interesan (${mias})</button>` : ''}
    </div>
    <div class="filtros">
      <input type="search" id="texto" placeholder="Buscar pueblo o ciudad" value="${esc(filtro.texto)}" aria-label="Buscar pueblo o ciudad">
      <select id="provincia" aria-label="Provincia"><option value="">Toda la Comunitat</option>${PROVINCIAS.map(p => `<option ${filtro.provincia === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
      <select id="tipo-ver" aria-label="Tipo"><option value="">Todo tipo</option>${Object.entries(TIPOS).filter(([k]) => normales.some(c => c.tipo === k)).map(([k, t]) => `<option value="${k}" ${filtro.tipo === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
    </div>
    <div id="resultado"></div>
    <section class="tarjeta">
      <h2>Cómo funcionan</h2>
      <ul>
        <li><strong>Oposición (turno libre):</strong> primero salen las bases en el boletín de la provincia y después el anuncio en el BOE. Desde el día siguiente al del BOE corre el plazo para inscribirse y pagar la tasa: 20 días hábiles, o 10 en algunos ayuntamientos.</li>
        <li><strong>Bolsa de interinos:</strong> lista de aspirantes que el ayuntamiento llama por orden para cubrir plazas temporalmente. El plazo suele ser de 10 días hábiles o menos desde que salen las bases.</li>
        <li><strong>Fechas calculadas:</strong> cuentan los días hábiles sin sábados, domingos ni festivos nacionales. Con un festivo autonómico o local por medio, el plazo acaba algo después; compruébalo siempre en la fuente oficial.</li>
        <li><strong>Bolsas de Alicante:</strong> el boletín de esa provincia no deja leerlo a programas. Míralas en el <a href="${BUSCADOR_GVA}" target="_blank" rel="noopener">buscador de empleo público de la Generalitat ↗</a>.</li>
      </ul>
      <button class="btn" id="mas">Importar o exportar</button>
    </section>
    ${fuera.length ? `<details class="tarjeta" id="quitadas"><summary><h2>Quitadas (${fuera.length})</h2></summary>
      <ul class="lista">${fuera.map(c => `<li><div class="item"><span class="espacio"><strong>${esc(esMarco(c) ? c.titulo : pueblo(c))}</strong>${esMarco(c) ? '' : `<span class="peq" style="display:block">${esc(c.titulo)}</span>`}</span>
        <button class="btn chico" data-recuperar="${esc(c.id)}">Recuperar</button></div></li>`).join('')}</ul></details>` : ''}
    ${marcos.length ? `<h2>Lo que dice la ley</h2>${marcos.map(c => tarjeta(c, seg.has(c.id))).join('')}` : ''}`;

  main.querySelector('#mirar').onclick = actualizarTodo;
  const pintar = () => {
    const txt = sinTildes(filtro.texto.trim());
    const encaja = c => (!filtro.provincia || c.provincia === filtro.provincia) && (!filtro.tipo || c.tipo === filtro.tipo) && (!txt || sinTildes(`${c.organismo} ${c.titulo}`).includes(txt));
    // Al buscar un pueblo se mira en todos los grupos
    const vis = normales.filter(encaja).filter(c => txt || (filtro.grupo === 'sigo' ? seg.has(c.id) : grupoDe(c) === filtro.grupo));
    const clave = c => c.fechas?.inscripcionHasta || '9';
    vis.sort((a, b) => filtro.grupo === 'abiertas' && !txt ? clave(a).localeCompare(clave(b)) : seg.has(b.id) - seg.has(a.id) || movida(b).localeCompare(movida(a)));
    const enFila = c => ['curso', 'cerradas'].includes(grupoDe(c)) && c !== pedida;
    const trozo = vis.slice(0, Math.max(cuantas, vis.indexOf(pedida) + 1));
    const cartas = trozo.filter(c => !enFila(c)), filas = trozo.filter(enFila);
    main.querySelector('#resultado').innerHTML = `
      <p class="peq" style="margin:.2rem .2rem .8rem">${txt ? `${vis.length === 1 ? '1 resultado' : `${vis.length} resultados`} en todas las convocatorias.` : EXPLICA[filtro.grupo]}</p>
      ${cartas.map(c => tarjeta(c, seg.has(c.id))).join('')}
      ${filas.length ? `<section class="tarjeta conv-filas">${filas.map(c => tarjeta(c, seg.has(c.id), true)).join('')}</section>` : ''}
      ${vis.length ? '' : `<p class="vacio">${txt ? 'No hay ninguna con ese nombre.' : filtro.provincia || filtro.tipo ? 'No hay ninguna con esos filtros.' : filtro.grupo === 'abiertas' ? 'Ahora mismo no hay ningún plazo abierto.' : 'No hay convocatorias aquí.'}</p>`}
      ${vis.length > trozo.length ? `<p><button class="btn ancho" id="ver-mas">Ver más (${vis.length - trozo.length})</button></p>` : ''}`;
    main.querySelector('#ver-mas')?.addEventListener('click', () => { cuantas += 60; pintar(); });
    enlazar();
  };
  // Sin cerrar las que estén desplegadas ni mover de sitio la que se acaba de tocar
  const repintar = async id => {
    const altura = () => document.getElementById('c-' + id)?.getBoundingClientRect().top;
    const y = window.scrollY, antes = altura();
    await pantalla(main, [], '', false);
    if (!main.isConnected) return;
    window.scrollTo(0, y);
    if (antes != null && altura() != null) window.scrollBy(0, altura() - antes);
  };
  const buscar = id => lista.find(c => c.id === id);
  const enlazar = () => {
    main.querySelectorAll('[data-seguir]').forEach(b => b.onclick = async () => {
      const id = b.dataset.seguir, si = b.getAttribute('aria-pressed') !== 'true';
      await cambiarAjustes(a => ({ seguidas: [...(a.seguidas || []).filter(x => x !== id), ...(si ? [id] : [])] }));
      avisar(si ? 'Sus plazos saldrán en Inicio y sus novedades, en Noticias' : 'Quitada de «Me interesan»'); repintar(id);
    });
    main.querySelectorAll('[data-editar]').forEach(b => b.onclick = async () => {
      const id = b.dataset.editar, r = await editar(buscar(id));
      if (r) await repintar(id);
      if (r === 'guardada' && main.isConnected && !document.getElementById('c-' + id)) pantalla(main, [id]);      // ha cambiado de grupo: se enseña donde está ahora
    });
    main.querySelectorAll('[data-restaurar]').forEach(b => b.onclick = async () => { await aLaDeLaApp(buscar(b.dataset.restaurar)); repintar(b.dataset.restaurar); });
    main.querySelectorAll('[data-ics]').forEach(b => b.onclick = () => alCalendario(buscar(b.dataset.ics)));
  };
  main.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
    Object.assign(filtro, { grupo: b.dataset.g, texto: '' }); cuantas = 40;
    main.querySelector('#texto').value = '';
    main.querySelectorAll('[data-g]').forEach(x => x.setAttribute('aria-pressed', x === b));
    pintar();
  });
  main.querySelector('#texto').oninput = e => { filtro.texto = e.target.value; pintar(); };
  main.querySelector('#provincia').onchange = e => { filtro.provincia = e.target.value; pintar(); };
  main.querySelector('#tipo-ver').onchange = e => { filtro.tipo = e.target.value; pintar(); };
  main.querySelector('#nueva').onclick = async () => { const id = await editar(); if (id && main.isConnected) pantalla(main, [id]); };
  main.querySelectorAll('[data-recuperar]').forEach(b => b.onclick = async () => {
    const c = fuera.find(x => x.id === b.dataset.recuperar);
    if (tocado(c.mia)?.length) await db.guardar('convocatorias', { ...c.mia, oculta: false }); else await db.borrar('convocatorias', c.id);
    avisar('Recuperada');
    if (main.isConnected) pantalla(main, [c.id]);
  });
  main.querySelector('#mas').onclick = async () => { if (await dialogoImportar()) repintar(); };
  pintar();
  abiertas.forEach(id => desplegable(main, id)?.setAttribute('open', ''));
  if (pedida) requestAnimationFrame(() => {
    const el = document.getElementById('c-' + pedida.id);
    el?.querySelector('details')?.setAttribute('open', '');
    el?.scrollIntoView();
  });
}

// Una fecha del hilo: en negrita las que faltan por llegar y con enlace las que tienen anuncio
const paso = (x, hoy, calculada) => {
  const texto = `${fechaCorta(x.fecha)} · ${esc(x.que)}`;
  return `<li>${x.fecha >= hoy ? `<strong>${texto}</strong>` : texto}${calculada && x.clave === 'inscripcionHasta' ? ' <span class="peq">(calculado)</span>' : ''}${
    x.enlace ? ` · <a href="${esc(x.enlace)}" target="_blank" rel="noopener">${esc((x.boletin || 'Anuncio').split(',')[0])} ↗</a>` : ''}</li>`;
};

// Una convocatoria: tarjeta entera o, en las que ya no admiten inscripción, una fila que se abre
function tarjeta(c, seguida, enFila = false) {
  const est = estadoDe(c), h = hoyISO(), marco = esMarco(c), id = esc(c.id);
  const fechas = fechasDe(c);
  const prox = fechas.find(x => x.fecha >= h);
  const d = prox ? diasHasta(prox.fecha) : null;
  const n = c.plazas, plazas = n ? `${n} plaza${n === 1 ? '' : 's'}${c.movilidad ? ` en turno libre y ${c.movilidad} de movilidad` : ''}` : '';
  const auxiliar = /auxiliar/i.test(c.titulo);
  const datos = [marco ? '' : c.tipo === 'bolsa' ? `Bolsa de interinos${auxiliar ? ' (auxiliar)' : ''}` : `${TIPOS[c.tipo] || 'Convocatoria'}${auxiliar ? ' de auxiliar' : ''}`, c.provincia, plazas, c.sistema, c.tasa ? `tasa ${c.tasa}` : ''].filter(Boolean).map(esc).join(' · ');
  const ult = ultimoPaso(c);
  // Un solo hilo con todas las fechas. En las detectadas, los anuncios y el fin del plazo; en las demás, las fechas de la ficha,
  // cada una con el enlace al anuncio de ese día, y los anuncios que la ficha no nombra
  const hilo = c.auto ? fechas.filter(x => x.clave === 'inscripcionHasta') : fechas.map(x => ({ ...x }));
  for (const a of c.hitos || []) {
    const igual = hilo.find(x => x.fecha === a.fecha && !x.enlace && !/^(inscripcion|examen)/.test(x.clave || ''));
    if (igual) Object.assign(igual, { enlace: a.enlace, boletin: a.boletin });
    else hilo.push(a);
  }
  hilo.sort((a, b) => a.fecha.localeCompare(b.fecha));
  const cuerpo = `
      ${hilo.length ? `<ul>${hilo.map(x => paso(x, h, c.calculada)).join('')}</ul>` : '<p class="peq">Sin fechas publicadas todavía.</p>'}
      ${c.plazo ? `<p class="peq">Plazo: ${esc(c.plazo)}. La fecha final es un cálculo: compruébala en el anuncio.</p>` : ''}
      ${c.documentos?.length ? `<h3>Documentos oficiales</h3><ul>${c.documentos.map(x => `<li><a href="${esc(x.enlace)}" target="_blank" rel="noopener">${esc(x.titulo)} ↗</a></li>`).join('')}</ul>` : ''}
      ${c.requisitos?.length ? `<h3>Requisitos</h3><ul>${c.requisitos.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : c.auto ? '<p class="peq">Los requisitos, la tasa y las pruebas están en las bases: ábrelas desde los enlaces de arriba.</p>' : ''}
      ${c.notas ? `<p class="peq">${esc(c.notas)}</p>` : ''}
      ${c.boletin ? `<p class="peq">Publicación: ${esc(c.boletin)}</p>` : ''}
      <p class="peq">${c.propia ? 'Añadida por ti.' : c.cambiada ? 'Corregida por ti.' : c.auto ? 'Detectada automáticamente en los boletines, sin revisar a mano.' : c.revisado ? `Revisada a mano el ${fechaCorta(c.revisado)}.` : ''}</p>`;
  const botones = `<div class="fila" style="margin-top:.5rem">
      ${marco ? '' : `<button class="btn chico ${seguida ? 'principal' : ''}" data-seguir="${id}" aria-pressed="${seguida}">${seguida ? '★ Me interesa' : '☆ Me interesa'}</button>`}
      ${fechas.some(x => x.fecha >= h) ? `<button class="btn chico" data-ics="${id}">Al calendario</button>` : ''}
      ${c.enlace ? `<a class="btn chico" href="${esc(c.enlace)}" target="_blank" rel="noopener">Fuente oficial ↗</a>` : ''}
      <button class="btn-txt" data-editar="${id}">Editar</button>
    </div>`;
  const novedad = (c.nuevos?.length ? `<div class="aviso-caja lila"><strong>Novedades desde que se revisó</strong><ul style="margin:.2rem 0 0;padding-left:1.2rem">${c.nuevos.map(x => paso(x)).join('')}</ul></div>` : '')
    + (c.masNueva ? `<div class="aviso-caja lila">La app trae datos más nuevos que tu corrección, revisados el ${fechaCorta(c.base.revisado)}. <button type="button" class="btn-txt en-linea" data-restaurar="${id}">Volver a la de la app</button></div>` : '');

  if (enFila) return `<details class="conv conv-mini" id="c-${id}"><summary><span class="espacio"><strong>${esc(pueblo(c))}</strong>${seguida ? ' <span aria-label="te interesa">★</span>' : ''}
      <span class="peq">${[plazas || (c.tipo === 'bolsa' ? 'Bolsa de interinos' : ''), ult ? `${ult.que} (${fechaCorta(ult.fecha)})` : NOMBRE_ESTADO[est]].filter(Boolean).map(esc).join(' · ')}</span></span></summary>
      <p class="peq">${datos}</p>${novedad}${cuerpo}${botones}</details>`;

  return `<section class="tarjeta conv" id="c-${id}">
    <div class="fila entre">
      <h3 class="espacio" style="margin:0">${esc(marco ? c.titulo : pueblo(c))}</h3>
      ${marco ? '' : `<span class="estado ${CLASE_ESTADO[est] || ''}">${NOMBRE_ESTADO[est] || esc(est)}</span>`}
    </div>
    <p class="peq" style="margin:.2rem 0 0">${marco ? esc(c.organismo || '') : datos}</p>
    ${prox ? `<p style="margin:.5rem 0 .3rem"><strong>${esc(prox.que)}: ${fechaCorta(prox.fecha)}</strong> ${d === 0 ? '<span class="estado primera">¡Hoy!</span>' : `<span class="peq">(${d === 1 ? 'mañana' : `faltan ${d} días`}${c.calculada && prox.clave?.startsWith('inscripcion') ? ', fecha calculada' : ''})</span>`}</p>`
    : est === 'abierta' ? '<p style="margin:.5rem 0 .3rem"><strong>Plazo abierto</strong> <span class="peq">(mira hasta cuándo en la fuente oficial)</span></p>'
    : ult && !marco ? `<p style="margin:.5rem 0 .3rem">${esc(ult.que)} <span class="peq">(${fechaCorta(ult.fecha)})</span></p>` : ''}
    ${novedad}
    <details><summary>${marco ? 'Qué dice y desde cuándo' : c.auto ? 'Pasos y anuncios' : 'Fechas, requisitos y fuente'}</summary>${cuerpo}</details>
    ${botones}
  </section>`;
}

// .ics con las fechas futuras: avisa a las 9 de la mañana, 3 días antes en los plazos de inscripción y 1 día antes en lo demás (o menos, si ya no quedan)
async function alCalendario(c) {
  const h = hoyISO();
  const ev = fechasDe(c).filter(x => x.fecha >= h).map((x, i) => ({
    uid: `conv-${c.id}-${x.clave || i}-${x.fecha}`, dia: x.fecha, todoElDia: true,
    titulo: `${x.que}: ${c.titulo}`, desc: [c.organismo, c.boletin, c.enlace].filter(Boolean).join('\n'),
    aviso: Math.max(0, Math.min(x.clave === 'inscripcionHasta' ? 3 : 1, diasHasta(x.fecha) - 1)) * 24 * 60 - 9 * 60,
  }));
  const nombre = `convocatoria-${c.id}.ics`, texto = aICS(ev);
  const file = new File([texto], nombre, { type: 'text/calendar' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: c.titulo }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  descargar(nombre, texto, 'text/calendar');
  avisar(`${ev.length} ${ev.length === 1 ? 'fecha descargada' : 'fechas descargadas'}: abre el archivo para añadirlas a tu calendario`);
}

// Lo que el buscador y la pantalla añaden a una ficha, que no se guarda con ella
const soloFicha = ({ deApp, cambiada, propia, mia, base, masNueva, auto, calculada, nuevos, hitos, documentos, ficha, reparto, plazo, ...c }) => c;

async function aLaDeLaApp(c) {
  await db.borrar('convocatorias', c.id);
  avisar('Vuelve a estar como la trae la app', async () => { await db.guardar('convocatorias', c.mia); window.dispatchEvent(new HashChangeEvent('hashchange')); });
}

// Añadir o corregir una convocatoria. Devuelve la clave de la nueva, «guardada», «quitada» o null si no se ha hecho nada
async function editar(c) {
  const x = c || { tipo: 'oposicion', provincia: 'Valencia', fechas: {} }, f = x.fechas || {};
  const campo = (id, txt, v, attrs = '') => `<label class="campo"><span>${txt}</span><input id="${id}" value="${esc(v ?? '')}" ${attrs}></label>`;
  const fecha = (k, txt) => `<label class="campo"><span>${txt}</span><input type="date" id="f-${k}" value="${f[k] || ''}"></label>`;
  return abrirDialogo(c ? 'Editar convocatoria' : 'Añadir convocatoria', `
    ${campo('org', 'Organismo', x.organismo, 'placeholder="Ajuntament de …"')}
    ${campo('tit', 'Título', x.titulo, 'placeholder="Agente de Policía Local, turno libre"')}
    <div class="pareja">
      <label class="campo"><span>Tipo</span><select id="tipo">${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}" ${x.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="campo"><span>Provincia</span><select id="prov">${x.provincia ? '' : '<option value="">Toda la Comunitat</option>'}${PROVINCIAS.map(p => `<option ${x.provincia === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      ${campo('plazas', 'Plazas', x.plazas, 'inputmode="numeric"')}
      ${campo('sis', 'Sistema', x.sistema, 'placeholder="oposición"')}
      ${fecha('bases', 'Bases publicadas')}${fecha('examen', 'Examen')}
      ${fecha('inscripcionDesde', 'Inscripción desde')}${fecha('inscripcionHasta', 'Inscripción hasta')}
    </div>
    <label class="campo"><span>Requisitos (uno por línea)</span><textarea id="req" rows="4">${esc((x.requisitos || []).join('\n'))}</textarea></label>
    ${campo('bol', 'Boletín', x.boletin, 'placeholder="BOP València núm. …"')}
    ${campo('enl', 'Enlace oficial', x.enlace, 'type="url" placeholder="https://…"')}
    <label class="campo"><span>Notas</span><textarea id="notas" rows="2">${esc(x.notas || '')}</textarea></label>
    <div id="fb" aria-live="polite"></div>
    <div class="fila entre" style="margin-top:.8rem">
      ${c ? `<button class="btn peligro" id="borrar">${c.propia ? 'Borrar' : 'Quitar'}</button>` : '<span></span>'}
      <button class="btn principal" id="ok">Guardar</button></div>
    ${c?.cambiada ? '<p style="margin-bottom:0"><button class="btn-txt" id="restaurar">Volver a la de la app</button></p>' : ''}`, (el, cerrar) => {
    const v = id => el.querySelector('#' + id).value.trim();
    el.querySelector('#ok').onclick = async () => {
      if (!v('org') || !v('tit')) { el.querySelector('#fb').innerHTML = '<div class="aviso-caja mal">Faltan el organismo y el título.</div>'; return; }
      const enlace = v('enl');
      if (enlace && !/^https:\/\//i.test(enlace)) { el.querySelector('#fb').innerHTML = '<div class="aviso-caja mal">El enlace debe empezar por https://</div>'; return; }
      const fechas = { ...(x.fechas || {}) };
      Object.keys(ETQ_FECHA).forEach(k => { fechas[k] = el.querySelector('#f-' + k).value || null; });
      const nueva = {
        ...soloFicha(x), id: x.id || `u-${nuevoId().toString(36)}`, organismo: v('org'), titulo: v('tit'), tipo: v('tipo'), provincia: v('prov') || null,
        plazas: Number(v('plazas')) || null, sistema: v('sis') || null, fechas, requisitos: v('req').split('\n').map(s => s.trim()).filter(Boolean),
        boletin: v('bol') || null, enlace: enlace || null, notas: v('notas'), revisado: hoyISO(), oculta: false,
      };
      if (c && !distintas(nueva, x).length) { cerrar(null); return; }      // no ha cambiado nada
      if (x.deApp) nueva.cambiada = distintas(nueva, x.base || x);
      if (x.deApp && !nueva.cambiada.length) await db.borrar('convocatorias', x.id); else await db.guardar('convocatorias', nueva);
      avisar('Guardada'); cerrar(c ? 'guardada' : nueva.id);
    };
    el.querySelector('#restaurar')?.addEventListener('click', async () => { await aLaDeLaApp(x); cerrar('guardada'); });
    el.querySelector('#borrar')?.addEventListener('click', async () => {
      if (x.propia) await db.borrar('convocatorias', x.id);
      else await db.guardar('convocatorias', { ...(x.mia || soloFicha(x)), cambiada: x.mia ? tocado(x.mia) || distintas(x.mia, x.base) : [], oculta: true });
      cerrar('quitada');
      avisar(x.propia ? 'Borrada' : 'Quitada: queda al final, en «Quitadas»', async () => {
        if (x.mia) await db.guardar('convocatorias', x.mia); else await db.borrar('convocatorias', x.id);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
    });
  });
}

export const INSTRUCCIONES = `Busca en los boletines oficiales (BOE, DOGV, BOP de València, Alicante y Castellón) y en las sedes electrónicas de los ayuntamientos las convocatorias de agente de Policía Local de la Comunitat Valenciana: oposiciones de turno libre abiertas, anunciadas o en curso, y bolsas de trabajo de agentes interinos.
Usa solo datos que hayas leído en la fuente oficial; si un dato no aparece, pon null. No inventes fechas.
Devuélveme SOLO un JSON (array) con este formato, una entrada por convocatoria:
[{"id":"ayto-valencia-2026","tipo":"oposicion","organismo":"Ajuntament de València","provincia":"Valencia","titulo":"Agente de Policía Local, turno libre","plazas":40,"sistema":"oposición","estado":"abierta","fechas":{"bases":"AAAA-MM-DD","inscripcionDesde":"AAAA-MM-DD","inscripcionHasta":"AAAA-MM-DD","examen":null,"otras":[{"fecha":"AAAA-MM-DD","que":"Lista provisional de admitidos"}]},"requisitos":["…"],"tasa":"… €","boletin":"BOP València núm. …, DD/MM/AAAA; BOE núm. …","enlace":"https://… (página oficial)","notas":"…","revisado":"AAAA-MM-DD"}]
tipo: oposicion, bolsa, oep, curso u otro. provincia: Valencia, Alicante o Castellón. estado: abierta, anunciada, en curso, cerrada o resuelta.
Si el plazo es de «20 días hábiles desde el día siguiente al anuncio en el BOE», calcula la fecha final y dilo en notas.`;

// Lo que llega en un archivo: solo se usa lo que tiene la forma esperada
function deArchivo(c) {
  const f = c.fechas || {}, txt = v => v == null || typeof v === 'object' ? null : String(v).trim() || null;
  return {
    id: txt(c.id), organismo: txt(c.organismo), titulo: txt(c.titulo), tipo: TIPOS[c.tipo] ? c.tipo : 'otro', provincia: txt(c.provincia), plazas: Number(c.plazas) || null,
    sistema: txt(c.sistema), estado: c.estado === 'mirar' || NOMBRE_ESTADO[c.estado] ? c.estado : null, tasa: txt(c.tasa), requisitos: Array.isArray(c.requisitos) ? c.requisitos.map(String) : [],
    boletin: txt(c.boletin), enlace: /^https:\/\//i.test(c.enlace || '') ? c.enlace : null, notas: txt(c.notas), revisado: unDia(c.revisado) || hoyISO(), oculta: c.oculta === true,
    fechas: { ...Object.fromEntries(Object.keys(ETQ_FECHA).map(k => [k, unDia(f[k])])),
      otras: (Array.isArray(f.otras) ? f.otras : []).filter(o => unDia(o?.fecha) && o.que).map(o => ({ fecha: o.fecha, que: String(o.que) })) },
    ...(tocado(c) ? { cambiada: CLAVES.filter(k => c.cambiada.includes(k)) } : {}),
  };
}
// Guarda las de un archivo. Si una ya está (la misma clave, o el mismo pueblo, tipo y año, con las bases de fechas parecidas), le pone lo que traiga
async function importar(datos) {
  const hay = [...await todas(), ...await todas({ quitadas: true })], hecho = { nuevas: 0, cambiadas: 0, fechasMal: 0 };
  const pueblos = c => pueblo(c).split('/').map(p => sinTildes(p.trim()));
  const anio = c => (Object.keys(ETQ_FECHA).map(k => unDia(c.fechas?.[k])).find(Boolean) || /20\d\d/.exec(c.id || '')?.[0] || '').slice(0, 4);
  const lejos = (a, b) => { const x = unDia(a.fechas?.bases), y = unDia(b.fechas?.bases); return x && y && Math.abs(deISO(x) - deISO(y)) > 45 * 864e5; };
  const misma = (a, b) => a.tipo === b.tipo && pueblos(a).some(p => pueblos(b).includes(p)) && (!anio(a) || !anio(b) || anio(a) === anio(b)) && !lejos(a, b);
  const seParece = (a, b) => (a.plazas === b.plazas) + 2 * !['cerrada', 'resuelta'].includes(estadoDe(a));
  const guardar = [];
  for (const crudo of datos) {
    const c = deArchivo(crudo), f = crudo.fechas || {};
    hecho.fechasMal += Object.keys(ETQ_FECHA).filter(k => f[k] && !unDia(f[k])).length;
    const x = hay.find(y => y.id === c.id) || hay.filter(y => misma(y, c)).sort((a, b) => seParece(b, c) - seParece(a, c))[0];
    if (!x) { guardar.push({ ...c, id: c.id || `u-${nuevoId().toString(36)}` }); hecho.nuevas++; continue; }
    const nueva = { ...soloFicha(x), fechas: { ...x.fechas }, revisado: c.revisado, oculta: c.oculta };
    for (const k of c.cambiada || CLAVES.slice(x.propia && x.id === c.id ? 0 : 4)) {      // en las demás, el pueblo, el título, el tipo y la provincia ya están bien
      const v = valor(c, k);
      if (k === 'fechas.otras') poner(nueva, k, [...(x.fechas?.otras || []), ...v.filter(o => !fechasDe(x).some(y => y.fecha === o.fecha))]);
      else if (c.cambiada || !vacio(v)) poner(nueva, k, v);
    }
    if (!distintas(nueva, x).length && !!x.oculta === c.oculta) continue;      // no trae nada nuevo
    if (x.deApp) nueva.cambiada = distintas(nueva, x.base || x);
    guardar.push(nueva); hecho.cambiadas++;
  }
  if (guardar.length) await db.guardarVarios('convocatorias', guardar);
  return hecho;
}

async function dialogoImportar() {
  return abrirDialogo('Importar o exportar convocatorias', `
    <p>La app ya busca sola en los boletines dos veces al día. Esto sirve para añadir de golpe lo que ella no ve, como las bolsas de Alicante o lo que un ayuntamiento anuncia solo en su web:</p>
    <ol><li>Copia las instrucciones y pégalas en una conversación con Claude (con búsqueda web).</li>
      <li>Guarda la respuesta como archivo <code>.json</code>.</li>
      <li>Impórtalo aquí: las que ya existan se actualizan y las nuevas se añaden.</li></ol>
    <div class="fila" style="margin-top:.8rem"><button class="btn" id="copiar">Copiar instrucciones para Claude</button><button class="btn principal" id="imp">Importar archivo</button><button class="btn" id="exp">Exportar mis cambios</button></div>
    <div id="fb" aria-live="polite"></div>`, (el, cerrar) => {
    const fb = t => { el.querySelector('#fb').innerHTML = t; };
    el.querySelector('#copiar').onclick = async () => {
      try { await navigator.clipboard.writeText(INSTRUCCIONES); fb('<p class="peq">Instrucciones copiadas. Pégalas en Claude.</p>'); }
      catch { fb(`<textarea rows="8" style="width:100%">${esc(INSTRUCCIONES)}</textarea>`); }
    };
    el.querySelector('#exp').onclick = async () => {
      const propias = await db.todos('convocatorias');
      if (!propias.length) { fb('<p class="peq">Todavía no has añadido ni corregido ninguna.</p>'); return; }
      descargar(`convocatorias-${hoyISO()}.json`, JSON.stringify(propias.map(({ _uid, _mod, ...c }) => c), null, 2));
    };
    el.querySelector('#imp').onclick = async () => {
      const archivo = await elegirArchivo('.json,application/json');
      if (!archivo) return;
      try {
        let datos = JSON.parse((await archivo.text()).replace(/^\s*```(json)?|```\s*$/g, ''));
        if (!Array.isArray(datos)) datos = datos.convocatorias || [];
        const validas = datos.filter(c => c && c.titulo && c.organismo);
        if (!validas.length) { fb('<div class="aviso-caja mal">El archivo no tiene convocatorias con organismo y título.</div>'); return; }
        const r = await importar(validas);
        const partes = [r.nuevas && cuantos(r.nuevas, 'añadida'), r.cambiadas && cuantos(r.cambiadas, 'actualizada')].filter(Boolean);
        cerrar(true);
        avisar(`${partes.length ? `Convocatorias: ${partes.join(' y ')}` : 'Ya las tenías: no cambia nada'}${r.fechasMal ? `. ${cuantos(r.fechasMal, 'fecha')} sin guardar: no se ${r.fechasMal === 1 ? 'entiende' : 'entienden'}` : ''}`);
      } catch (e) { fb(`<div class="aviso-caja mal">No se ha podido leer: ${esc(e.message)}</div>`); }
    };
  });
}
