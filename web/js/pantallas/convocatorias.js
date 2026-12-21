// Convocatorias: oposiciones de agente, bolsas de interinos y otras fechas clave de la Comunitat Valenciana.
// La app trae una lista revisada (contenido/convocatorias.json). Puedes añadir las tuyas o corregir las de la app:
// se guardan en el almacén «convocatorias» con la misma clave, y sustituyen a la de la app.
import { db } from '../db.js';
import { esc, estado, hoyISO, fechaCorta, diasHasta, abrirDialogo, avisar, cambiarAjustes, descargar, elegirArchivo } from '../util.js';
import { aICS } from '../ics.js';

export const TIPOS = { oposicion: 'Oposición', bolsa: 'Bolsa de interinos', oep: 'Oferta de empleo', curso: 'Curso IVASPE', otro: 'Otro' };
const PROVINCIAS = ['Valencia', 'Alicante', 'Castellón'];
const ETQ_FECHA = { bases: 'Bases publicadas', inscripcionDesde: 'Inscripción desde', inscripcionHasta: 'Inscripción hasta', examen: 'Examen' };

let lista_ = null;
async function deLaApp() {
  if (!lista_) lista_ = await fetch('contenido/convocatorias.json').then(r => r.ok ? r.json() : []).catch(() => []);
  return lista_;
}
// Las de la app, con tus cambios encima; las ocultas no salen
export async function todas() {
  const propias = new Map((await db.todos('convocatorias')).map(c => [c.id, c]));
  const res = (await deLaApp()).map(c => propias.has(c.id) ? { ...propias.get(c.id), deApp: true, cambiada: true } : { ...c, deApp: true });
  for (const c of propias.values()) if (!res.some(x => x.id === c.id)) res.push({ ...c, propia: true });
  return res.filter(c => !c.oculta);
}

// Estado según las fechas (si las hay) y, si no, el que pone la ficha
export function estadoDe(c) {
  const h = hoyISO(), f = c.fechas || {};
  if (f.inscripcionDesde && f.inscripcionHasta) {
    if (h < f.inscripcionDesde) return 'proxima';
    if (h <= f.inscripcionHasta) return 'abierta';
  } else if (f.inscripcionHasta && h <= f.inscripcionHasta) return 'abierta';
  if (f.examen && h <= f.examen) return 'en curso';
  return c.estado === 'abierta' && f.inscripcionHasta && h > f.inscripcionHasta ? 'cerrada' : (c.estado || 'cerrada');
}
const NOMBRE_ESTADO = { abierta: 'Inscripción abierta', proxima: 'Inscripción próxima', anunciada: 'Anunciada', 'en curso': 'En curso', cerrada: 'Cerrada', resuelta: 'Resuelta' };
const CLASE_ESTADO = { abierta: 'dominado', proxima: 'repasado', anunciada: 'repasado', 'en curso': 'primera', cerrada: '', resuelta: '' };

// Todas las fechas de una convocatoria, ordenadas
export function fechasDe(c) {
  const f = c.fechas || {};
  const otras = (f.otras || []).filter(o => o.fecha).map(o => ({ fecha: o.fecha, que: o.que }));
  // si una fecha «otra» ya cuenta lo mismo con más detalle (p. ej. el examen), no se repite la genérica (salvo los plazos de inscripción)
  const generales = Object.entries(ETQ_FECHA).filter(([k]) => f[k]).map(([k, que]) => ({ fecha: f[k], que, clave: k }))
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

const filtro = { provincia: '', tipo: '', seguidas: false };

export async function pantalla(main) {
  const lista = await todas();
  const seg = new Set(estado.ajustes.seguidas || []);
  const revisado = (await deLaApp()).map(c => c.revisado).filter(Boolean).sort().at(-1);
  // Las fichas «marco-…» explican la norma (p. ej. los interinos): van aparte, al final
  const marcos = lista.filter(c => c.id.startsWith('marco-'));
  const vis = lista.filter(c => !c.id.startsWith('marco-')).filter(c => (!filtro.provincia || c.provincia === filtro.provincia) && (!filtro.tipo || c.tipo === filtro.tipo) && (!filtro.seguidas || seg.has(c.id)));
  const grupos = [
    ['Plazos de inscripción abiertos', vis.filter(c => estadoDe(c) === 'abierta')],
    ['Próximas y anunciadas', vis.filter(c => ['proxima', 'anunciada'].includes(estadoDe(c)))],
    ['En curso (inscripción cerrada)', vis.filter(c => estadoDe(c) === 'en curso')],
    ['Cerradas o resueltas', vis.filter(c => ['cerrada', 'resuelta'].includes(estadoDe(c)))],
  ];
  const chips = (campo, valores) => `<button class="chip" data-f="${campo}" data-v="" aria-pressed="${!filtro[campo]}">Todas</button>` +
    valores.map(([v, t]) => `<button class="chip" data-f="${campo}" data-v="${esc(v)}" aria-pressed="${filtro[campo] === v}">${esc(t)}</button>`).join('');

  main.innerHTML = `
    <p><a href="#calendario">‹ Calendario</a></p>
    <div class="fila entre"><h1>Convocatorias</h1>
      <span class="fila"><button class="btn" id="mas">Actualizar o importar</button><button class="btn principal" id="nueva">+ Añadir</button></span></div>
    <p class="sub">Oposiciones de agente, bolsas de interinos y fechas clave de la Comunitat Valenciana.</p>
    <div class="aviso-caja">Lista revisada en los boletines oficiales el ${revisado ? fechaCorta(revisado) : '—'}. Los plazos cambian: antes de inscribirte, comprueba siempre el boletín o la sede del ayuntamiento (botón «Fuente oficial» de cada una). Si ves algo distinto, corrígelo con «Editar».</div>
    <div class="chips" role="group" aria-label="Provincia" style="margin:.8rem 0 .3rem">${chips('provincia', PROVINCIAS.map(p => [p, p]))}</div>
    <div class="chips" role="group" aria-label="Tipo" style="margin:.3rem 0">${chips('tipo', Object.entries(TIPOS).filter(([k]) => lista.some(c => c.tipo === k && !c.id.startsWith('marco-'))))}</div>
    <label class="fila" style="margin:.4rem 0 1rem"><input type="checkbox" id="solo-seg" ${filtro.seguidas ? 'checked' : ''}> Solo las que me interesan (${seg.size})</label>
    ${grupos.map(([titulo, cs]) => cs.length ? `<h2>${titulo} <span class="peq">(${cs.length})</span></h2>${cs.map(c => tarjeta(c, seg.has(c.id))).join('')}` : '').join('')}
    ${vis.length ? '' : '<p class="vacio">No hay convocatorias con estos filtros.</p>'}
    ${marcos.length ? `<h2>Lo que dice la ley</h2>${marcos.map(c => tarjeta(c, seg.has(c.id))).join('')}` : ''}
    <section class="tarjeta">
      <h2>Cómo funcionan</h2>
      <ul>
        <li><strong>Oposición (turno libre):</strong> bases en el boletín de la provincia y anuncio en el BOE; desde el día siguiente al anuncio del BOE hay <strong>20 días hábiles</strong> para inscribirse y pagar la tasa.</li>
        <li><strong>Bolsa de interinos:</strong> lista de aspirantes que el ayuntamiento llama por orden para cubrir plazas temporalmente. Suele pedir los mismos requisitos que la oposición y una prueba más corta.</li>
        <li>Marca «Me interesa» y sus plazos te saldrán en Hoy; con «Al calendario» los añades al calendario del móvil con aviso.</li>
      </ul>
    </section>`;

  const repintar = () => pantalla(main);
  main.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filtro[b.dataset.f] = b.dataset.v; repintar(); });
  main.querySelector('#solo-seg').onchange = e => { filtro.seguidas = e.target.checked; repintar(); };
  main.querySelector('#nueva').onclick = async () => { if (await editar()) repintar(); };
  main.querySelector('#mas').onclick = async () => { if (await dialogoImportar()) repintar(); };
  main.querySelectorAll('[data-seguir]').forEach(b => b.onclick = async () => {
    const s = new Set(estado.ajustes.seguidas || []), id = b.dataset.seguir;
    s.has(id) ? s.delete(id) : s.add(id);
    await cambiarAjustes({ seguidas: [...s] });
    avisar(s.has(id) ? 'Sus plazos saldrán en Hoy' : 'Quitada de «Me interesa»'); repintar();
  });
  main.querySelectorAll('[data-editar]').forEach(b => b.onclick = async () => { if (await editar(lista.find(c => c.id === b.dataset.editar))) repintar(); });
  main.querySelectorAll('[data-ics]').forEach(b => b.onclick = () => alCalendario(lista.find(c => c.id === b.dataset.ics)));
}

function tarjeta(c, seguida) {
  const est = estadoDe(c), h = hoyISO();
  const fechas = fechasDe(c);
  const prox = fechas.find(x => x.fecha >= h);
  const d = prox ? diasHasta(prox.fecha) : null;
  return `<section class="tarjeta conv">
    <div class="fila entre" style="align-items:flex-start">
      <div class="espacio"><div class="peq">${esc(TIPOS[c.tipo] || c.tipo)} · ${esc(c.organismo || '')}${c.provincia ? ` (${esc(c.provincia)})` : ''}</div>
        <h3 style="margin:.15rem 0">${esc(c.titulo)}</h3></div>
      ${c.id.startsWith('marco-') ? '' : `<span class="estado ${CLASE_ESTADO[est] || ''}">${NOMBRE_ESTADO[est] || esc(est)}</span>`}
    </div>
    <p class="peq" style="margin:.3rem 0">${[c.plazas ? `${c.plazas} plaza${c.plazas === 1 ? '' : 's'}` : '', c.sistema, c.tasa ? `tasa ${c.tasa}` : ''].filter(Boolean).map(esc).join(' · ')}</p>
    ${prox ? `<p style="margin:.3rem 0"><strong>${esc(prox.que)}: ${fechaCorta(prox.fecha)}</strong> ${d === 0 ? '<span class="estado primera">¡Hoy!</span>' : `<span class="peq">(${d === 1 ? 'mañana' : `faltan ${d} días`})</span>`}</p>` : ''}
    <details><summary>${c.id.startsWith('marco-') ? 'Qué dice y desde cuándo' : 'Fechas, requisitos y fuente'}</summary>
      ${fechas.length ? `<ul>${fechas.map(x => `<li>${fechaCorta(x.fecha)} · ${esc(x.que)}${x.fecha < h ? ' <span class="peq">(pasada)</span>' : ''}</li>`).join('')}</ul>` : '<p class="peq">Sin fechas publicadas todavía.</p>'}
      ${c.requisitos?.length ? `<h3>Requisitos</h3><ul>${c.requisitos.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
      ${c.notas ? `<p class="peq">${esc(c.notas)}</p>` : ''}
      ${c.boletin ? `<p class="peq">Publicación: ${esc(c.boletin)}</p>` : ''}
      <p class="peq">${c.propia ? 'Añadida por ti.' : c.cambiada ? 'Corregida por ti.' : c.revisado ? `Revisada el ${fechaCorta(c.revisado)}.` : ''}</p>
    </details>
    <div class="fila" style="margin-top:.5rem">
      <button class="btn chico ${seguida ? 'principal' : ''}" data-seguir="${esc(c.id)}" aria-pressed="${seguida}">${seguida ? '★ Me interesa' : '☆ Me interesa'}</button>
      ${fechas.some(x => x.fecha >= h) ? `<button class="btn chico" data-ics="${esc(c.id)}">Al calendario</button>` : ''}
      ${c.enlace ? `<a class="btn chico" href="${esc(c.enlace)}" target="_blank" rel="noopener">Fuente oficial ↗</a>` : ''}
      <button class="btn-txt" data-editar="${esc(c.id)}">Editar</button>
    </div>
  </section>`;
}

// .ics con las fechas futuras: aviso 3 días antes en los plazos de inscripción y 1 día antes en lo demás
async function alCalendario(c) {
  const h = hoyISO();
  const ev = fechasDe(c).filter(x => x.fecha >= h).map((x, i) => ({
    uid: `conv-${c.id}-${x.clave || i}-${x.fecha}`, dia: x.fecha, todoElDia: true,
    titulo: `${x.que}: ${c.titulo}`, desc: [c.organismo, c.boletin, c.enlace].filter(Boolean).join('\n'),
    aviso: x.clave === 'inscripcionHasta' ? 3 * 24 * 60 : 24 * 60,
  }));
  const nombre = `convocatoria-${c.id}.ics`, texto = aICS(ev);
  const file = new File([texto], nombre, { type: 'text/calendar' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: c.titulo }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  descargar(nombre, texto, 'text/calendar');
  avisar(`${ev.length} ${ev.length === 1 ? 'fecha descargada' : 'fechas descargadas'}: abre el archivo para añadirlas a tu calendario`);
}

// Añadir o corregir una convocatoria
async function editar(c) {
  const x = c || { tipo: 'oposicion', provincia: 'Valencia', fechas: {} }, f = x.fechas || {};
  const campo = (id, txt, v, attrs = '') => `<label class="campo"><span>${txt}</span><input id="${id}" value="${esc(v ?? '')}" ${attrs}></label>`;
  const fecha = (k, txt) => `<label class="campo"><span>${txt}</span><input type="date" id="f-${k}" value="${f[k] || ''}"></label>`;
  return abrirDialogo(c ? 'Editar convocatoria' : 'Añadir convocatoria', `
    ${campo('org', 'Organismo', x.organismo, 'placeholder="Ajuntament de …"')}
    ${campo('tit', 'Título', x.titulo, 'placeholder="Agente de Policía Local, turno libre"')}
    <div class="pareja">
      <label class="campo"><span>Tipo</span><select id="tipo">${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}" ${x.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="campo"><span>Provincia</span><select id="prov">${PROVINCIAS.map(p => `<option ${x.provincia === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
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
      ${c?.cambiada ? '<button class="btn" id="restaurar">Volver a la de la app</button>' : c ? '<button class="btn peligro" id="borrar">Quitar</button>' : '<span></span>'}
      <button class="btn principal" id="ok">Guardar</button></div>`, (el, cerrar) => {
    const v = id => el.querySelector('#' + id).value.trim();
    el.querySelector('#ok').onclick = async () => {
      if (!v('org') || !v('tit')) { el.querySelector('#fb').innerHTML = '<div class="aviso-caja mal">Faltan el organismo y el título.</div>'; return; }
      const enlace = v('enl');
      if (enlace && !/^https:\/\//i.test(enlace)) { el.querySelector('#fb').innerHTML = '<div class="aviso-caja mal">El enlace debe empezar por https://</div>'; return; }
      const fechas = { ...(x.fechas || {}) };
      Object.keys(ETQ_FECHA).forEach(k => { fechas[k] = el.querySelector('#f-' + k).value || null; });
      const { deApp, cambiada, propia, ...base } = x;
      await db.guardar('convocatorias', {
        ...base, id: x.id || `u-${Date.now().toString(36)}`, organismo: v('org'), titulo: v('tit'), tipo: v('tipo'), provincia: v('prov'),
        plazas: Number(v('plazas')) || null, sistema: v('sis') || null, fechas, requisitos: v('req').split('\n').map(s => s.trim()).filter(Boolean),
        boletin: v('bol') || null, enlace: enlace || null, notas: v('notas'), revisado: hoyISO(), oculta: false,
      });
      avisar('Guardada'); cerrar(true);
    };
    el.querySelector('#restaurar')?.addEventListener('click', async () => { await db.borrar('convocatorias', x.id); avisar('Vuelve a estar como la trae la app'); cerrar(true); });
    el.querySelector('#borrar')?.addEventListener('click', async () => {
      if (x.propia) await db.borrar('convocatorias', x.id);
      else { const { deApp, cambiada, propia, ...base } = x; await db.guardar('convocatorias', { ...base, oculta: true }); }
      cerrar(true);
      avisar('Quitada', async () => {
        if (x.propia) { const { propia, ...b } = x; await db.guardar('convocatorias', b); } else await db.borrar('convocatorias', x.id);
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

async function dialogoImportar() {
  return abrirDialogo('Actualizar convocatorias', `
    <p>La app no se conecta a internet para buscar convocatorias. Para tener la lista al día:</p>
    <ol><li>Copia las instrucciones y pégalas en una conversación con Claude (con búsqueda web).</li>
      <li>Guarda la respuesta como archivo <code>.json</code>.</li>
      <li>Impórtalo aquí: las que ya existan se actualizan y las nuevas se añaden.</li></ol>
    <p class="peq">También llegan listas revisadas con las actualizaciones de la app.</p>
    <div class="fila" style="margin-top:.8rem"><button class="btn" id="copiar">Copiar instrucciones para Claude</button><button class="btn principal" id="imp">Importar archivo</button><button class="btn" id="exp">Exportar mis cambios</button></div>
    <div id="fb" aria-live="polite"></div>`, (el, cerrar) => {
    const fb = t => { el.querySelector('#fb').innerHTML = t; };
    el.querySelector('#copiar').onclick = async () => {
      try { await navigator.clipboard.writeText(INSTRUCCIONES); avisar('Instrucciones copiadas'); }
      catch { fb(`<textarea rows="8" style="width:100%">${esc(INSTRUCCIONES)}</textarea>`); }
    };
    el.querySelector('#exp').onclick = async () => {
      const propias = await db.todos('convocatorias');
      if (!propias.length) { avisar('No has añadido ni corregido ninguna'); return; }
      descargar(`convocatorias-${hoyISO()}.json`, JSON.stringify(propias.map(({ _uid, _mod, ...c }) => c), null, 2));
    };
    el.querySelector('#imp').onclick = async () => {
      const archivo = await elegirArchivo('.json,application/json');
      if (!archivo) return;
      try {
        let datos = JSON.parse((await archivo.text()).replace(/^\s*```(json)?|```\s*$/g, ''));
        if (!Array.isArray(datos)) datos = datos.convocatorias || [];
        const validas = datos.filter(c => c && c.titulo && c.organismo).map(c => ({
          ...c, id: String(c.id || `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`), fechas: c.fechas || {},
          requisitos: Array.isArray(c.requisitos) ? c.requisitos.map(String) : [], enlace: /^https:\/\//i.test(c.enlace || '') ? c.enlace : null, oculta: false,
        }));
        if (!validas.length) { fb('<div class="aviso-caja mal">El archivo no tiene convocatorias con organismo y título.</div>'); return; }
        await db.guardarVarios('convocatorias', validas);
        avisar(`${validas.length} convocatorias importadas`); cerrar(true);
      } catch (e) { fb(`<div class="aviso-caja mal">No se ha podido leer: ${esc(e.message)}</div>`); }
    };
  });
}
