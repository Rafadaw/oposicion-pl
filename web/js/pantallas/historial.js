// Historial de entrenos: lista, editar, borrar (con sus marcas) y añadir a mano
import { db } from '../db.js';
import { esc, estado, hoyISO, fechaCorta, fechaLarga, mayus, nombreMes, abrirDialogo, avisar, cuantos } from '../util.js';
import { SIN_LLEGAR } from '../vista.js';
import { pruebaPorId, formatearMarca } from '../pruebas.js';
import { semanaActual, sesionesDeSemana, semanaDeEntreno } from '../planificacion.js';

export const SENSACIONES = ['Muy mal', 'Mal', 'Normal', 'Bien', 'Muy bien'];
export const DEPORTES = { carrera: 'Carrera', natacion: 'Natación', fuerza: 'Fuerza', otro: 'Otro' };
const ORIGEN = { plan: 'del plan', manual: 'a mano', reloj: 'del reloj', simulacro: 'simulacro' };

const km = m => `${(m / 1000).toFixed(2).replace('.', ',')} km`;
const minutos = s => `${Math.round(s / 60)} min`;

// Sesiones del plan de la semana en que cae una fecha, para enlazar un entreno
export function sesionesParaEnlazar(fecha) {
  const plan = estado.ajustes.plan;
  if (!plan || fecha < plan.inicio) return { plan: null, lista: [], prevista: null };
  const n = semanaActual(plan, fecha);
  const lista = sesionesDeSemana(plan, n).sesiones.map(s => ({ valor: `${n}|${s.id}`, n, id: s.id, nombre: s.nombre, fecha: s.fecha, saltada: s.saltada }));
  return { plan, lista, prevista: lista.find(s => s.fecha === fecha && !s.saltada) || null };
}
export function selectorEnlace(fecha, actual, nombreActual = '') {
  const { lista } = sesionesParaEnlazar(fecha);
  // El enlace que ya tiene se ofrece siempre, aunque sea de otra semana o de otro plan
  const [n, id, antes] = actual.split('|');
  const extra = actual && !lista.some(s => s.valor === actual)
    ? `<option value="${esc(actual)}" selected>${antes ? 'Plan anterior · semana' : 'Semana'} ${esc(n)} · ${esc(id)}${nombreActual ? ` · ${esc(nombreActual)}` : ''}</option>` : '';
  if (!lista.length && !extra) return '<option value="">No hay plan esa semana</option>';
  return `<option value="">No cuenta como sesión del plan</option>${extra}${lista.map(s => `<option value="${s.valor}" ${actual === s.valor ? 'selected' : ''}>Semana ${s.n} · ${s.id} · ${esc(s.nombre)} (${fechaCorta(s.fecha)})</option>`).join('')}`;
}
export function aplicarEnlace(entreno, valor) {
  const plan = estado.ajustes.plan;
  if (valor && plan) {
    const [n, id] = valor.split('|');
    const s = sesionesDeSemana(plan, Number(n)).sesiones.find(x => x.id === id);
    Object.assign(entreno, { plan: plan.id, inicioPlan: plan.inicio, semana: Number(n), sesion: id });
    if (!entreno.nombre) entreno.nombre = s?.nombre;
  } else for (const k of ['plan', 'inicioPlan', 'semana', 'sesion']) delete entreno[k];
  return entreno;
}

export async function pantalla(main) {
  const entrenos = (await db.todos('entrenos')).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
  const marcas = new Map((await db.todos('marcas')).map(m => [m.id, m]));
  const porMes = new Map();
  for (const e of entrenos) {
    const k = e.fecha.slice(0, 7);
    if (!porMes.has(k)) porMes.set(k, []);
    porMes.get(k).push(e);
  }
  const datos = e => [
    e.total ? `${e.hechos}/${e.total} pasos` : '',
    e.distancia ? km(e.distancia) : '',
    e.duracion >= 30 ? minutos(e.duracion) : '',
    e.sensacion ? `sensación: ${SENSACIONES[e.sensacion - 1].toLowerCase()}` : '',
    (e.marcas || []).filter(id => marcas.has(id)).map(id => { const m = marcas.get(id); return `${pruebaPorId(m.prueba).corto} ${formatearMarca(pruebaPorId(m.prueba), m.valor)}`; }).join(', '),
  ].filter(Boolean).join(' · ');

  main.innerHTML = `
    <p class="volver"><a href="#fisico">‹ Físico</a></p>
    <div class="fila entre"><h1>Historial de entrenos</h1><button class="btn principal" id="nuevo">+ Añadir entreno</button></div>
    <p class="sub">${entrenos.length ? `${cuantos(entrenos.length, 'entreno guardado', 'entrenos guardados')}. Toca uno para editarlo o borrarlo.` : 'Aún no hay entrenos. Se guardan al acabar una sesión guiada, al importar del reloj o añadiéndolos a mano.'}</p>
    ${[...porMes].map(([k, lista]) => `<section class="tarjeta">
      <h2 style="margin-top:0">${mayus(nombreMes(Number(k.slice(5)) - 1))} ${k.slice(0, 4)} <span class="peq">· ${lista.length}</span></h2>
      <ul class="lista">${lista.map(e => `<li><a href="#" data-id="${e.id}">
        <span class="espacio"><strong>${esc(e.nombre || DEPORTES[e.deporte] || 'Entreno')}</strong> <span class="estado">${ORIGEN[e.origen || 'plan']}</span>${e.sesion ? ` <span class="estado">semana ${e.semana} · ${e.sesion}</span>` : ''}<br>
          <span class="peq">${mayus(fechaLarga(e.fecha))}${datos(e) ? ` · ${esc(datos(e))}` : ''}</span>${e.nota ? `<br><span class="peq">${esc(e.nota)}</span>` : ''}</span>
        <span aria-hidden="true">›</span></a></li>`).join('')}</ul>
    </section>`).join('')}`;

  main.querySelector('#nuevo').onclick = async () => { if (await editarEntreno(null)) pantalla(main); };
  main.querySelectorAll('[data-id]').forEach(a => a.onclick = async ev => {
    ev.preventDefault();
    const e = entrenos.find(x => x.id === Number(a.dataset.id));
    const r = await editarEntreno(e, marcas);
    if (r === 'borrar') await borrarEntreno(e, marcas, () => pantalla(main));
    if (r) pantalla(main);
  });
}

// Diálogo de edición (o de alta si e es null). Devuelve true al guardar, 'borrar' para borrar.
function editarEntreno(e, marcas = new Map()) {
  const nuevo = !e;
  const x = e ? { ...e } : { fecha: hoyISO(), origen: 'manual', deporte: 'carrera', nombre: '' };
  // Su sesión del plan. Si es de otro plan, o de otra vez que se empezó este, lleva «antes»: se ve, pero no es ninguna de las de ahora
  const semana = estado.ajustes.plan ? semanaDeEntreno(estado.ajustes.plan, x) : 0;
  const enlace = !x.sesion ? '' : semana ? `${semana}|${x.sesion}` : `${x.semana}|${x.sesion}|antes`;
  const ligadas = (x.marcas || []).filter(id => marcas.has(id)).map(id => marcas.get(id));
  return abrirDialogo(nuevo ? 'Añadir entreno' : 'Editar entreno', `
    ${nuevo ? `<span class="peq">Tipo</span><div class="chips" role="group" aria-label="Tipo" style="margin:.3rem 0 .6rem">${Object.entries(DEPORTES).map(([k, v]) => `<button type="button" class="chip" data-dep="${k}" aria-pressed="${x.deporte === k}">${v}</button>`).join('')}</div>` : ''}
    <label class="campo"><span>Fecha</span><input type="date" id="dlg-f" value="${x.fecha}" max="${hoyISO()}"></label>
    <label class="campo"><span>Nombre</span><input id="dlg-n" maxlength="60" value="${esc(x.nombre || '')}" placeholder="${nuevo ? 'p. ej. Rodaje por el río' : ''}"></label>
    <div class="fila" style="gap:.6rem">
      <label class="campo" style="flex:1 1 8rem"><span>Duración (min)</span><input type="number" id="dlg-d" min="0" inputmode="numeric" value="${x.duracion ? Math.round(x.duracion / 60) : ''}"></label>
      <label class="campo" style="flex:1 1 8rem"><span>Distancia (km)</span><input type="number" id="dlg-km" min="0" step="0.01" inputmode="decimal" value="${x.distancia ? (x.distancia / 1000).toFixed(2) : ''}"></label>
      ${x.total ? `<label class="campo" style="flex:1 1 8rem"><span>Pasos hechos (de ${x.total})</span><input type="number" id="dlg-p" min="0" max="${x.total}" value="${x.hechos}"></label>` : ''}
    </div>
    <span class="peq">Cómo te sentiste</span>
    <div class="chips" role="group" aria-label="Sensación" style="margin:.3rem 0 .6rem">${SENSACIONES.map((s, i) => `<button type="button" class="chip" data-sen="${i + 1}" aria-pressed="${x.sensacion === i + 1}">${s}</button>`).join('')}</div>
    <label class="campo"><span>Nota</span><input id="dlg-nota" maxlength="160" value="${esc(x.nota || '')}"></label>
    <label class="campo"><span>Sesión del plan</span><select id="dlg-enlace"></select></label>
    <p class="peq" id="dlg-toca"></p>
    ${x.items?.length ? `<details style="margin:.4rem 0"><summary style="cursor:pointer">Qué se hizo</summary><ol>${x.items.map(it => `<li>${esc(it.nombreEj)}${it.texto ? ` <span class="peq">· ${esc(it.texto)}</span>` : ''}</li>`).join('')}</ol></details>` : ''}
    ${ligadas.length ? `<p class="peq">Marcas guardadas en este entreno: ${ligadas.map(m => esc(`${pruebaPorId(m.prueba).corto} ${formatearMarca(pruebaPorId(m.prueba), m.valor)}`)).join(', ')}</p>` : ''}
    <div id="dlg-fb" aria-live="polite"></div>
    <div class="fila entre" style="margin-top:1rem">
      ${nuevo ? '<button class="btn" data-cerrar>Cancelar</button>' : '<button class="btn peligro" id="dlg-borrar">Borrar</button>'}
      <button class="btn principal" id="dlg-ok">Guardar</button></div>`,
  (el, cerrar) => {
    const sel = el.querySelector('#dlg-enlace');
    const pintarEnlace = (fecha, valor) => {
      sel.innerHTML = selectorEnlace(fecha, valor, x.nombre);
      sel.disabled = sel.options.length === 1;
      el.querySelector('#dlg-toca').textContent = nuevo && fecha && sesionesParaEnlazar(fecha).prevista ? 'Ese día tocaba una sesión del plan: elígela si este entreno la sustituye.' : '';
    };
    pintarEnlace(x.fecha, nuevo ? '' : enlace);
    el.querySelector('#dlg-f').onchange = ev => { if (ev.target.value) pintarEnlace(ev.target.value, nuevo ? '' : sel.value); };
    el.querySelectorAll('[data-dep]').forEach(b => b.onclick = () => {
      x.deporte = b.dataset.dep;
      el.querySelectorAll('[data-dep]').forEach(y => y.setAttribute('aria-pressed', y === b));
    });
    el.querySelectorAll('[data-sen]').forEach(b => b.onclick = () => {
      const v = Number(b.dataset.sen);
      x.sensacion = x.sensacion === v ? undefined : v;
      el.querySelectorAll('[data-sen]').forEach(y => y.setAttribute('aria-pressed', Number(y.dataset.sen) === x.sensacion));
    });
    el.querySelector('#dlg-borrar')?.addEventListener('click', () => cerrar('borrar'));
    const kmIni = el.querySelector('#dlg-km').value;
    el.querySelector('#dlg-ok').onclick = async () => {
      if (el.querySelector('#dlg-f').value > hoyISO()) { el.querySelector('#dlg-fb').innerHTML = `<div class="aviso-caja mal">${SIN_LLEGAR}</div>`; return; }
      const num = id => Number(String(el.querySelector(id)?.value ?? '').replace(',', '.')) || 0;
      x.fecha = el.querySelector('#dlg-f').value || hoyISO();
      x.nombre = el.querySelector('#dlg-n').value.trim() || (nuevo ? DEPORTES[x.deporte] : x.nombre);
      const dIni = x.duracion ? String(Math.round(x.duracion / 60)) : '';
      if (el.querySelector('#dlg-d').value !== dIni) x.duracion = num('#dlg-d') * 60 || undefined;
      if (el.querySelector('#dlg-km').value !== kmIni) x.distancia = Math.round(num('#dlg-km') * 1000) || undefined;      // la del reloj es más exacta que lo que se ve
      if (x.total) x.hechos = Math.min(x.total, Math.max(0, Math.round(num('#dlg-p'))));
      x.nota = el.querySelector('#dlg-nota').value.trim() || undefined;
      if (sel.value !== enlace) aplicarEnlace(x, sel.value);
      if (!x.nombre) x.nombre = DEPORTES[x.deporte] || 'Entreno';
      await db.guardar('entrenos', x);
      avisar(nuevo ? 'Entreno añadido' : 'Entreno guardado');
      cerrar(true);
    };
  });
}

// Borrar un entreno; si guardó marcas, pregunta si se borran también. Con «Deshacer».
async function borrarEntreno(e, marcas, repintar) {
  const ligadas = (e.marcas || []).filter(id => marcas.has(id)).map(id => marcas.get(id));
  let tambienMarcas = false;
  if (ligadas.length) {
    const r = await abrirDialogo('Borrar entreno', `
      <p>Este entreno guardó ${ligadas.length === 1 ? 'una marca' : `${ligadas.length} marcas`}: ${ligadas.map(m => esc(`${pruebaPorId(m.prueba).corto} ${formatearMarca(pruebaPorId(m.prueba), m.valor)}`)).join(', ')}. ¿La${ligadas.length > 1 ? 's' : ''} borro también?</p>
      <div class="fila" style="margin-top:1rem;justify-content:flex-end">
        <button class="btn" data-cerrar>Cancelar</button>
        <button class="btn" id="dlg-solo">Solo el entreno</button>
        <button class="btn peligro" id="dlg-todo">Entreno y marcas</button></div>`,
    (el, cerrar) => {
      el.querySelector('#dlg-solo').onclick = () => cerrar('solo');
      el.querySelector('#dlg-todo').onclick = () => cerrar('todo');
    });
    if (!r) return;
    tambienMarcas = r === 'todo';
  }
  await db.borrar('entrenos', e.id);
  if (tambienMarcas) for (const m of ligadas) await db.borrar('marcas', m.id);
  repintar();
  avisar(tambienMarcas ? 'Entreno y marcas borrados' : 'Entreno borrado', async () => {
    await db.guardar('entrenos', e);
    if (tambienMarcas) for (const m of ligadas) await db.guardar('marcas', m);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

export { editarEntreno };
