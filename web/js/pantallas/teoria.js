// Teoría: temario por grupos y detalle de cada tema (en escritorio, lista y detalle a la vez)
import { db, guardarTema } from '../db.js';
import { esc, avisar, fechaCorta, hoyISO, cuantos } from '../util.js';
import { GRUPOS } from '../temario.js';
import { temasConDatos, ESTADOS_TEMA, nombreEstado, preguntasEsperadas, grupoDeTema } from '../datos.js';
import { nuevoBloque } from './calendario.js';
import { markdownAHtml } from '../markdown.js';
import { leyesDelTema } from '../novedades.js';
import { registro, porCorregir } from '../cambios.js';
import { coincide } from '../preguntas.js';
import { botonDelTema } from './escuchar.js';

const filtro = { estado: 'todos', texto: '', abiertos: new Set(), lista: 0, movil: 0 };      // lista y movil: por dónde iba la lista en el PC y en el móvil

export async function temario(main, params, anterior) {
  const sel = params[0] ? Number(params[0]) : null;
  const [temas] = await Promise.all([temasConDatos(), registro()]);
  const ancho = matchMedia('(min-width: 1100px)').matches;
  if (sel) filtro.abiertos.add(grupoDeTema(sel)?.id);

  // En el móvil, el detalle de un tema ocupa la pantalla entera
  if (sel && !ancho) { await detalleTema(main, temas.find(t => t.n === sel)); return; }

  const dominados = temas.filter(t => t.estado === 'dominado').length;
  // Si se repinta el mismo tema (marcar su estado, deshacer, sincronizar) solo cambian las filas y el detalle: así nada pierde el sitio
  const nueva = !(ancho && main.querySelector('#detalle'));
  if (nueva) main.innerHTML = `
    <p class="volver"><a href="#estudiar">‹ Estudiar</a></p>
    <div class="fila entre"><h1>Temario</h1><a class="btn principal" href="#test">Hacer un test</a></div>
    <p class="sub"><span id="dominados"></span> de 40 temas dominados · temario oficial de agente (Decreto 179/2021, anexo III)</p>
    <div class="${ancho ? 'dos-col' : ''}">
      <div class="col-lista">
        <div class="tarjeta">
          <input type="search" id="buscar" placeholder="Buscar tema…" value="${esc(filtro.texto)}" aria-label="Buscar tema">
          <div class="chips" style="margin-top:.6rem" role="group" aria-label="Filtrar por estado">
            ${[{ id: 'todos', nombre: 'Todos' }, ...ESTADOS_TEMA].map(e => `<button class="chip" data-f="${e.id}" aria-pressed="${filtro.estado === e.id}">${e.nombre}</button>`).join('')}
          </div>
        </div>
        <div id="grupos"></div>
      </div>
      ${ancho ? '<div id="detalle"></div>' : ''}
    </div>`;
  main.querySelector('#dominados').textContent = dominados;

  const pintarGrupos = () => {
    const txt = filtro.texto.trim();
    const visibles = temas.filter(t => (filtro.estado === 'todos' || t.estado === filtro.estado)
      && coincide(`${t.n} ${t.corto} ${t.titulo}`, txt));
    main.querySelector('#grupos').innerHTML = GRUPOS.map(g => {
      const delGrupo = temas.filter(t => t.n >= g.desde && t.n <= g.hasta);
      const vis = visibles.filter(t => t.n >= g.desde && t.n <= g.hasta);
      if (!vis.length) return '';
      const dom = delGrupo.filter(t => t.estado === 'dominado').length;
      const abierto = filtro.abiertos.has(g.id) || txt || filtro.estado !== 'todos';
      return `<details class="tarjeta" data-g="${g.id}" ${abierto ? 'open' : ''}>
        <summary style="cursor:pointer;list-style:none">
          <div class="fila entre"><strong>${g.id}. ${esc(g.nombre)}</strong><span class="peq">${dom}/${delGrupo.length}</span></div>
          <div class="barra" style="margin:.4rem 0"><i style="width:${dom / delGrupo.length * 100}%"></i></div>
          <span class="peq">Temas ${g.desde}–${g.hasta} · unas ${preguntasEsperadas(g)} preguntas de 50 en el test</span>
        </summary>
        <ul class="lista" style="margin-top:.4rem">${vis.map(t => `<li><a href="#tema/${t.n}" class="${t.n === sel ? 'sel' : ''}">
          <span class="espacio"><strong>${t.n}</strong> ${esc(t.corto)}${leyesDelTema(t.n).length ? ' <span class="peq">· ley cambiada</span>' : porCorregir(t.n).length ? ' <span class="peq">· con cambios</span>' : ''}</span>
          ${t.stats.total ? `<span class="peq">${Math.round(t.stats.aciertos / t.stats.total * 100)} %</span>` : ''}
          <span class="estado ${t.estado}">${nombreEstado(t.estado)}</span></a></li>`).join('')}</ul>
      </details>`;
    }).join('') || '<p class="vacio">Ningún tema coincide.</p>';
    main.querySelectorAll('details[data-g]').forEach(d => d.ontoggle = () => {
      d.open ? filtro.abiertos.add(d.dataset.g) : filtro.abiertos.delete(d.dataset.g);
    });
  };
  pintarGrupos();
  main.querySelector('#buscar').oninput = e => { filtro.texto = e.target.value; pintarGrupos(); };
  main.querySelectorAll('[data-f]').forEach(b => b.onclick = () => {
    filtro.estado = b.dataset.f;
    main.querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b));
    pintarGrupos();
  });

  if (ancho) {
    if (nueva) {
      // La lista sigue por donde iba, para no tener que bajarla otra vez al elegir un tema. Si el elegido no queda a la vista, baja hasta él
      const lista = main.querySelector('.col-lista');
      lista.scrollTop = filtro.lista;
      const fila = lista.querySelector('.sel')?.getBoundingClientRect(), caja = lista.getBoundingClientRect();
      if (fila && (fila.top < caja.top || fila.bottom > Math.min(caja.bottom, innerHeight))) lista.scrollTop += fila.top - caja.top - caja.height / 2;
      lista.onscroll = () => { if (lista.isConnected) filtro.lista = lista.scrollTop; };
    }
    const det = main.querySelector('#detalle');
    if (sel) await detalleTema(det, temas.find(t => t.n === sel), true);
    else det.innerHTML = '<div class="tarjeta vacio">Elige un tema de la lista para ver sus apuntes.</div>';
  } else {
    if (anterior === 'tema') window.scrollTo(0, filtro.movil);
    main.querySelector('#grupos').onclick = () => { filtro.movil = window.scrollY; };
  }
}

// Los apuntes se guardan al parar de escribir; si antes se sale del cuadro o se cierra la app, en ese momento
let tempo, porGuardar = null;
document.addEventListener('visibilitychange', () => porGuardar?.());

async function detalleTema(cont, t, enPanel = false) {
  if (!t) { location.replace('#teoria'); return; }
  const g = grupoDeTema(t.n);
  const bloques = (await db.todos('bloques')).filter(b => b.tema === t.n && b.fecha >= hoyISO() && !b.hecho).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const leyes = leyesDelTema(t.n);       // leyes tocadas después de revisar el tema (las detecta el buscador automático)
  const correcciones = porCorregir(t.n);
  const hueco = cont.querySelector('#contenido-tema')?.offsetHeight || 0;      // al repintarlo, lo que ocupaba el texto, mientras vuelve a llegar
  cont.innerHTML = `
    ${enPanel ? '' : '<p class="volver"><a href="#teoria">‹ Temario</a></p>'}
    <section class="tarjeta">
      <p class="peq">Tema ${t.n} · Grupo ${g.id} · ${esc(g.nombre)}</p>
      <h1 style="font-size:1.3rem">${esc(t.corto)}</h1>
      <p>${esc(t.titulo)}</p>
      <div class="oir"></div>
      <div class="chips" role="group" aria-label="Estado del tema" style="margin-top:.7rem">
        ${ESTADOS_TEMA.map(e => `<button class="chip" data-e="${e.id}" aria-pressed="${t.estado === e.id}">${e.nombre}</button>`).join('')}
      </div>
    </section>
    ${correcciones.length ? `<div class="aviso-caja lila">Este tema se corrigió el ${fechaCorta(correcciones[0].fecha)}. Si lo tienes impreso, <a href="#cambios/${t.n}">mira qué cambia</a>.</div>` : ''}
    ${leyes.length ? `<div class="aviso-caja"><strong>${leyes.length === 1 ? 'Ha cambiado una ley' : `Hay ${leyes.length} cambios en leyes`} de este tema</strong> después de revisarlo. El texto de abajo aún no lo recoge:
      <ul style="margin:.3rem 0 0;padding-left:1.2rem">${leyes.map(x => `<li><a href="${esc(x.enlace)}" target="_blank" rel="noopener">${esc(x.titulo)} ↗</a> (${fechaCorta(x.fecha)}). ${esc(x.texto)}</li>`).join('')}</ul></div>` : ''}
    <details class="tarjeta" id="temario-txt" ${localStorage.getItem('contenidoAbierto') === '0' ? '' : 'open'}>
      <summary style="cursor:pointer"><h2 style="display:inline;margin:0">Contenido del tema</h2> <a class="btn chico" href="#imprimir/${t.n}/completo/sin-apuntes" style="float:right">PDF</a></summary>
      <div class="contenido-tema" id="contenido-tema" style="min-height:${hueco}px"><p class="peq">Cargando…</p></div>
    </details>
    <section class="tarjeta">
      <div class="fila entre"><h2 style="margin:0">Apuntes</h2><span class="peq" id="guardado"></span></div>
      <textarea id="apuntes" data-solo placeholder="Ideas clave, artículos, esquemas… Se guarda solo." aria-label="Apuntes del tema">${esc(t.apuntes)}</textarea>
    </section>
    <section class="tarjeta">
      <h2>Enlaces</h2>
      <ul class="lista" id="enlaces">${t.enlaces.map((e, i) => `<li><div class="item"><span class="espacio">↗ <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.titulo || e.url)}</a></span>
        <button class="btn-txt" data-quitar="${i}" aria-label="Quitar enlace">Quitar</button></div></li>`).join('') || '<li class="peq">Sin enlaces. Añade la ley en el BOE o tu PDF del tema.</li>'}</ul>
      <div class="fila" style="margin-top:.5rem">
        <input id="en-t" aria-label="Título del enlace" placeholder="Título (p. ej. LO 2/1986 en el BOE)" style="flex:1 1 12rem">
        <input id="en-u" aria-label="Dirección del enlace" placeholder="https://…" type="url" style="flex:2 1 14rem">
        <button class="btn" id="en-add">Añadir</button></div>
    </section>
    <section class="tarjeta">
      <h2>Progreso</h2>
      <p>${t.stats.total ? `Acierto medio <strong>${Math.round(t.stats.aciertos / t.stats.total * 100)} %</strong> en ${cuantos(t.stats.total, 'pregunta respondida', 'preguntas respondidas')}.` : 'Aún no has respondido preguntas de este tema.'}</p>
      <p>${bloques.length ? `Próximo estudio: <strong>${fechaCorta(bloques[0].fecha)}</strong>` : 'Sin estudio programado.'}</p>
      <div class="fila"><a class="btn principal" href="#test/tema/${t.n}">Hacer test del tema</a><button class="btn" id="programar">Programar estudio</button></div>
    </section>`;

  const det = cont.querySelector('#temario-txt');
  det.ontoggle = () => localStorage.setItem('contenidoAbierto', det.open ? '1' : '0');
  cargarContenido(cont.querySelector('#contenido-tema'), t.n);
  botonDelTema(cont.querySelector('.oir'), t.n);

  const guardar = async (que, msg) => { await guardarTema({ n: t.n, [que]: t[que] }); if (msg) avisar(msg); };      // que: estado, apuntes o enlaces
  cont.querySelectorAll('[data-e]').forEach(b => b.onclick = async () => {
    t.estado = b.dataset.e;
    cont.querySelectorAll('[data-e]').forEach(x => x.setAttribute('aria-pressed', x === b));
    await guardar('estado', 'Estado: ' + nombreEstado(t.estado));
    if (enPanel) window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  const cuadro = cont.querySelector('#apuntes'), nota = cont.querySelector('#guardado');
  cuadro.oninput = () => {
    t.apuntes = cuadro.value;
    nota.textContent = 'Guardando…';
    clearTimeout(tempo);
    porGuardar = async () => { clearTimeout(tempo); porGuardar = null; await guardar('apuntes'); nota.textContent = 'Guardado'; };
    tempo = setTimeout(porGuardar, 600);
  };
  cuadro.onblur = () => porGuardar?.();
  cont.querySelector('#en-add').onclick = async () => {
    const url = cont.querySelector('#en-u').value.trim(), titulo = cont.querySelector('#en-t').value.trim();
    if (!/^https?:\/\//i.test(url)) { avisar('Escribe una dirección que empiece por https://'); return; }
    t.enlaces = [...t.enlaces, { titulo, url }];
    await guardar('enlaces', 'Enlace añadido');
    detalleTema(cont, t, enPanel);
  };
  cont.querySelectorAll('[data-quitar]').forEach(b => b.onclick = async () => {
    const i = Number(b.dataset.quitar), quitado = t.enlaces[i];
    t.enlaces = t.enlaces.filter((_, j) => j !== i);
    await guardar('enlaces');
    detalleTema(cont, t, enPanel);
    avisar('Enlace quitado', async () => { t.enlaces.splice(i, 0, quitado); await guardar('enlaces'); window.dispatchEvent(new HashChangeEvent('hashchange')); });
  });
  cont.querySelector('#programar').onclick = async () => { if (await nuevoBloque({ tema: t.n })) detalleTema(cont, t, enPanel); };
}

// Texto de estudio del tema (contenido/tema-NN.md), redactado con la normativa vigente
async function cargarContenido(caja, n) {
  try {
    const r = await fetch(`contenido/tema-${String(n).padStart(2, '0')}.md`);
    if (!r.ok) throw new Error(r.status);
    const md = await r.text();
    const rev = md.match(/Revisado:\s*(\d{4}-\d{2}-\d{2})/);
    caja.innerHTML = markdownAHtml(md) + `<p class="peq" style="margin-top:1rem">Resumen para estudiar${rev ? `, revisado el ${fechaCorta(rev[1])}` : ''} con los textos consolidados enlazados en «Fuentes». Ante cualquier duda manda la ley publicada en el BOE o el DOGV.</p>`;
  } catch {
    caja.innerHTML = '<p class="peq">El contenido de este tema todavía no está disponible.</p>';
  }
  caja.style.minHeight = '';
}
