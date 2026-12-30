// Banco de preguntas, preparación de test, examen y resultado
import { db } from '../db.js';
import { esc, avisar, abrirDialogo, confirmar, descargar, elegirArchivo, hoyISO, fechaCorta } from '../util.js';
import { TEMAS, GRUPOS } from '../temario.js';
import { datosTests, colaFallos } from '../analisis.js';
import { ORIGENES, SEG_POR_PREGUNTA, filasDesdeTexto, validar, importar, aCSV, elegir, elegirSimulacro, corregir, INSTRUCCIONES_IA, RESERVA } from '../preguntas.js';

// ======================= Banco de preguntas =======================
const banco_ = { pestana: 'ia', tema: '', texto: '', soloPend: false };

export async function banco(main) {
  const todas = await db.todos('preguntas');
  const de = todas.filter(p => p.origen === banco_.pestana);
  const txt = banco_.texto.toLowerCase();
  const vis = de.filter(p => (!banco_.tema || p.tema === Number(banco_.tema)) && (!banco_.soloPend || !p.revisada)
    && (!txt || p.enunciado.toLowerCase().includes(txt)));
  const pendientes = todas.filter(p => p.origen === 'ia' && !p.revisada).length;
  const porTema = n => todas.filter(p => p.tema === n).length;

  main.innerHTML = `
    <p><a href="#estudiar">‹ Estudiar</a></p>
    <div class="fila entre"><h1>Banco de preguntas</h1><a class="btn principal" href="#test">Hacer un test</a></div>
    <p class="sub">${todas.length} preguntas en total${pendientes ? ` · ${pendientes} generadas con IA sin revisar` : ''}</p>
    <div class="chips" role="tablist" style="margin-bottom:.8rem">
      ${Object.entries(ORIGENES).map(([k, v]) => `<button class="chip" role="tab" data-pest="${k}" aria-pressed="${banco_.pestana === k}" aria-selected="${banco_.pestana === k}">${v} (${todas.filter(p => p.origen === k).length})</button>`).join('')}
    </div>
    <section class="tarjeta">
      ${banco_.pestana === 'ia'
        ? `${todas.some(p => p.app) ? `<p><strong>${todas.filter(p => p.app).length} preguntas vienen con la app</strong>: las ha redactado Claude a partir del contenido de cada tema, que está comprobado con el BOE. Están «sin revisar»: si ves un fallo, ábrela y corrígela (queda revisada y la app ya no la cambia).</p>` : ''}
           <p>Para tener más, pide las preguntas a Claude en una conversación aparte, con tus apuntes o el texto de la ley, y guarda la respuesta como archivo <strong>.csv</strong>. Entran como <em>pendientes de revisar</em>.</p>
           <div class="fila"><button class="btn principal" id="imp">Importar archivo</button><button class="btn" id="copiar">Copiar instrucciones para Claude</button><button class="btn" id="plantilla">Descargar plantilla CSV</button></div>`
        : `<p>Para bancos de preguntas que consigas (academias, oposiciones anteriores…) en CSV separado por punto y coma.</p>
           <div class="fila"><button class="btn principal" id="imp">Importar archivo</button><button class="btn" id="plantilla">Descargar plantilla CSV</button></div>`}
      <p class="peq">Columnas: tema; enunciado; a; b; c; d; correcta; explicacion; fuente. Las preguntas con el mismo enunciado que otra ya guardada se saltan.</p>
    </section>
    <section class="tarjeta">
      <div class="fila">
        <select id="f-tema" aria-label="Tema" style="flex:1 1 14rem"><option value="">Todos los temas</option>
          ${TEMAS.map(t => `<option value="${t.n}" ${String(t.n) === banco_.tema ? 'selected' : ''}>${t.n}. ${esc(t.corto)} (${porTema(t.n)})</option>`).join('')}</select>
        <input type="search" id="f-txt" placeholder="Buscar en el enunciado…" value="${esc(banco_.texto)}" style="flex:2 1 14rem" aria-label="Buscar">
        ${banco_.pestana === 'ia' ? `<label class="fila"><input type="checkbox" id="f-pend" ${banco_.soloPend ? 'checked' : ''}> Solo sin revisar</label>` : ''}
      </div>
      <div class="fila entre" style="margin-top:.6rem"><span class="peq">${vis.length} preguntas</span>
        <span class="fila">${vis.length ? `<button class="btn chico" id="exportar">Exportar CSV</button>` : ''}
        ${banco_.pestana === 'ia' && vis.some(p => !p.revisada) ? `<button class="btn chico" id="rev-todas">Marcar todas como revisadas</button>` : ''}</span></div>
      <ul class="lista" style="margin-top:.4rem">${vis.slice(0, 200).map(p => `<li><a href="#" data-ver="${p.id}">
        <span class="peq" style="min-width:2.2rem">T${p.tema}</span><span class="espacio">${esc(p.enunciado)}</span>
        ${p.origen === 'ia' ? `<span class="estado ${p.revisada ? 'dominado' : 'primera'}">${p.revisada ? 'Revisada' : 'Sin revisar'}</span>` : ''}</a></li>`).join('')
        || '<li class="vacio">No hay preguntas aquí todavía.</li>'}</ul>
      ${vis.length > 200 ? '<p class="peq">Se muestran las 200 primeras. Filtra por tema para ver el resto.</p>' : ''}
    </section>`;

  main.querySelectorAll('[data-pest]').forEach(b => b.onclick = () => { banco_.pestana = b.dataset.pest; banco(main); });
  main.querySelector('#f-tema').onchange = e => { banco_.tema = e.target.value; banco(main); };
  const ftxt = main.querySelector('#f-txt');
  ftxt.onchange = e => { banco_.texto = e.target.value; banco(main); };
  main.querySelector('#f-pend')?.addEventListener('change', e => { banco_.soloPend = e.target.checked; banco(main); });
  main.querySelector('#imp').onclick = async () => { if (await dialogoImportar(banco_.pestana)) banco(main); };
  main.querySelector('#plantilla').onclick = () => descargar('plantilla-preguntas.csv',
    aCSV([{ tema: 28, enunciado: 'Ejemplo: ¿qué ley orgánica regula las Fuerzas y Cuerpos de Seguridad?', opciones: ['LO 2/1986', 'LO 4/2015', 'LO 3/2007', 'LO 6/1985'], correcta: 0, explicacion: 'LO 2/1986, de 13 de marzo.', fuente: 'LO 2/1986' }]), 'text/csv');
  main.querySelector('#copiar')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(INSTRUCCIONES_IA); avisar('Instrucciones copiadas'); }
    catch { abrirDialogo('Instrucciones para Claude', `<textarea readonly style="min-height:16rem">${esc(INSTRUCCIONES_IA)}</textarea>`); }
  });
  main.querySelector('#exportar')?.addEventListener('click', () => descargar(`preguntas-${banco_.pestana}-${hoyISO()}.csv`, aCSV(vis), 'text/csv'));
  main.querySelector('#rev-todas')?.addEventListener('click', async () => {
    const pend = vis.filter(p => !p.revisada);
    if (!(await confirmar(`¿Marcar ${pend.length} preguntas como revisadas? Hazlo solo si las has leído.`, 'Marcar'))) return;
    await db.guardarVarios('preguntas', pend.map(p => ({ ...p, revisada: true })));
    banco(main);
  });
  main.querySelectorAll('[data-ver]').forEach(a => a.onclick = async e => {
    e.preventDefault();
    if (await editarPregunta(todas.find(p => p.id === Number(a.dataset.ver)))) banco(main);
  });
}

async function dialogoImportar(origen) {
  const archivo = await elegirArchivo('.csv,.txt,.json,text/csv,application/json');
  if (!archivo) return false;
  let filas;
  try { filas = filasDesdeTexto(archivo.name, await archivo.text()); }
  catch (e) { avisar('No se ha podido leer el archivo: ' + e.message); return false; }
  const { ok, errores } = validar(filas);
  return abrirDialogo('Importar preguntas', `
    <p>Archivo: <strong>${esc(archivo.name)}</strong> → ${esc(ORIGENES[origen])}</p>
    <p><strong>${ok.length}</strong> preguntas válidas${errores.length ? ` · <strong>${errores.length}</strong> con errores (no se importan)` : ''}.</p>
    ${errores.length ? `<details><summary>Ver errores</summary><ul class="peq">${errores.slice(0, 50).map(e => `<li>${esc(e)}</li>`).join('')}</ul></details>` : ''}
    ${ok.length ? `<p class="peq">Primera: T${ok[0].tema} · ${esc(ok[0].enunciado)}</p>` : ''}
    <div class="fila entre" style="margin-top:.8rem"><button class="btn" data-cerrar>Cancelar</button>
      <button class="btn principal" id="ok" ${ok.length ? '' : 'disabled'}>Importar ${ok.length}</button></div>`,
    (el, cerrar) => {
      el.querySelector('#ok').onclick = async () => {
        const r = await importar(ok, origen);
        avisar(`${r.nuevas} preguntas importadas${r.repetidas ? `, ${r.repetidas} repetidas saltadas` : ''}`);
        cerrar(true);
      };
    });
}

async function editarPregunta(p) {
  return abrirDialogo('Pregunta', `
    <label class="campo"><span>Tema</span><select id="tema">${TEMAS.map(t => `<option value="${t.n}" ${t.n === p.tema ? 'selected' : ''}>${t.n}. ${esc(t.corto)}</option>`).join('')}</select></label>
    <label class="campo"><span>Enunciado</span><textarea id="enun" style="min-height:5rem">${esc(p.enunciado)}</textarea></label>
    ${p.opciones.map((o, i) => `<label class="fila" style="margin:.35rem 0;flex-wrap:nowrap"><input type="radio" name="ok" value="${i}" ${i === p.correcta ? 'checked' : ''} aria-label="Correcta ${'abcd'[i]}">
      <b>${'abcd'[i]})</b><input data-op="${i}" value="${esc(o)}"></label>`).join('')}
    <p class="peq">Marca el círculo de la respuesta correcta.</p>
    <label class="campo"><span>Explicación</span><input id="expl" value="${esc(p.explicacion || '')}"></label>
    <label class="campo"><span>Fuente</span><input id="fuente" value="${esc(p.fuente || '')}"></label>
    <div class="fila entre" style="margin-top:.8rem"><button class="btn peligro" id="borrar">Borrar</button>
      <button class="btn principal" id="ok">${p.origen === 'ia' && !p.revisada ? 'Guardar como revisada' : 'Guardar'}</button></div>`,
    (el, cerrar) => {
      el.querySelector('#ok').onclick = async () => {
        await db.guardar('preguntas', { ...p, tema: Number(el.querySelector('#tema').value), enunciado: el.querySelector('#enun').value.trim(),
          opciones: [...el.querySelectorAll('[data-op]')].map(i => i.value.trim()), correcta: Number(el.querySelector('[name=ok]:checked').value),
          explicacion: el.querySelector('#expl').value.trim(), fuente: el.querySelector('#fuente').value.trim(), revisada: true });
        avisar('Pregunta guardada'); cerrar(true);
      };
      el.querySelector('#borrar').onclick = async () => {
        await db.borrar('preguntas', p.id); cerrar(true);
        avisar('Pregunta borrada', async () => { await db.guardar('preguntas', { ...p, recuperada: true }); window.dispatchEvent(new HashChangeEvent('hashchange')); });
      };
    });
}

// ======================= Preparar test =======================
const prep = { temas: new Set(), numero: 20, tiempo: true, soloRevisadas: false, origen: 'todas' };

export async function preparar(main, params) {
  const todas = await db.todos('preguntas');
  if (!main.isConnected) return;      // mientras cargaba se ha ido a otra pantalla: no empieza ningún test
  if (params[0] === 'rapido') return empezar({ preguntas: elegir(todas, { numero: 10 }), modo: 'Test rápido', tiempo: true });
  if (params[0] === 'tema' && params[1]) { prep.temas = new Set([Number(params[1])]); history.replaceState(null, '', '#test'); }
  // «Mis fallos por repasar»: hasta 10, las más falladas primero; sin tiempo
  if (params[0] === 'fallos') {
    const { intentos, banco } = await datosTests();
    if (!main.isConnected) return;
    const cola = colaFallos(intentos, banco).slice(0, 10).map(c => banco.get(c.pid));
    if (!cola.length) { avisar('No tienes preguntas por repasar'); location.replace('#estudiar'); return; }
    return empezar({ preguntas: elegir(cola, { numero: 10 }), modo: 'Repaso de fallos', tiempo: false });
  }
  if (params[0] === 'repetir' && params[1]) {
    const it = await db.uno('intentos', Number(params[1]));
    if (!main.isConnected) return;
    const ids = new Set(it.respuestas.filter(r => !r.ok).map(r => r.pid));
    return empezar({ preguntas: elegir(todas.filter(p => ids.has(p.id)), { numero: 999 }), modo: 'Repaso de falladas', tiempo: false });
  }

  const pintar = () => {
    const pool = todas.filter(p => (prep.origen === 'todas' || p.origen === prep.origen) && (!prep.soloRevisadas || p.revisada));
    const disp = prep.temas.size ? pool.filter(p => prep.temas.has(p.tema)).length : pool.length;
    const sim = elegirSimulacro(pool);
    const examenPosible = !sim.faltan.length;
    main.innerHTML = `
      <p><a href="#estudiar">‹ Estudiar</a></p>
      <div class="fila entre"><h1>Hacer un test</h1><a class="btn" href="#estadisticas">Evolución</a></div>
      <p class="sub">Corrección como en el examen: cada acierto suma, cada error resta 1/3 y en blanco no resta. Nota sobre 50; se aprueba con 25.</p>
      ${!todas.length ? `<div class="aviso-caja">Aún no hay preguntas. <a href="#banco">Carga preguntas en el banco</a>.</div>` : ''}
      <section class="tarjeta">
        <h2 style="margin-top:0">Simulacro oficial</h2>
        <p>Como el examen: 50 preguntas repartidas por grupos más ${RESERVA} de reserva, que también puedes contestar, en 60 minutos. La nota sale de las 50; la reserva solo cuenta si el tribunal anula alguna.</p>
        ${examenPosible ? '' : `<p class="peq">Faltan preguntas en: ${sim.faltan.map(x => `grupo ${x.g.id} (${x.hay}/${x.necesita})`).join(', ')}.</p>`}
        <button class="btn principal" id="formato" ${examenPosible ? '' : 'disabled'}>Empezar simulacro</button>
      </section>
      <section class="tarjeta">
        <h2 style="margin-top:0">Test a medida</h2>
        <span class="peq">Temas (ninguno marcado = todos)</span>
        ${GRUPOS.map(g => `<details style="margin:.3rem 0" ${TEMAS.some(t => prep.temas.has(t.n) && t.n >= g.desde && t.n <= g.hasta) ? 'open' : ''}>
          <summary style="cursor:pointer;padding:.35rem 0">${g.id}. ${esc(g.nombre)} <button class="btn-txt" data-grupo="${g.id}">marcar grupo</button></summary>
          <div class="chips">${TEMAS.filter(t => t.n >= g.desde && t.n <= g.hasta).map(t => `<button class="chip" data-tema="${t.n}" aria-pressed="${prep.temas.has(t.n)}" title="${esc(t.corto)}">${t.n} · ${esc(t.corto)} (${pool.filter(p => p.tema === t.n).length})</button>`).join('')}</div>
        </details>`).join('')}
        <div class="fila" style="margin-top:.6rem">
          <label class="campo" style="flex:1 1 9rem"><span>Número de preguntas</span>
            <select id="num">${[10, 20, 30, 50].map(n => `<option ${n === prep.numero ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="campo" style="flex:1 1 12rem"><span>Origen</span>
            <select id="origen"><option value="todas">Todas</option>${Object.entries(ORIGENES).map(([k, v]) => `<option value="${k}" ${prep.origen === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        </div>
        <label class="fila" style="margin:.3rem 0"><input type="checkbox" id="tiempo" ${prep.tiempo ? 'checked' : ''}> Con tiempo (72 s por pregunta, como el examen)</label>
        <label class="fila" style="margin:.3rem 0"><input type="checkbox" id="rev" ${prep.soloRevisadas ? 'checked' : ''}> Solo preguntas revisadas</label>
        <p class="peq">${disp} preguntas disponibles con esta selección.</p>
        <button class="btn principal ancho" id="empezar" ${disp ? '' : 'disabled'}>Empezar ${Math.min(disp, prep.numero)} preguntas</button>
      </section>`;

    main.querySelectorAll('[data-tema]').forEach(b => b.onclick = () => { const n = Number(b.dataset.tema); prep.temas.has(n) ? prep.temas.delete(n) : prep.temas.add(n); pintar(); });
    main.querySelectorAll('[data-grupo]').forEach(b => b.onclick = e => {
      e.preventDefault();
      const g = GRUPOS.find(x => x.id === b.dataset.grupo);
      const ns = TEMAS.filter(t => t.n >= g.desde && t.n <= g.hasta).map(t => t.n);
      const todosMarcados = ns.every(n => prep.temas.has(n));
      ns.forEach(n => todosMarcados ? prep.temas.delete(n) : prep.temas.add(n));
      pintar();
    });
    main.querySelector('#num').onchange = e => { prep.numero = Number(e.target.value); pintar(); };
    main.querySelector('#origen').onchange = e => { prep.origen = e.target.value; pintar(); };
    main.querySelector('#tiempo').onchange = e => { prep.tiempo = e.target.checked; };
    main.querySelector('#rev').onchange = e => { prep.soloRevisadas = e.target.checked; pintar(); };
    main.querySelector('#empezar').onclick = () => empezar({ preguntas: elegir(pool, { temas: [...prep.temas], numero: prep.numero }),
      modo: prep.temas.size === 1 ? `Tema ${[...prep.temas][0]}` : 'Test a medida', tiempo: prep.tiempo });
    main.querySelector('#formato').onclick = () => {
      const x = elegirSimulacro(pool);
      empezar({ preguntas: [...x.principales, ...x.reserva], nReserva: x.reserva.length, modo: 'Simulacro oficial', tiempo: true, limite: 3600 });
    };
  };
  pintar();
}

// ======================= Examen en curso =======================
let ex = null;          // { preguntas, respuestas[], dudas:Set, actual, inicio, limite, modo, tiempo, aparte }
let reloj = null;

export const hayExamenEnCurso = () => !!ex;
export function salirPermitido() {
  if (confirm('¿Abandonar el test? Se perderán las respuestas.')) { terminarSinGuardar(); return true; }
  return false;
}
function terminarSinGuardar() { ex = null; clearInterval(reloj); document.removeEventListener('keydown', teclas); }

// aparte: para un test que no es de la oposición (el del carnet A2): { etiqueta(pregunta), enBlanco, volver, guardar(hecho) → ruta del resultado }
export function empezar({ preguntas, modo, tiempo, nReserva = 0, limite = null, aparte = null }) {
  if (!preguntas.length) { avisar('No hay preguntas para esa selección'); return; }
  ex = { preguntas, respuestas: Array(preguntas.length).fill(null), dudas: new Set(), actual: 0, inicio: Date.now(), modo, tiempo, nReserva, aparte,
    limite: tiempo ? (limite || preguntas.length * SEG_POR_PREGUNTA) : null };
  location.hash = '#examen';
}

export async function examen(main) {
  if (!ex) { location.replace('#test'); return; }
  document.removeEventListener('keydown', teclas);
  document.addEventListener('keydown', teclas);
  clearInterval(reloj);
  reloj = setInterval(tic, 1000);
  pintarPregunta(main);
}

function tic() {
  const el = document.getElementById('reloj');
  if (!ex || !el) { clearInterval(reloj); return; }
  const pasados = Math.floor((Date.now() - ex.inicio) / 1000);
  const s = ex.limite ? ex.limite - pasados : pasados;
  if (ex.limite && s <= 0) { avisar('Se ha acabado el tiempo'); entregar(); return; }
  el.textContent = `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;
  if (ex.limite && s < 60) el.style.color = 'var(--mal)';
}

function pintarPregunta(main = document.getElementById('contenido')) {
  const i = ex.actual, p = ex.preguntas[i], r = ex.respuestas[i];
  const respondidas = ex.respuestas.filter(x => x != null).length;
  const t = TEMAS.find(x => x.n === p.tema);
  const nPrin = ex.preguntas.length - ex.nReserva, esReserva = i >= nPrin;
  main.innerHTML = `
    <div class="fila entre">
      <button class="btn chico" id="salir">✕ Salir</button>
      <strong>${esc(ex.modo)} · ${esReserva ? `Reserva ${i - nPrin + 1}/${ex.nReserva}` : `${i + 1}/${nPrin}`}</strong>
      <span class="reloj" id="reloj" aria-label="Tiempo">${ex.limite ? '' : '0:00'}</span>
    </div>
    <div class="barra" style="margin:.6rem 0"><i style="width:${respondidas / ex.preguntas.length * 100}%"></i></div>
    <section class="tarjeta">
      ${esReserva && i === nPrin ? '<div class="aviso-caja">Empiezan las preguntas de reserva: no cuentan en la nota salvo que se anule alguna de las 50.</div>' : ''}
      <p class="peq">${ex.aparte ? esc(ex.aparte.etiqueta(p)) : `${esReserva ? '<strong>Reserva</strong> · ' : ''}Tema ${p.tema} · ${esc(t?.corto || '')}${p.origen === 'ia' && !p.revisada ? ' · generada con IA sin revisar' : ''}`}</p>
      <h2 style="margin:.3rem 0 .8rem;font-size:1.15rem">${esc(p.enunciado)}</h2>
      ${p.opciones.map((o, j) => `<button class="opcion" data-op="${j}" aria-pressed="${r === j}"><b>${'ABCD'[j]}</b><span>${esc(o)}</span></button>`).join('')}
      <div class="fila entre" style="margin-top:.6rem">
        <button class="btn-txt" id="blanco" ${r == null ? 'disabled' : ''}>Dejar en blanco</button>
        <button class="btn-txt" id="duda" aria-pressed="${ex.dudas.has(i)}">${ex.dudas.has(i) ? '★ Marcada como duda' : '☆ Marcar duda'}</button>
      </div>
    </section>
    <div class="fila entre">
      <button class="btn" id="ant" ${i === 0 ? 'disabled' : ''}>‹ Anterior</button>
      ${i < ex.preguntas.length - 1 ? '<button class="btn principal" id="sig">Siguiente ›</button>' : '<button class="btn principal" id="fin">Entregar</button>'}
    </div>
    <details class="tarjeta" style="margin-top:.9rem"><summary style="cursor:pointer">Todas las preguntas (${respondidas} respondidas, ${ex.dudas.size} dudas)</summary>
      <div class="mapa" style="margin-top:.6rem">${ex.preguntas.map((_, j) => `<button data-ir="${j}" class="${ex.respuestas[j] != null ? 'r' : ''} ${ex.dudas.has(j) ? 'd' : ''} ${j === i ? 'act' : ''}" aria-label="${j >= nPrin ? `Reserva ${j - nPrin + 1}` : `Pregunta ${j + 1}`}">${j >= nPrin ? `R${j - nPrin + 1}` : j + 1}</button>`).join('')}</div>
      <button class="btn" id="fin2" style="margin-top:.6rem">Entregar ya</button>
    </details>
    <p class="peq">Teclado: 1–${p.opciones.length} o A–${'ABCD'[p.opciones.length - 1]} para responder, Intro para seguir, ← → para moverte, M para marcar duda.</p>`;
  tic();
  main.querySelectorAll('[data-op]').forEach(b => b.onclick = () => responder(Number(b.dataset.op)));
  main.querySelector('#blanco').onclick = () => { ex.respuestas[i] = null; pintarPregunta(); };
  main.querySelector('#duda').onclick = () => { ex.dudas.has(i) ? ex.dudas.delete(i) : ex.dudas.add(i); pintarPregunta(); };
  main.querySelector('#ant').onclick = () => ir(i - 1);
  main.querySelector('#sig')?.addEventListener('click', () => ir(i + 1));
  main.querySelector('#fin')?.addEventListener('click', confirmarEntrega);
  main.querySelector('#fin2').onclick = confirmarEntrega;
  main.querySelector('#salir').onclick = () => { const volver = ex.aparte?.volver || '#estudiar'; if (salirPermitido()) location.hash = volver; };
  main.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => ir(Number(b.dataset.ir)));
}

function responder(j) {
  if (j >= ex.preguntas[ex.actual].opciones.length) return;
  ex.respuestas[ex.actual] = ex.respuestas[ex.actual] === j ? null : j;
  pintarPregunta();
}
function ir(j) { if (j >= 0 && j < ex.preguntas.length) { ex.actual = j; pintarPregunta(); window.scrollTo(0, 0); } }

function teclas(e) {
  if (!ex || location.hash !== '#examen' || document.getElementById('dialogo').open) return;
  if (e.target.matches?.('input, textarea, select')) return;
  const k = e.key.toLowerCase();
  const idx = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 }[k];
  if (idx != null && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); responder(idx); }
  else if (k === 'enter' && !e.target.matches?.('button')) { e.preventDefault(); ex.actual < ex.preguntas.length - 1 ? ir(ex.actual + 1) : confirmarEntrega(); }
  else if (k === 'arrowright') ir(ex.actual + 1);
  else if (k === 'arrowleft') ir(ex.actual - 1);
  else if (k === 'm') { ex.dudas.has(ex.actual) ? ex.dudas.delete(ex.actual) : ex.dudas.add(ex.actual); pintarPregunta(); }
}

async function confirmarEntrega() {
  const blanco = ex.respuestas.filter(x => x == null).length;
  const ok = await abrirDialogo('¿Entregar el test?', `
    <p>${blanco ? `Te queda${blanco > 1 ? 'n' : ''} <strong>${blanco}</strong> en blanco (${ex.aparte?.enBlanco || 'no restan'}).` : 'Has respondido todas.'}${ex.dudas.size ? ` Tienes ${ex.dudas.size} marcadas como duda.` : ''}</p>
    <div class="fila entre" style="margin-top:1rem"><button class="btn" data-cerrar>Seguir</button><button class="btn principal" id="si">Entregar</button></div>`,
    (el, cerrar) => { el.querySelector('#si').onclick = () => cerrar(true); });
  if (ok) entregar();
}

async function entregar() {
  if (!ex) return;
  clearInterval(reloj);
  document.removeEventListener('keydown', teclas);
  const duracion = Math.round((Date.now() - ex.inicio) / 1000);
  if (ex.aparte) {
    const ruta = await ex.aparte.guardar({ preguntas: ex.preguntas, respuestas: ex.respuestas, modo: ex.modo, duracion });
    ex = null;
    location.hash = ruta;
    return;
  }
  const nPrin = ex.preguntas.length - ex.nReserva;
  const c = corregir(ex.preguntas.slice(0, nPrin), ex.respuestas.slice(0, nPrin));
  const extra = {};
  if (ex.nReserva) {
    const r = corregir(ex.preguntas.slice(nPrin), ex.respuestas.slice(nPrin));
    extra.reserva = { aciertos: r.aciertos, errores: r.errores, blanco: r.blanco, n: ex.nReserva };
    extra.respuestasReserva = r.respuestas;
  }
  const id = await db.guardar('intentos', { fecha: hoyISO(), modo: ex.modo, n: nPrin, duracion,
    dudas: [...ex.dudas].filter(i => i < nPrin), ...c, ...extra });
  ex = null;
  location.hash = `#resultado/${id}`;
}

// ======================= Resultado =======================
// Una pregunta corregida: la buena, la que marcaste, la explicación y la fuente
export const corregida = (p, elegida, rotulo) => `<div style="margin:1rem 0;border-top:var(--grosor) solid var(--borde);padding-top:.7rem">
  <p class="peq">${esc(rotulo)}</p><p><strong>${esc(p.enunciado)}</strong></p>
  ${p.opciones.map((o, j) => `<div class="opcion ${j === p.correcta ? 'ok' : j === elegida ? 'ko' : ''}" style="cursor:default"><b>${'ABCD'[j]}</b><span>${esc(o)}${j === p.correcta ? ' <strong>✓ correcta</strong>' : j === elegida ? ' <strong>✕ tu respuesta</strong>' : ''}</span></div>`).join('')}
  ${p.explicacion ? `<p class="peq">${esc(p.explicacion)}</p>` : ''}${p.fuente ? `<p class="peq">Fuente: ${esc(p.fuente)}</p>` : ''}
</div>`;
export const minutos = s => `${Math.floor(s / 60)} min ${s % 60} s`;

export async function resultado(main, [id]) {
  const it = await db.uno('intentos', Number(id));
  if (!it) { location.hash = '#teoria'; return; }
  const banco = new Map((await db.todos('preguntas')).map(p => [p.id, p]));
  const aprobado = it.nota50 >= 25;
  const porTema = new Map();
  it.respuestas.forEach(r => { const s = porTema.get(r.tema) || { ok: 0, n: 0 }; s.n++; if (r.ok) s.ok++; porTema.set(r.tema, s); });
  const filtroR = main.dataset.filtro || 'falladas';
  const lista = [...it.respuestas, ...(it.respuestasReserva || [])].map((r, i) => ({ r, i, p: banco.get(r.pid) })).filter(x => x.p && (filtroR === 'todas' || (filtroR === 'falladas' ? !x.r.ok && !x.r.blanco : filtroR === 'blanco' ? x.r.blanco : (it.dudas || []).includes(x.i))));

  main.innerHTML = `
    <p><a href="#estudiar">‹ Estudiar</a></p>
    <h1>Resultado</h1>
    <p class="sub">${esc(it.modo)} · ${fechaCorta(it.fecha)} · ${it.n} preguntas · ${minutos(it.duracion)}</p>
    <section class="tarjeta">
      <div class="fila" style="gap:1.5rem">
        <div><div class="peq">Nota</div><div class="cifra">${it.nota50.toFixed(2).replace('.', ',')} <span class="peq">/ 50</span></div></div>
        <div class="fila"><span class="sema ${aprobado ? 'good' : 'bad'}" role="img" aria-hidden="true"></span><strong>${aprobado ? 'Aprobado' : 'Suspenso'}</strong> <span class="peq">(mínimo 25)</span></div>
      </div>
      <table class="tabla" style="margin-top:.6rem"><tbody>
        <tr><td>Aciertos</td><td><strong>${it.aciertos}</strong></td><td class="peq">+${it.aciertos}</td></tr>
        <tr><td>Errores</td><td><strong>${it.errores}</strong></td><td class="peq">−${(it.errores / 3).toFixed(2).replace('.', ',')}</td></tr>
        <tr><td>En blanco</td><td><strong>${it.blanco}</strong></td><td class="peq">0</td></tr>
        ${it.reserva ? `<tr><td>Reserva (no cuenta)</td><td><strong>${it.reserva.aciertos}</strong> aciertos de ${it.reserva.n}</td><td class="peq">${it.reserva.errores} errores, ${it.reserva.blanco} en blanco</td></tr>` : ''}
        <tr><td>Neta</td><td><strong>${it.neta.toFixed(2).replace('.', ',')}</strong> de ${it.n}</td><td class="peq">× 50 / ${it.n}</td></tr>
      </tbody></table>
      ${it.errores ? `<p class="peq">Sin penalización habrías sacado ${(it.aciertos / it.n * 50).toFixed(2).replace('.', ',')}. Si dudas entre más de dos opciones, déjala en blanco.</p>` : ''}
      <div class="fila" style="margin-top:.6rem">
        ${it.errores + it.blanco ? `<a class="btn principal" href="#test/repetir/${it.id}">Repetir falladas y en blanco</a>` : ''}
        <a class="btn" href="#test">Otro test</a></div>
    </section>
    <section class="tarjeta">
      <h2 style="margin-top:0">Por temas</h2>
      <ul class="lista">${[...porTema].sort((a, b) => a[0] - b[0]).map(([n, s]) => `<li><a href="#tema/${n}"><span class="espacio">${n}. ${esc(TEMAS.find(t => t.n === n)?.corto)}</span><strong>${s.ok}/${s.n}</strong></a></li>`).join('')}</ul>
    </section>
    <section class="tarjeta">
      <div class="fila entre"><h2 style="margin:0">Repasar</h2>
        <div class="chips">${[['falladas', 'Falladas'], ['blanco', 'En blanco'], ['dudas', 'Dudas'], ['todas', 'Todas']].map(([k, v]) => `<button class="chip" data-fr="${k}" aria-pressed="${filtroR === k}">${v}</button>`).join('')}</div></div>
      ${lista.map(({ r, i, p }) => corregida(p, r.elegida, `${i >= it.n ? `Reserva ${i - it.n + 1}` : i + 1} · Tema ${p.tema}`)).join('') || '<p class="vacio">Nada que mostrar con este filtro.</p>'}
    </section>`;
  main.querySelectorAll('[data-fr]').forEach(b => b.onclick = () => { main.dataset.filtro = b.dataset.fr; resultado(main, [id]); });
}
