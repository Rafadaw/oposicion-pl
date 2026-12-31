// Supuesto práctico (60 min, 0–50, mínimo 25) y valenciano (30 min, 0–4): lista, hacer con tiempo, autocorrección e historial
import { db } from '../db.js';
import { esc, avisar, abrirDialogo, confirmar, preguntar, elegirArchivo, hoyISO, fechaCorta, cuantos, textoDe } from '../util.js';
import { TEMAS } from '../temario.js';
import { markdownAHtml } from '../markdown.js';
import { EXAMEN, ejercicios, ejercicio, practicasDe, leerArchivo, importarEjercicios, INSTRUCCIONES } from '../practicos.js';
import { pitido } from './entreno.js';

const CLAVE = 'practicaEnCurso';
let reloj = null;
const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; } };
const guardarEstado = s => s ? localStorage.setItem(CLAVE, JSON.stringify(s)) : localStorage.removeItem(CLAVE);
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const num = v => String(Math.round(v * 100) / 100).replace('.', ',');
const RUTA = { supuesto: '#supuestos', valenciano: '#valenciano' };
const maximo = c => c.tipo === 'supuesto' ? EXAMEN.supuesto.max : [c.valCas, c.casVal].filter(Boolean).length * 2;      // un valenciano importado puede traer un solo texto
const corto = n => TEMAS.find(t => t.n === n)?.corto || '';

// ======================= Lista =======================
export async function lista(main, tipo) {
  clearInterval(reloj);
  const ex = EXAMEN[tipo];
  const todos = await ejercicios(tipo);
  const hechas = await practicasDe(tipo);
  const enCurso = leer();
  const ultima = id => hechas.find(p => p.caso === id);
  const media = hechas.length ? hechas.reduce((s, p) => s + p.total / p.max, 0) / hechas.length * ex.max : null;
  main.innerHTML = `
    <p class="volver"><a href="#estudiar">‹ Estudiar</a></p>
    <h1>${ex.nombre}</h1>
    <p class="sub">${tipo === 'supuesto'
      ? 'Cuarto ejercicio: preguntas sobre un caso del temario. 1 hora, de 0 a 50 puntos; hacen falta 25. Se valora conocer la normativa y relacionarla con el caso.'
      : 'Quinto ejercicio: traducir un texto del valenciano al castellano y otro del castellano al valenciano en 30 minutos. Hasta 4 puntos (2 por traducción). Obligatorio, no eliminatorio.'}
      <span class="peq">Bases de València, BOP núm. 204, 23/10/2026.</span></p>
    ${enCurso?.tipo === tipo && todos.some(c => c.id === enCurso.id) ? `<div class="aviso-caja">Tienes uno a medias: <strong>${esc(enCurso.titulo)}</strong>. <a href="#practica/${tipo}/${encodeURIComponent(enCurso.id)}">Continuar</a></div>` : ''}
    ${hechas.length ? `<p>Hechos: <strong>${hechas.length}</strong> · media <strong>${num(media)}</strong> de ${ex.max}${tipo === 'supuesto' ? ` · aprobados ${hechas.filter(p => p.total >= ex.minimo).length}` : ''}</p>` : ''}
    <ul class="lista tarjeta" style="padding:0 1rem">${todos.map(c => {
      const u = ultima(c.id);
      return `<li class="fila entre" style="padding:.7rem 0"><span class="espacio"><a href="#practica/${tipo}/${encodeURIComponent(c.id)}"><strong>${esc(c.titulo)}</strong></a>
        ${c.origen === 'importado' ? ' <span class="estado">importado</span>' : ''}<br>
        <span class="peq">${tipo === 'supuesto' ? `${c.preguntas.length} preguntas${c.temas?.length ? ` · temas ${c.temas.join(', ')}` : ''}` : [c.valCas && 'valenciano → castellano', c.casVal && 'castellano → valenciano'].filter(Boolean).join(' · ')}</span></span>
        <span class="fila">${u ? `<a class="estado" href="#practica-ver/${u.id}" title="Último intento">${num(u.total)}/${u.max}</a>` : ''}
        ${c.origen === 'importado' ? `<button class="btn-txt" data-borrar="${esc(c.id)}">Borrar</button>` : ''}</span></li>`;
    }).join('') || '<li style="padding:.7rem 0">Aún no hay ejercicios.</li>'}</ul>
    <section class="tarjeta">
      <h2 style="margin-top:0">Añadir más</h2>
      <p class="peq">Pide más a Claude en una conversación aparte y guarda la respuesta como archivo <strong>.json</strong> (o un CSV con el formato de la plantilla).</p>
      <div class="fila"><button class="btn principal" id="imp">Importar archivo</button><button class="btn" id="copiar">Copiar instrucciones para Claude</button></div>
    </section>
    ${hechas.length ? `<h2>Intentos</h2><ul class="lista">${hechas.map(p => `<li class="fila entre" style="padding:.5rem 0"><a href="#practica-ver/${p.id}">${fechaCorta(p.fecha)} · ${esc(p.titulo)}</a>
      <span class="estado" ${tipo === 'supuesto' ? `style="color:var(${p.total >= ex.minimo ? '--bien' : '--mal'})"` : ''}>${num(p.total)}/${p.max}</span></li>`).join('')}</ul>` : ''}`;

  main.querySelector('#imp').onclick = async () => { if (await dialogoImportar(tipo)) lista(main, tipo); };
  main.querySelector('#copiar').onclick = async () => {
    try { await navigator.clipboard.writeText(INSTRUCCIONES[tipo]); avisar('Instrucciones copiadas'); }
    catch { abrirDialogo('Instrucciones para Claude', `<textarea readonly style="min-height:16rem">${esc(INSTRUCCIONES[tipo])}</textarea>`); }
  };
  main.querySelectorAll('[data-borrar]').forEach(b => b.onclick = async () => {
    const c = todos.find(x => x.id === b.dataset.borrar);
    await db.borrar('casos', c.id);
    avisar('Ejercicio borrado', async () => { await db.guardar('casos', c); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    lista(main, tipo);
  });
}
export const listaSupuestos = main => lista(main, 'supuesto');
export const listaValenciano = main => lista(main, 'valenciano');

async function dialogoImportar(tipo) {
  const archivo = await elegirArchivo('.json,.csv,.txt,application/json,text/csv');
  if (!archivo) return false;
  let r;
  try { r = leerArchivo(tipo, archivo.name, await textoDe(archivo)); }
  catch (e) { avisar('No se ha podido leer el archivo: ' + e.message); return false; }
  return abrirDialogo('Importar', `
    <p>Archivo: <strong>${esc(archivo.name)}</strong></p>
    <p><strong>${r.ok.length}</strong> ${tipo === 'supuesto' ? 'supuesto' : 'ejercicio'}${r.ok.length === 1 ? ' válido' : 's válidos'}${r.errores.length ? ` · <strong>${r.errores.length}</strong> con errores (no se importan)` : ''}.</p>
    ${r.errores.length ? `<ul class="peq">${r.errores.slice(0, 20).map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
    ${r.ok.length ? `<ul class="peq">${r.ok.slice(0, 10).map(c => `<li>${esc(c.titulo)}</li>`).join('')}</ul>` : ''}
    ${tipo === 'supuesto' ? '<p class="peq">Si los puntos de un supuesto no suman 50, se reparten en proporción.</p>' : ''}
    <div class="fila entre" style="margin-top:.8rem"><button class="btn" data-cerrar>Cancelar</button>
      <button class="btn principal" id="ok" ${r.ok.length ? '' : 'disabled'}>Importar ${r.ok.length}</button></div>`,
  (el, cerrar) => {
    el.querySelector('#ok').onclick = async () => {
      const x = await importarEjercicios(r.ok);
      avisar(`${cuantos(x.nuevas, 'importado')}${x.repetidas ? `, ${cuantos(x.repetidas, 'repetido saltado', 'repetidos saltados')}` : ''}`);
      cerrar(true);
    };
  });
}

// ======================= Hacer un ejercicio =======================
export async function hacer(main, [tipo, id]) {
  clearInterval(reloj);
  const c = await ejercicio(tipo, id);
  if (!main.isConnected) return;      // mientras cargaba se ha ido a otra pantalla: no pregunta nada
  if (!c) { location.replace(RUTA[tipo] || '#teoria'); return; }
  const ex = EXAMEN[tipo];
  let s = leer();
  if (s && (s.tipo !== tipo || s.id !== id)) {
    if (await ejercicio(s.tipo, s.id)) {      // si el que estaba a medias se ha borrado, no hay nada que preguntar
      const si = await confirmar(`Tienes a medias «${s.titulo}». ¿Lo descartas para empezar este?`, 'Descartar y empezar');
      if (!main.isConnected) return;
      if (!si) { location.replace(`#practica/${s.tipo}/${encodeURIComponent(s.id)}`); return; }
    }
    s = null; guardarEstado(null);
  }
  if (!s) return portada(main, c, tipo);
  if (s.fase === 'corregir') return corregir(main, c, s);
  return enCurso(main, c, s, ex);
}

function portada(main, c, tipo) {
  const ex = EXAMEN[tipo];
  main.innerHTML = `
    <p class="volver"><a href="${RUTA[tipo]}">‹ ${ex.nombre}</a></p>
    <h1>${esc(c.titulo)}</h1>
    ${tipo === 'supuesto' && c.temas?.length ? `<p class="peq">Temas: ${c.temas.map(n => `${n} ${esc(corto(n))}`).join(' · ')}</p>` : ''}
    <section class="tarjeta">
      <p>${tipo === 'supuesto'
        ? `Leerás un caso y responderás ${c.preguntas.length} preguntas por escrito. Tienes <strong>${ex.minutos} minutos</strong>, como en el examen. Al terminar verás la respuesta modelo y te corregirás con la pauta del tribunal.`
        : `Traducirás ${[c.valCas && 'un texto del valenciano al castellano', c.casVal && 'otro del castellano al valenciano'].filter(Boolean).join(' y ')}. Tienes <strong>${ex.minutos} minutos</strong>. Al terminar verás la traducción de referencia y te puntuarás.`}</p>
      <p class="peq">Escribe como en el examen, sin mirar apuntes. Lo que escribes se guarda solo en este dispositivo; si cierras la app, sigue donde lo dejaste.</p>
      <div class="fila"><button class="btn principal" id="empezar">Empezar (${ex.minutos} min)</button><button class="btn" id="sin">Sin tiempo</button></div>
    </section>`;
  const empezar = conTiempo => {
    guardarEstado({ tipo, id: c.id, titulo: c.titulo, inicio: Date.now(), conTiempo, fase: 'hacer', respuestas: {} });
    hacer(main, [tipo, c.id]);
  };
  main.querySelector('#empezar').onclick = () => empezar(true);
  main.querySelector('#sin').onclick = () => empezar(false);
}

function camposDe(c, tipo) {
  return tipo === 'supuesto'
    ? c.preguntas.map((p, k) => ({ clave: `p${k}`, titulo: `${k + 1}. ${p.texto}`, extra: `${num(p.puntos)} puntos` }))
    : [c.valCas && { clave: 'valCas', titulo: 'Tradueix al castellà', texto: c.valCas.texto, extra: '2 puntos' },
       c.casVal && { clave: 'casVal', titulo: 'Traduce al valenciano', texto: c.casVal.texto, extra: '2 puntos' }].filter(Boolean);
}

function enCurso(main, c, s, ex) {
  const tipo = s.tipo;
  const campos = camposDe(c, tipo);
  const restante = () => Math.ceil((s.inicio + ex.minutos * 60000 - Date.now()) / 1000);
  main.innerHTML = `
    <div class="fila entre" style="position:sticky;top:0;background:var(--fondo);z-index:2;padding:.4rem 0">
      <button class="btn chico" id="salir">✕ Salir</button><strong>${esc(c.titulo)}</strong>
      <span class="cifra reloj" id="cuenta" style="font-size:1.3rem">${s.conTiempo ? fmt(Math.max(0, restante())) : 'sin tiempo'}</span></div>
    <div id="agotado"></div>
    ${tipo === 'supuesto' ? `<section class="tarjeta"><h2 style="margin-top:0">Caso</h2><div class="contenido-tema">${markdownAHtml(c.caso)}</div></section>` : ''}
    ${campos.map(f => `<section class="tarjeta">
      <div class="fila entre"><h2 style="margin:0;font-size:1.05rem">${esc(f.titulo)}</h2><span class="peq">${f.extra}</span></div>
      ${f.texto ? `<p style="white-space:pre-wrap;margin:.6rem 0" lang="${f.clave === 'valCas' ? 'ca-valencia' : 'es'}">${esc(f.texto)}</p>` : ''}
      <textarea data-r="${f.clave}" rows="${tipo === 'supuesto' ? 7 : 8}" style="width:100%;margin-top:.5rem" spellcheck="false" lang="${f.clave === 'casVal' ? 'ca-valencia' : 'es'}" aria-label="${esc(f.titulo)}">${esc(s.respuestas[f.clave] || '')}</textarea>
    </section>`).join('')}
    <button class="btn principal ancho" id="fin">Terminar y corregir</button>`;
  main.querySelectorAll('[data-r]').forEach(t => t.oninput = () => { s.respuestas[t.dataset.r] = t.value; guardarEstado(s); });
  const terminar = () => {
    clearInterval(reloj);
    s.fase = 'corregir';
    s.agotado = s.conTiempo && restante() <= 0;
    s.minutos = s.conTiempo ? Math.min(ex.minutos, Math.round((Date.now() - s.inicio) / 60000)) : null;      // sin tiempo puede llevar días a medias: no dice nada
    guardarEstado(s); corregir(main, c, s); window.scrollTo(0, 0);
  };
  main.querySelector('#fin').onclick = async () => {
    const vacios = campos.filter(f => !(s.respuestas[f.clave] || '').trim()).length;
    if (vacios && !await confirmar(`Hay ${vacios} ${vacios > 1 ? 'respuestas' : 'respuesta'} sin escribir. ¿Corregir igualmente?`, 'Corregir')) return;
    terminar();
  };
  main.querySelector('#salir').onclick = async () => {
    const escrito = Object.values(s.respuestas).some(t => t.trim());
    const r = escrito ? await preguntar('¿Salir del ejercicio?', s.conTiempo ? 'Si lo dejas a medias puedes seguir después, pero el tiempo sigue corriendo.' : 'Si lo dejas a medias puedes seguir cuando quieras.',
      [['luego', 'Dejarlo a medias'], ['descartar', 'Descartarlo']]) : 'descartar';
    if (!r) return;
    clearInterval(reloj);
    if (r === 'descartar') guardarEstado(null);
    location.hash = RUTA[tipo];
  };
  if (s.conTiempo) {
    const el = main.querySelector('#cuenta');
    let avisado = restante() <= 0;
    const tic = () => {
      if (!document.body.contains(el)) { clearInterval(reloj); return; }
      const r = restante();
      el.textContent = r > 0 ? fmt(r) : 'tiempo';
      el.style.color = r <= 300 ? 'var(--mal)' : '';
      if (r <= 0 && !avisado) { avisado = true; pitido(); }
      if (r <= 0) main.querySelector('#agotado').innerHTML = '<div class="aviso-caja mal">Se ha acabado el tiempo. En el examen tendrías que entregar ya; termina y corrige.</div>';
    };
    tic(); reloj = setInterval(tic, 1000);
  }
}

// ======================= Corrección =======================
function corregir(main, c, s, guardado) {
  const tipo = s.tipo, ex = EXAMEN[tipo];
  const nota = s.nota || (s.nota = {});
  const solo = !!guardado;   // ver un intento ya guardado
  const max = guardado?.max || maximo(c);
  const total = () => Math.min(max, Math.round(Object.values(nota).reduce((a, b) => a + (b.puntos || 0), 0) * 100) / 100);
  const bloques = tipo === 'supuesto'
    ? c.preguntas.map((p, k) => {
      const n = nota[`p${k}`] || (nota[`p${k}`] = { marcas: [], puntos: 0 });
      return `<section class="tarjeta" data-b="p${k}">
        <div class="fila entre"><h2 style="margin:0;font-size:1.05rem">${k + 1}. ${esc(p.texto)}</h2><strong><span data-pt>${num(n.puntos)}</span> / ${num(p.puntos)}</strong></div>
        <p class="peq" style="margin-bottom:.2rem">Tu respuesta</p>
        <div class="tarjeta" style="white-space:pre-wrap;margin:0;background:var(--superficie-2)">${esc(s.respuestas[`p${k}`] || '') || '<em>Sin responder</em>'}</div>
        <p class="peq" style="margin-bottom:.2rem">Pauta: marca lo que has dicho (cada punto vale ${num(p.puntos / Math.max(1, p.pauta.length))})</p>
        ${p.pauta.map((x, j) => `<label class="fila" style="margin:.3rem 0;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" data-m="${j}" ${n.marcas.includes(j) ? 'checked' : ''} ${solo ? 'disabled' : ''}> <span>${esc(x)}</span></label>`).join('')}
        <details ${solo ? '' : 'open'}><summary style="cursor:pointer">Respuesta modelo</summary><div class="contenido-tema">${markdownAHtml(p.respuesta)}</div></details>
      </section>`;
    })
    : ['valCas', 'casVal'].filter(k => c[k]).map(k => {
      const parte = c[k];
      const n = nota[k] || (nota[k] = { marcas: [], puntos: null });
      return `<section class="tarjeta" data-b="${k}">
        <div class="fila entre"><h2 style="margin:0;font-size:1.05rem">${k === 'valCas' ? 'Valenciano → castellano' : 'Castellano → valenciano'}</h2><strong><span data-pt>${n.puntos == null ? '—' : num(n.puntos)}</span> / 2</strong></div>
        <p class="peq" style="margin-bottom:.2rem">Texto</p><p style="white-space:pre-wrap;margin-top:0">${esc(parte.texto)}</p>
        <p class="peq" style="margin-bottom:.2rem">Tu traducción</p>
        <div class="tarjeta" style="white-space:pre-wrap;margin:0;background:var(--superficie-2)">${esc(s.respuestas[k] || '') || '<em>Sin traducir</em>'}</div>
        <p class="peq" style="margin-bottom:.2rem">Traducción de referencia</p>
        <div class="tarjeta" style="white-space:pre-wrap;margin:0">${esc(parte.solucion)}</div>
        ${parte.claves?.length ? `<p class="peq" style="margin-bottom:.2rem">Palabras clave: marca las que has traducido bien</p>
          ${parte.claves.map(([o, t], j) => `<label class="fila" style="margin:.25rem 0;flex-wrap:nowrap"><input type="checkbox" data-m="${j}" ${n.marcas.includes(j) ? 'checked' : ''} ${solo ? 'disabled' : ''}> <span><strong>${esc(o)}</strong> → ${esc(t)}</span></label>`).join('')}` : ''}
        <p class="peq" style="margin-bottom:.2rem">Tu nota (compara con la referencia: sentido, ortografía, palabras clave)</p>
        <div class="chips" role="group" aria-label="Nota">${[0, 0.5, 1, 1.5, 2].map(v => `<button class="chip" data-v="${v}" aria-pressed="${n.puntos === v}" ${solo ? 'disabled' : ''}>${num(v)}</button>`).join('')}</div>
      </section>`;
    });

  main.innerHTML = `
    <p class="volver"><a href="${RUTA[tipo]}">‹ ${ex.nombre}</a></p>
    <h1>${solo ? `Intento del ${fechaCorta(guardado.fecha)}` : 'Corrige tu ejercicio'}</h1>
    <p class="sub">${esc(c.titulo)}${s.minutos != null ? ` · ${s.minutos} min` : ''}${s.agotado ? ' · tiempo agotado' : ''}</p>
    <section class="tarjeta" style="text-align:center">
      <div class="cifra" style="font-size:2.4rem" id="total">${num(total())} / ${max}</div>
      <p id="veredicto"></p>
    </section>
    ${tipo === 'supuesto' ? `<details class="tarjeta"><summary style="cursor:pointer"><strong>Caso</strong></summary><div class="contenido-tema">${markdownAHtml(c.caso)}</div></details>` : ''}
    ${bloques.join('')}
    ${solo ? `<div class="fila entre"><button class="btn peligro" id="borrar">Borrar intento</button><a class="btn principal" href="#practica/${tipo}/${encodeURIComponent(c.id)}">Repetir</a></div>`
      : '<div class="fila entre"><button class="btn" id="descartar">Descartar</button><button class="btn principal" id="guardar">Guardar nota</button></div>'}`;

  const veredicto = () => {
    const t = total();
    main.querySelector('#total').textContent = `${num(t)} / ${max}`;
    main.querySelector('#veredicto').innerHTML = tipo === 'supuesto'
      ? (t >= ex.minimo ? `<strong style="color:var(--bien)">Aprobado</strong>: superas los ${ex.minimo} puntos.` : `<strong style="color:var(--mal)">Suspenso</strong>: hacen falta ${ex.minimo} puntos.`)
      : (Object.values(nota).some(n => n.puntos == null) ? 'Ponte nota en cada traducción.' : 'Este ejercicio suma, no elimina.');
  };
  veredicto();
  if (solo) {
    main.querySelector('#borrar').onclick = async () => {
      await db.borrar('practicas', guardado.id);
      avisar('Intento borrado', async () => { await db.guardar('practicas', guardado); window.dispatchEvent(new HashChangeEvent('hashchange')); });
      location.hash = RUTA[tipo];
    };
    return;
  }
  main.querySelectorAll('[data-b]').forEach(sec => {
    const k = sec.dataset.b, n = nota[k];
    const pintarPt = () => { sec.querySelector('[data-pt]').textContent = n.puntos == null ? '—' : num(n.puntos); veredicto(); guardarEstado(s); };
    sec.querySelectorAll('[data-m]').forEach(cb => cb.onchange = () => {
      const j = Number(cb.dataset.m);
      n.marcas = cb.checked ? [...new Set([...n.marcas, j])] : n.marcas.filter(x => x !== j);
      if (tipo === 'supuesto') {
        const p = c.preguntas[Number(k.slice(1))];
        n.puntos = n.marcas.length / Math.max(1, p.pauta.length) * p.puntos;
      } else if (!n.manual) {
        n.puntos = Math.round(n.marcas.length / Math.max(1, c[k].claves.length) * 2 * 2) / 2;   // sugerencia; se puede cambiar
        sec.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.v) === n.puntos));
      }
      pintarPt();
    });
    sec.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
      n.puntos = Number(b.dataset.v); n.manual = true;
      sec.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b));
      pintarPt();
    });
  });
  main.querySelector('#descartar').onclick = async () => {
    if (!await confirmar('¿Descartar este ejercicio? Se borran lo que has escrito y la nota.', 'Descartar')) return;
    guardarEstado(null); location.hash = RUTA[tipo];
  };
  main.querySelector('#guardar').onclick = async () => {
    if (tipo === 'valenciano' && Object.values(nota).some(n => n.puntos == null)) { avisar('Ponte nota en cada traducción'); return; }
    if (leer()?.inicio !== s.inicio) { avisar('Ya lo has guardado o descartado en otra ventana de la app'); location.replace(RUTA[tipo]); return; }
    const id = await db.guardar('practicas', {
      tipo, caso: c.id, titulo: c.titulo, fecha: hoyISO(), minutos: s.minutos, agotado: !!s.agotado, conTiempo: s.conTiempo,
      respuestas: s.respuestas, nota, total: total(), max,
    });
    guardarEstado(null);
    avisar(`Nota guardada: ${num(total())} de ${max}`);
    location.replace(`#practica-ver/${id}`);
  };
}

// ======================= Ver un intento guardado =======================
export async function ver(main, [id]) {
  const p = await db.uno('practicas', Number(id));
  if (!p) { location.replace('#teoria'); return; }
  const c = await ejercicio(p.tipo, p.caso);
  if (!c) {
    main.innerHTML = `<p class="volver"><a href="${RUTA[p.tipo]}">‹ ${EXAMEN[p.tipo].nombre}</a></p><h1>${esc(p.titulo)}</h1>
      <p>Nota: <strong>${num(p.total)} / ${p.max}</strong> (${fechaCorta(p.fecha)}). El ejercicio ya no existe en la app, así que no se puede mostrar la corrección.</p>`;
    return;
  }
  corregir(main, c, { tipo: p.tipo, respuestas: p.respuestas, nota: p.nota, minutos: p.minutos, agotado: p.agotado }, p);
}
