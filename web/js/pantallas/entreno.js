// Plan de entrenamiento físico: plan semanal, cambios de día, sesiones personalizadas, biblioteca y sesión guiada
import { db } from '../db.js';
import { esc, estado, cambiarAjustes, hoyISO, deISO, fechaCorta, fechaLarga, mayus, abrirDialogo, avisar, confirmar, preguntar, minimaDe, cuantos } from '../util.js';
import { TIPOS_EJ, ejercicioPorId, todosEjercicios, ejerciciosPropios, valoresIniciales, PLANES, planPorId, esSemanaTest } from '../ejercicios.js';
import { PRUEBAS, pruebaPorId, formatearMarca } from '../pruebas.js';
import { normalizar } from '../preguntas.js';
import { registrarMarca } from './fisico.js';
import {
  DIAS, DIAS_LARGOS, ORDEN_SEMANA, lunesDe, semanaActual, sesionesDeSemana, diasDeSesiones, idsDeSesiones, diasDeLaSemana,
  avisosDe, avisosDeSemana, campoVolumen, NOMBRE_CAMPO, aBase, lunesDeSemana, semanaDeEntreno, marcarFijosOriginales, personalDesde,
} from '../planificacion.js';

export { semanaActual, sesionesDeSemana };

const clonar = x => JSON.parse(JSON.stringify(x));
const guardarPlan = fn => cambiarAjustes(a => a.plan ? { plan: { ...a.plan, ...fn(a.plan) } } : {});      // fn(plan guardado) → lo que cambia

// ---------- Utilidades ----------
// Las sesiones del plan que tocan hoy (pueden ser dos), con { semana, hecha, aMedias }
export async function sesionesDeHoy() {
  const plan = estado.ajustes.plan;
  if (!plan) return [];
  const n = semanaActual(plan), hechas = await hechasEn(plan, n);
  return sesionesDeSemana(plan, n).sesiones.filter(s => s.fecha === hoyISO() && !s.saltada)
    .map(s => ({ ...s, semana: n, hecha: hechas.has(s.id), aMedias: !!guiadaDe(plan, n, s.id) }));
}
const hechasEn = async (plan, n) => new Set((await db.todos('entrenos')).filter(e => semanaDeEntreno(plan, e) === n).map(e => e.sesion));
// Las sesiones de la semana n. Una que se saltó y luego se hizo, está hecha
async function semanaConHechas(plan, n) {
  const sem = sesionesDeSemana(plan, n), hechas = await hechasEn(plan, n);
  for (const s of sem.sesiones) if (hechas.has(s.id)) { s.hecha = true; s.saltada = false; }
  return sem;
}
export const empieza = plan => lunesDeSemana(plan, 1) > hoyISO() ? lunesDeSemana(plan, 1) : null;      // si aún no ha empezado, cuándo

function ritmoTexto(r) {
  if (!r) return '';
  const p = pruebaPorId(r.prueba);
  const total = p.id === 'p1000' ? 1000 : p.id === 'nado' ? 50 : 60;
  const ref = estado.ajustes.objetivos[p.id] || minimaDe(p.id);
  const t = ref * (r.dist / total) * r.factor;
  return `ritmo objetivo ${formatearMarca({ ...p, formato: t >= 60 ? 'min' : 'seg' }, Math.round(t * 2) / 2)} cada ${r.dist} m`;
}
const textoDescanso = d => d >= 60 ? `${Math.floor(d / 60)}${d % 60 ? `:${String(d % 60).padStart(2, '0')}` : ''} min` : `${d} s`;

export function describirItem(it) {
  const e = ejercicioPorId(it.ej);
  const partes = [], cada = [it.dist && `${it.dist} m`, it.seg && `${it.seg} s`, it.min && `${it.min} min`].filter(Boolean).join(' ');
  if (it.series) partes.push(it.reps || cada ? [it.series, it.reps, cada].filter(Boolean).join(' × ') : cuantos(it.series, 'serie'));
  else if (it.reps) partes.push(cada ? `${it.reps} × ${cada}` : cuantos(it.reps, 'repetición', 'repeticiones'));
  else if (cada) partes.push(cada);
  if (it.descanso) partes.push(`descanso ${textoDescanso(it.descanso)}`);
  const r = ritmoTexto(it.ritmo);
  if (r) partes.push(r);
  return { e, texto: partes.join(' · ') };
}

const resumenDias = (plan, n) => {
  const asig = diasDeSesiones(plan, n);
  return Object.entries(asig).sort((a, b) => ((a[1] + 6) % 7) - ((b[1] + 6) % 7)).map(([id, d]) => `${DIAS[d]} ${id}`).join(' · ');
};

// ---------- Pantalla del plan ----------
export async function pantallaPlan(main, params) {
  const plan = estado.ajustes.plan;
  if (!plan || params[0] === 'elegir') return elegirPlan(main);
  const nHoy = semanaActual(plan);
  const n = Number(params[0]) || nHoy;
  const sem = await semanaConHechas(plan, n);
  const p = planPorId(plan.id), futuro = empieza(plan);
  const avisos = avisosDeSemana(sem);
  const ultimos = (await db.todos('entrenos')).filter(e => e.sesion && planPorId(e.plan)).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id).slice(0, 5);
  // Los apuntados a mano o traídos del reloj no llevan pasos, y pueden no llevar tiempo
  const detalle = e => [e.total ? `${e.hechos}/${e.total} pasos` : '', e.duracion >= 30 ? `${Math.round(e.duracion / 60)} min` : ''].filter(Boolean).join(' · ');
  const enSemana = e => { const k = semanaDeEntreno(plan, e); return k ? ` · semana ${k}` : ''; };      // las de la vez anterior, sin semana
  const etiqueta = s => [guiadaDe(plan, n, s.id) ? 'a medias' : '', s.saltada ? 'saltada' : '', s.movida ? 'movida' : '', s.personal ? 'personalizada' : ''].filter(Boolean)
    .map(t => `<span class="estado">${t}</span>`).join(' ');

  main.innerHTML = `
    <p class="volver"><a href="#fisico">‹ Físico</a></p>
    <div class="fila entre"><h1>Plan de entrenamiento</h1><a class="btn" href="#ejercicios">Ejercicios</a></div>
    <p class="sub">${esc(p.nombre)} · ${resumenDias(plan, n)} · ${futuro ? 'empieza' : 'desde'} el ${fechaCorta(plan.inicio)}</p>
    <section class="tarjeta">
      <div class="fila entre flechas">
        <button class="btn chico" id="ant" ${n <= 1 ? 'disabled' : ''} aria-label="Semana anterior">‹</button>
        <h2 style="margin:0">Semana ${n}${n === nHoy && !futuro ? ' (esta)' : ''}</h2>
        <button class="btn chico" id="sig" aria-label="Semana siguiente">›</button>
      </div>
      ${sem.nota ? `<div class="aviso-caja">${esc(sem.nota)}</div>` : ''}
      ${sem.sesiones.map(s => `<a class="bloque f ${s.hecha ? 'hecho' : ''}" href="#sesion/${n}/${s.id}" style="text-decoration:none;color:inherit;${s.saltada ? 'opacity:.6' : ''}">
          <span class="sema ${s.hecha ? 'good' : 'none'}" role="img" aria-label="${s.hecha ? 'hecha' : s.saltada ? 'saltada' : 'pendiente'}"></span>
          <span class="txt espacio"><strong ${s.saltada ? 'style="text-decoration:line-through"' : ''}>${esc(s.nombre)}</strong> ${etiqueta(s)}<br>
            <span class="peq">${mayus(fechaLarga(s.fecha))} · ${cuantos(s.items.length, 'ejercicio')}${s.movida ? ` · prevista el ${DIAS_LARGOS[deISO(s.fechaPlan).getDay()]}` : ''}</span></span>
          <span aria-hidden="true">›</span></a>`).join('')}
      ${avisos.map(a => `<div class="aviso-caja">${esc(a)}</div>`).join('')}
      <div class="fila" style="margin-top:.6rem"><button class="btn" id="dias">Días de cada sesión</button></div>
    </section>
    <section class="tarjeta">
      <div class="fila entre"><h2 style="margin:0">Últimas sesiones hechas</h2><a class="btn" href="#historial">Historial</a></div>
      ${ultimos.length ? `<ul class="lista">${ultimos.map(e => `<li><div class="item"><span class="espacio">${fechaCorta(e.fecha)}${enSemana(e)} · ${esc(e.nombre)}</span><span class="peq">${detalle(e)}</span></div></li>`).join('')}</ul>`
        : '<p class="peq">Aún no has hecho ninguna sesión.</p>'}
    </section>
    <p><button class="btn" id="cambiar">Cambiar de plan o de días de entreno</button></p>
    <p class="peq">Orientativo. Si notas dolor, para. Adapta las cargas a tu nivel y, si puedes, revísalo con un entrenador.</p>`;
  main.querySelector('#ant').onclick = () => { location.hash = `#plan/${n - 1}`; };
  main.querySelector('#sig').onclick = () => { location.hash = `#plan/${n + 1}`; };
  main.querySelector('#cambiar').onclick = () => { location.hash = '#plan/elegir'; };
  main.querySelector('#dias').onclick = async () => { if (await editarDias(plan, Math.max(n, nHoy))) pantallaPlan(main, [String(n)]); };
}

// Día fijo de cada tipo de sesión, desde una semana en adelante
async function editarDias(plan, desde) {
  const ids = idsDeSesiones(plan);
  const asig = { ...diasDeSesiones(plan, desde) };
  const nombres = Object.fromEntries(sesionesDeSemana(plan, desde).sesiones.map(s => [s.id, s.nombre]));
  const lunes = lunesDeSemana(plan, desde);
  return abrirDialogo('Días de cada sesión', `
    <p class="peq">Vale para la semana ${desde} y las siguientes. Las semanas anteriores se quedan como estaban. Si en una semana concreta moviste una sesión, ese cambio se mantiene.</p>
    ${ids.map(id => `<label class="campo"><span>${id} · ${esc(nombres[id])}</span>
      <select data-s="${id}">${ORDEN_SEMANA.map(d => `<option value="${d}" ${asig[id] === d ? 'selected' : ''}>${mayus(DIAS_LARGOS[d])}</option>`).join('')}</select></label>`).join('')}
    <div id="dlg-avisos"></div>
    <div class="fila entre" style="margin-top:1rem"><button class="btn" data-cerrar>Cancelar</button><button class="btn principal" id="dlg-ok">Guardar</button></div>`,
  (el, cerrar) => {
    const pintarAvisos = () => {
      const lista = ids.map(id => ({ id, nombre: nombres[id], fecha: diasDeLaSemana(lunes)[ORDEN_SEMANA.indexOf(asig[id])] }));
      el.querySelector('#dlg-avisos').innerHTML = avisosDe(lista, desde).map(a => `<div class="aviso-caja">${esc(a)}</div>`).join('');
    };
    el.querySelectorAll('[data-s]').forEach(sel => sel.onchange = () => { asig[sel.dataset.s] = Number(sel.value); pintarAvisos(); });
    pintarAvisos();
    el.querySelector('#dlg-ok').onclick = async () => {
      await guardarPlan(p => ({ asignaciones: [...(p.asignaciones || []).filter(a => a.desde < desde), { desde, dias: asig }] }));
      avisar('Días guardados'); cerrar(true);
    };
  });
}

function elegirPlan(main) {
  const actual = estado.ajustes.plan, nHoy = actual ? semanaActual(actual) : 1;
  let sel = actual?.id || 'base3', inicio = actual?.inicio || hoyISO();
  // Los días de ahora, que se pueden haber cambiado en «Días de cada sesión»
  const deAhora = actual ? new Set(Object.values(diasDeSesiones(actual, nHoy))) : new Set();
  const diasDe = id => id !== actual?.id ? planPorId(id).diasDefecto : deAhora.size === planPorId(id).dias ? deAhora : actual.dias;
  let dias = new Set(diasDe(sel));
  const igual = () => actual?.id === sel && [...dias].sort().join() === [...diasDe(sel)].sort().join();
  const pintar = () => {
    const p = planPorId(sel);
    main.innerHTML = `
      <p class="volver"><a href="#fisico">‹ Físico</a></p>
      <h1>Elegir plan</h1>
      <p class="sub">Un plan semanal que trabaja las cuatro pruebas. Se repite en ciclos de 8 semanas hasta el examen.</p>
      ${PLANES.map(x => `<button class="tarjeta opcion" data-plan="${x.id}" aria-pressed="${x.id === sel}" style="display:block"><strong>${esc(x.nombre)}</strong><br><span class="peq">${esc(x.desc)}</span></button>`).join('')}
      <section class="tarjeta">
        <h2 style="margin-top:0">Qué días entrenas</h2>
        <p class="peq">Elige ${p.dias} días, mejor no seguidos. Después podrás decidir qué sesión va cada día desde el plan.</p>
        <div class="chips">${ORDEN_SEMANA.map(d => `<button class="chip" data-dia="${d}">${DIAS[d]}</button>`).join('')}</div>
        <p class="peq" id="aviso-dias"></p>
        <label class="campo"><span>Empieza el</span><input type="date" id="inicio" value="${inicio}"></label>
        <p class="peq" id="aviso-inicio"></p>
        <div class="fila entre">${actual ? '<button class="btn peligro" id="quitar">Dejar sin plan</button>' : '<span></span>'}<button class="btn principal" id="ok">Guardar plan</button></div>
      </section>`;
    const decir = () => {
      const lunes = lunesDe(inicio);
      main.querySelectorAll('[data-dia]').forEach(b => b.setAttribute('aria-pressed', dias.has(Number(b.dataset.dia))));
      main.querySelector('#aviso-dias').textContent = dias.size === p.dias ? '' : `Has marcado ${cuantos(dias.size, 'día')}; el plan tiene ${p.dias} sesiones.`;
      main.querySelector('#aviso-inicio').textContent = `Las semanas del plan van de lunes a domingo: la primera es la del ${fechaLarga(lunes)}.${!actual ? ''
        : lunes !== lunesDe(actual.inicio) ? ' El plan empezará otra vez por la semana 1.' : igual() ? '' : ' Los días nuevos valen desde esta semana; lo que ya has hecho, movido o saltado se queda como está.'}`;
    };
    decir();
    main.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => { if (sel !== b.dataset.plan) { sel = b.dataset.plan; dias = new Set(diasDe(sel)); pintar(); } });
    main.querySelectorAll('[data-dia]').forEach(b => b.onclick = () => { const d = Number(b.dataset.dia); dias.has(d) ? dias.delete(d) : dias.add(d); decir(); });
    main.querySelector('#inicio').onchange = e => { inicio = e.target.value || inicio; decir(); };
    main.querySelector('#ok').onclick = async () => {
      if (dias.size !== p.dias) { avisar(`Marca ${p.dias} días`); return; }
      const lunes = lunesDe(inicio), mismas = igual(), nuevo = { id: sel, dias: [...dias], inicio: lunes, conInicio: true };      // conInicio: ver semanaDeEntreno
      await cambiarAjustes(({ plan: antes }) => {
        if (!antes) return { plan: nuevo };
        // Las sesiones personalizadas siguen en sus fechas aunque cambie el número de la semana: si el plan empieza otra vez, ya salen desde la primera
        const semanas = Math.round((deISO(lunes) - deISO(lunesDe(antes.inicio))) / 604800000);
        const personal = Object.fromEntries(Object.entries(antes.personal || {}).map(([id, vs]) => [id, vs.map(v => ({ ...v, desde: v.desde - semanas }))]));
        if (semanas) return { plan: { ...nuevo, personal } };
        if (mismas) return {};
        // Si sigue desde la misma semana, los días nuevos valen desde esta: las anteriores, y lo movido, saltado o personalizado, se quedan igual
        const asignaciones = nHoy > 1 ? [{ desde: 1, dias: diasDeSesiones(antes, 1) }, ...(antes.asignaciones || []).filter(a => a.desde > 1 && a.desde < nHoy), { desde: nHoy, dias: diasDeSesiones(nuevo, 1) }] : [];
        return { plan: { ...antes, ...nuevo, conInicio: antes.conInicio, asignaciones } };
      });
      avisar('Plan guardado');
      if (location.hash !== '#plan') { location.replace('#plan'); return; }
      window.scrollTo(0, 0); pantallaPlan(main, []);      // la primera vez se elige en #plan mismo
    };
    main.querySelector('#quitar')?.addEventListener('click', async () => {
      if (!(await confirmar(`Se quita el plan${Object.keys(actual.personal || {}).length || Object.keys(actual.personalSemana || {}).length ? ', con las sesiones que hayas personalizado' : ''}. Las que ya has hecho siguen en el historial.`, 'Quitar plan'))) return;
      await cambiarAjustes({ plan: null }); location.hash = '#fisico';
    });
  };
  pintar();
}

// ---------- Detalle de una sesión ----------
export async function pantallaSesion(main, [n, id]) {
  const plan = estado.ajustes.plan;
  if (!plan) { location.replace('#plan'); return; }
  n = Number(n);
  const sem = await semanaConHechas(plan, n);
  const s = sem.sesiones.find(x => x.id === id);
  if (!s) { location.replace('#plan'); return; }
  const hecha = s.hecha;
  const avisos = avisosDeSemana(sem).filter(a => a.includes(s.nombre));
  const aMedias = guiadaDe(plan, n, id);
  main.innerHTML = `
    <p class="volver"><a href="#plan/${n}">‹ Semana ${n}</a></p>
    <h1>${esc(s.nombre)}</h1>
    <p class="sub">${mayus(fechaLarga(s.fecha))} · semana ${n}${hecha ? ' · hecha' : ''}${s.saltada ? ' · saltada' : ''}</p>
    ${aMedias ? `<button class="btn principal ancho" id="seguir" style="margin-bottom:.9rem">Seguir por el paso ${aMedias.i + 1} de ${aMedias.de}</button>` : ''}
    ${!hecha ? `<section class="tarjeta">
      <p style="margin-top:0">${s.saltada ? 'Esta sesión está <strong>saltada</strong>: no cuenta como pendiente.' : s.movida ? `Movida: estaba prevista el ${fechaLarga(s.fechaPlan)}.` : '¿No puedes este día?'}</p>
      <div class="fila">
        ${s.saltada ? '<button class="btn" id="recuperar">Recuperar sesión</button>' : '<button class="btn" id="mover">Mover a otro día</button><button class="btn" id="saltar">Saltar esta sesión</button>'}
        ${s.movida && !s.saltada ? '<button class="btn" id="volver">Volver a su día</button>' : ''}
      </div>
      ${avisos.map(a => `<div class="aviso-caja">${esc(a)}</div>`).join('')}
    </section>` : ''}
    <section class="tarjeta">
      <div class="fila entre"><h2 style="margin:0">Ejercicios</h2>${s.personal ? `<span class="estado">personalizada ${s.personal === 'semana' ? 'esta semana' : ''}</span>` : ''}</div>
      <ol style="padding-left:1.2rem;margin:.4rem 0 0">${s.items.map(it => {
      const { e, texto } = describirItem(it);
      return `<li style="margin:.5rem 0"><button class="btn-txt" data-ej="${esc(e.id)}" style="padding:0">${esc(e.nombre)}</button>
        <span class="estado">${TIPOS_EJ[e.tipo] || ''}</span><br><span class="peq">${esc(texto || e.desc)}</span></li>`;
    }).join('')}</ol>
      <a class="btn" href="#personalizar/${n}/${id}" style="margin-top:.5rem">Personalizar ejercicios</a>
    </section>
    ${aMedias ? '' : `<button class="btn principal ancho" id="empezar" ${s.saltada || !s.items.length ? 'disabled' : ''}>Empezar sesión guiada</button>`}`;
  main.querySelectorAll('[data-ej]').forEach(b => b.onclick = async () => { if (await verEjercicio(b.dataset.ej)) pantallaSesion(main, [String(n), id]); });
  main.querySelector('#seguir')?.addEventListener('click', () => { location.hash = '#guiada'; });
  main.querySelector('#empezar')?.addEventListener('click', () => empezarGuiada(main, plan, n, s));
  const cambiarSemana = async (fn) => {
    await guardarPlan(p => {
      const cambios = clonar(p.cambios || {}), c = cambios[n] ||= {};
      c[id] ||= {};
      fn(c);
      for (const k of Object.keys(c)) if (!Object.keys(c[k]).length) delete c[k];
      return { cambios };
    });
    pantallaSesion(main, [String(n), id]);
  };
  main.querySelector('#saltar')?.addEventListener('click', () => cambiarSemana(c => { c[id] = { ...c[id], saltada: true }; avisar('Sesión saltada'); }));
  main.querySelector('#recuperar')?.addEventListener('click', () => cambiarSemana(c => { delete c[id].saltada; avisar('Sesión recuperada'); }));
  main.querySelector('#volver')?.addEventListener('click', () => cambiarSemana(c => { delete c[id].fecha; avisar('Vuelve a su día'); }));
  main.querySelector('#mover')?.addEventListener('click', async () => {
    const r = await elegirDiaNuevo(sem, s);
    if (!r) return;
    await cambiarSemana(c => {
      const pon = (sid, fecha) => {
        const orig = sem.sesiones.find(x => x.id === sid).fechaPlan;
        c[sid] = { ...c[sid] };
        if (fecha === orig) delete c[sid].fecha; else c[sid].fecha = fecha;
      };
      pon(id, r.fecha);
      if (r.intercambiar) pon(r.intercambiar, s.fecha);
      avisar(r.intercambiar ? 'Sesiones intercambiadas' : `Movida al ${fechaLarga(r.fecha)}`);
    });
  });
}

// Elegir otro día de la misma semana; si está ocupado, ofrece intercambiar
function elegirDiaNuevo(sem, s) {
  const dias = diasDeLaSemana(sem.lunes);
  const ocupado = f => sem.sesiones.filter(x => x.fecha === f && x.id !== s.id && !x.saltada);
  let elegido = null;
  return abrirDialogo(`Mover «${s.nombre}»`, `
    <p class="peq">Solo esta semana. Para cambiarlo todas las semanas usa «Días de cada sesión» en el plan.</p>
    <div class="chips" role="group" aria-label="Día">${dias.map(f => `<button class="chip" data-f="${f}" aria-pressed="${f === s.fecha}" ${f === s.fecha ? 'disabled' : ''}>
      ${DIAS[deISO(f).getDay()]} ${deISO(f).getDate()}${ocupado(f).length ? ` · ${ocupado(f).map(x => x.id).join(', ')}` : ''}</button>`).join('')}</div>
    <div id="dlg-info" style="margin-top:.8rem"></div>
    <div class="fila entre" style="margin-top:1rem"><button class="btn" data-cerrar>Cancelar</button><span class="fila" id="dlg-botones"></span></div>`,
  (el, cerrar) => {
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => {
      elegido = b.dataset.f;
      el.querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b));
      const otras = ocupado(elegido);
      const simul = sem.sesiones.filter(x => !x.saltada).map(x => ({ ...x, fecha: x.id === s.id ? elegido : x.fecha }));
      const simulInter = otras.length === 1 ? sem.sesiones.filter(x => !x.saltada).map(x => ({ ...x, fecha: x.id === s.id ? elegido : x.id === otras[0].id ? s.fecha : x.fecha })) : null;
      const av = avisosDe(simul, sem.n);
      el.querySelector('#dlg-info').innerHTML = `<p>${mayus(fechaLarga(elegido))}${otras.length ? `: ya está «${esc(otras.map(x => x.nombre).join('», «'))}».` : '.'}</p>
        ${av.map(a => `<div class="aviso-caja">${esc(a)}</div>`).join('')}
        ${simulInter ? `<p class="peq">Si las intercambias: ${avisosDe(simulInter, sem.n).length ? esc(avisosDe(simulInter, sem.n).join(' ')) : 'sin avisos.'}</p>` : ''}`;
      el.querySelector('#dlg-botones').innerHTML = `${otras.length === 1 ? '<button class="btn" id="dlg-inter">Intercambiar</button>' : ''}<button class="btn principal" id="dlg-mover">${otras.length ? 'Poner las dos ese día' : 'Mover aquí'}</button>`;
      el.querySelector('#dlg-inter')?.addEventListener('click', () => cerrar({ fecha: elegido, intercambiar: otras[0].id }));
      el.querySelector('#dlg-mover').onclick = () => cerrar({ fecha: elegido });
    });
  });
}

// ---------- Personalizar una sesión ----------
// La sesión personalizada (o la original, con null) desde la semana n: quita lo que hubiera de ahí en adelante, también lo de una sola semana
const desdeAqui = (p, n, id, items) => ({
  personal: { ...p.personal, [id]: [...(p.personal?.[id] || []).filter(v => v.desde < n), { desde: n, items }] },
  personalSemana: Object.fromEntries(Object.entries(p.personalSemana || {}).map(([k, { [id]: suya, ...otras }]) => [k, Number(k) < n && suya !== undefined ? { ...otras, [id]: suya } : otras])),
});
let borrador = null;   // { n, id, items }
export async function pantallaPersonalizar(main, [n, id]) {
  const plan = estado.ajustes.plan;
  if (!plan) { location.replace('#plan'); return; }
  n = Number(n);
  const s = sesionesDeSemana(plan, n).sesiones.find(x => x.id === id);
  if (!s) { location.replace('#plan'); return; }
  if (!borrador || borrador.n !== n || borrador.id !== id) {
    borrador = { n, id, items: s.personal ? clonar(s.items) : marcarFijosOriginales(plan, n, id, clonar(s.items)) };
    borrador.inicial = JSON.stringify(borrador.items);
  }
  const items = borrador.items;
  const test = esSemanaTest(n);
  const cambiado = JSON.stringify(items) !== borrador.inicial;
  // La de resistencia alterna dos versiones, una semana cada una
  const deSerie = k => sesionesDeSemana({ id: plan.id, dias: plan.dias, inicio: plan.inicio }, k).sesiones.find(x => x.id === id).items.map(x => x.ej).join();
  const alterna = !test && deSerie(n) !== deSerie(esSemanaTest(n + 1) ? n - 1 : n + 1);

  main.innerHTML = `
    <p class="volver"><a href="#sesion/${n}/${id}" id="volver">‹ ${esc(s.nombre)}</a></p>
    <h1>Personalizar sesión</h1>
    <p class="sub">${esc(s.nombre)} · semana ${n}${s.personal ? ` · ya personalizada${s.personal === 'semana' ? ' solo esta semana' : ''}` : ''}</p>
    <section class="tarjeta">
      ${items.length ? `<ol class="lista" style="list-style:none;padding:0;margin:0">${items.map((it, i) => {
        const { e, texto } = describirItem(it);
        return `<li><div class="item" style="align-items:flex-start">
          <span class="espacio" style="flex-basis:7rem"><strong>${i + 1}. ${esc(e.nombre)}</strong>${it.fijo ? ' <span class="estado">fijo</span>' : ''}<br><span class="peq">${esc(texto || e.desc)}</span></span>
          <span class="fila" style="gap:.2rem;flex-wrap:nowrap;margin-left:auto">
            <button class="btn chico" data-sube="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${esc(e.nombre)}">↑</button>
            <button class="btn chico" data-baja="${i}" ${i === items.length - 1 ? 'disabled' : ''} aria-label="Bajar ${esc(e.nombre)}">↓</button>
            <button class="btn chico" data-edita="${i}" aria-label="Editar ${esc(e.nombre)}">✎</button>
            <button class="btn chico" data-quita="${i}" aria-label="Quitar ${esc(e.nombre)}">✕</button>
          </span></div></li>`;
      }).join('')}</ol>` : '<p class="vacio">Sin ejercicios. Añade alguno.</p>'}
      <button class="btn" id="anadir" style="margin-top:.6rem">+ Añadir ejercicio</button>
    </section>
    <div class="fila entre">
      <button class="btn" id="restaurar" ${!s.personal && !cambiado ? 'disabled' : ''}>Restaurar original</button>
      <button class="btn principal" id="guardar" ${!cambiado ? 'disabled' : ''}>Guardar cambios</button>
    </div>
    <p class="peq">Los números de las sesiones del plan suben y bajan según la semana (más carga, descarga en la semana 4, test en la 8). Marca un ejercicio como «Fijo» para que no cambie.${test ? ' Esta es una semana de test: los cambios valdrán solo para esta semana.' : ''}</p>`;

  const repintar = () => pantallaPersonalizar(main, [String(n), id]);
  // El foco sigue al ejercicio, para poder moverlo varios sitios seguidos con el teclado
  const mover = (i, j) => {
    [items[i], items[j]] = [items[j], items[i]]; repintar();
    const [sube, baja] = ['sube', 'baja'].map(k => main.querySelector(`[data-${k}="${j}"]`));
    ((j < i ? sube : baja).disabled ? (j < i ? baja : sube) : (j < i ? sube : baja)).focus({ preventScroll: true });
  };
  main.querySelectorAll('[data-sube]').forEach(b => b.onclick = () => mover(Number(b.dataset.sube), Number(b.dataset.sube) - 1));
  main.querySelectorAll('[data-baja]').forEach(b => b.onclick = () => mover(Number(b.dataset.baja), Number(b.dataset.baja) + 1));
  main.querySelectorAll('[data-quita]').forEach(b => b.onclick = () => {
    const i = Number(b.dataset.quita), quitado = items.splice(i, 1)[0];
    repintar();
    avisar('Ejercicio quitado', () => { items.splice(i, 0, quitado); window.dispatchEvent(new HashChangeEvent('hashchange')); });
  });
  main.querySelectorAll('[data-edita]').forEach(b => b.onclick = async () => {
    const i = Number(b.dataset.edita);
    const nuevo = await editarItem(items[i]);
    if (nuevo) { items[i] = nuevo; repintar(); }
  });
  main.querySelector('#anadir').onclick = async () => {
    const ej = await elegirEjercicio(null);
    if (!ej) return;
    const nuevo = await editarItem({ ej: ej.id, ...valoresIniciales(ej) }, true);
    if (nuevo) { items.push(nuevo); repintar(); }
  };
  main.querySelector('#volver').onclick = async e => {
    if (!cambiado) { borrador = null; return; }
    e.preventDefault();
    const r = await preguntar('¿Salir sin guardar?', 'Has cambiado la sesión y aún no lo has guardado.', [['seguir', 'Seguir con los cambios'], ['salir', 'Salir sin guardar']]);
    if (r === 'salir') { borrador = null; location.hash = `#sesion/${n}/${id}`; }
  };
  main.querySelector('#guardar').onclick = async () => {
    const alcance = test ? 'semana' : await abrirDialogo('¿A qué semanas se aplica?', `
      <button class="tarjeta opcion" data-a="semana" style="display:block;width:100%"><strong>Solo esta semana</strong><br><span class="peq">Semana ${n}. Las demás siguen como estaban.</span></button>
      <button class="tarjeta opcion" data-a="siempre" style="display:block;width:100%"><strong>Todas las semanas desde la ${n}</strong><br><span class="peq">Tus números pasan a ser la base y siguen la progresión del plan. Las semanas de test mantienen su sesión de test.${alterna ? ' En el plan esta sesión alterna dos versiones: se quedará siempre con la de esta semana.' : ''}</span></button>
      <button class="btn ancho" data-cerrar>Cancelar</button>`,
      (el, cerrar) => el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => cerrar(b.dataset.a)));
    if (!alcance) return;
    const limpios = items.map(it => {
      const r = { ...it };
      for (const k of ['series', 'reps', 'dist', 'seg', 'min', 'descanso']) if (!r[k]) delete r[k];
      if (r.ritmo) { if (r.dist && ejercicioPorId(r.ej).pruebas.includes(r.ritmo.prueba)) r.ritmo = { ...r.ritmo, dist: r.dist }; else delete r.ritmo; }
      return r;
    });
    if (alcance === 'semana') {
      await guardarPlan(p => ({ personalSemana: { ...p.personalSemana, [n]: { ...p.personalSemana?.[n], [id]: limpios } } }));
    } else {
      await guardarPlan(p => desdeAqui(p, n, id, aBase(limpios, n)));
    }
    borrador = null;
    avisar(alcance === 'semana' ? 'Guardado para esta semana' : `Guardado desde la semana ${n}`);
    location.hash = `#sesion/${n}/${id}`;
  };
  main.querySelector('#restaurar').onclick = async () => {
    if (!s.personal) { borrador = null; repintar(); return; }
    const siempre = !test && personalDesde(plan, n, id);      // si la tiene cambiada para todas las semanas, hay que saber hasta dónde se restaura
    const alcance = !siempre ? 'semana' : await abrirDialogo('Restaurar original', `
      <button class="tarjeta opcion" data-a="semana" style="display:block;width:100%"><strong>Solo esta semana</strong><br><span class="peq">Las demás siguen con tus cambios.</span></button>
      <button class="tarjeta opcion" data-a="siempre" style="display:block;width:100%"><strong>Desde la semana ${n} en adelante</strong><br><span class="peq">Vuelve la sesión original del plan.</span></button>
      <button class="btn ancho" data-cerrar>Cancelar</button>`,
      (el, cerrar) => el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => cerrar(b.dataset.a)));
    if (!alcance) return;
    await guardarPlan(p => {
      if (alcance === 'siempre') return desdeAqui(p, n, id, null);
      const { [id]: fuera, ...resto } = p.personalSemana?.[n] || {};
      return { personalSemana: { ...p.personalSemana, [n]: siempre ? { ...resto, [id]: null } : resto } };      // null: esta semana, la original
    });
    borrador = null;
    avisar('Sesión original restaurada');
    location.hash = `#sesion/${n}/${id}`;
  };
}

// Elegir ejercicio de la biblioteca: primero los del mismo tipo
function elegirEjercicio(tipoPreferido) {
  const lista = todosEjercicios();
  const tipos = Object.keys(TIPOS_EJ).sort((a, b) => (b === tipoPreferido) - (a === tipoPreferido));
  return abrirDialogo('Elegir ejercicio', `
    <input type="search" id="dlg-buscar" placeholder="Buscar…" aria-label="Buscar ejercicio">
    <div id="dlg-lista" style="max-height:55vh;overflow:auto;margin-top:.5rem"></div>`,
  (el, cerrar) => {
    const pintar = txt => {
      el.querySelector('#dlg-lista').innerHTML = tipos.map(t => {
        const de = lista.filter(e => e.tipo === t && normalizar(`${e.nombre} ${TIPOS_EJ[t]}`).includes(txt));
        return de.length ? `<h3 style="font-size:1rem;margin:.8rem 0 .3rem">${TIPOS_EJ[t]}${t === tipoPreferido ? ' (mismo tipo)' : ''}</h3>
          <ul class="lista">${de.map(e => `<li><a href="#" data-id="${esc(e.id)}"><span class="espacio"><strong>${esc(e.nombre)}</strong>${e.propio ? ' <span class="estado">propio</span>' : ''}<br><span class="peq">${esc(e.desc)}</span></span></a></li>`).join('')}</ul>` : '';
      }).join('') || '<p class="vacio">Ninguno coincide.</p>';
      el.querySelectorAll('[data-id]').forEach(a => a.onclick = ev => { ev.preventDefault(); cerrar(ejercicioPorId(a.dataset.id)); });
    };
    el.querySelector('#dlg-buscar').oninput = ev => pintar(normalizar(ev.target.value));
    pintar('');
  });
}

// Editar los números de un ejercicio de la sesión (con «Cambiar ejercicio» en medio)
async function editarItem(item, nuevo = false) {
  let actual = item;
  for (;;) {
    const r = await dialogoItem(actual, nuevo);
    if (!r?.cambiar) return r;
    const e = await elegirEjercicio(ejercicioPorId(r.it.ej).tipo);
    actual = e ? { ...r.it, ej: e.id } : r.it;
  }
}
function dialogoItem(original, nuevo) {
  const it = { ...original };
  const CAMPOS = [['series', 'Series', 1], ['reps', 'Repeticiones', 1], ['dist', 'Distancia (m)', 25], ['seg', 'Tiempo (s)', 5], ['min', 'Minutos', 5], ['descanso', 'Descanso (s)', 15]];
  return abrirDialogo(nuevo ? 'Añadir ejercicio' : 'Editar ejercicio', `
    <div class="fila entre"><strong id="dlg-nombre"></strong><button class="btn chico" id="dlg-cambiar">Cambiar ejercicio</button></div>
    <p class="peq" id="dlg-desc"></p>
    ${CAMPOS.map(([k, txt, paso]) => `<div class="fila entre" style="margin:.35rem 0"><label for="dlg-${k}">${txt}</label>
      <span class="fila" style="gap:.25rem;flex-wrap:nowrap;margin-left:auto"><button class="btn chico" data-menos="${k}" data-paso="${paso}" aria-label="Menos ${txt}">−</button>
      <input id="dlg-${k}" data-k="${k}" type="number" min="0" inputmode="numeric" style="width:4.5rem;text-align:center" value="${it[k] ?? ''}" placeholder="—">
      <button class="btn chico" data-mas="${k}" data-paso="${paso}" aria-label="Más ${txt}">+</button></span></div>`).join('')}
    <label class="fila" style="margin:.8rem 0;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="dlg-fijo" ${it.fijo ? 'checked' : ''}>
      <span>Fijo: que no cambie con la progresión del plan<br><span class="peq" id="dlg-prog"></span></span></label>
    <p class="peq">Deja vacío lo que no uses. Las series repiten el ejercicio; las repeticiones, cada serie.</p>
    <div class="fila entre" style="margin-top:1rem"><button class="btn" data-cerrar>Cancelar</button><button class="btn principal" id="dlg-ok">${nuevo ? 'Añadir' : 'Aplicar'}</button></div>`,
  (el, cerrar) => {
    const leer = () => { for (const [k] of CAMPOS) { const v = Number(el.querySelector(`#dlg-${k}`).value); if (v > 0) it[k] = v; else delete it[k]; } it.fijo = el.querySelector('#dlg-fijo').checked || undefined; };
    const pintar = () => {
      const e = ejercicioPorId(it.ej);
      el.querySelector('#dlg-nombre').textContent = e.nombre;
      el.querySelector('#dlg-desc').textContent = e.desc;
      const k = campoVolumen(it);
      el.querySelector('#dlg-prog').textContent = k ? `Si no es fijo, sube y baja con el plan: ${NOMBRE_CAMPO[k]}.` : 'Este ejercicio no tiene números que cambien con el plan.';
    };
    el.querySelectorAll('[data-k]').forEach(inp => inp.oninput = () => { leer(); pintar(); });
    el.querySelector('#dlg-fijo').onchange = leer;
    const paso = (k, signo, p) => { const inp = el.querySelector(`#dlg-${k}`); inp.value = Math.max(0, (Number(inp.value) || 0) + signo * p) || ''; leer(); pintar(); };
    el.querySelectorAll('[data-menos]').forEach(b => b.onclick = () => paso(b.dataset.menos, -1, Number(b.dataset.paso)));
    el.querySelectorAll('[data-mas]').forEach(b => b.onclick = () => paso(b.dataset.mas, 1, Number(b.dataset.paso)));
    el.querySelector('#dlg-cambiar').onclick = () => { leer(); cerrar({ cambiar: true, it: { ...it } }); };
    el.querySelector('#dlg-ok').onclick = () => { leer(); if (!it.fijo) delete it.fijo; cerrar(it); };
    pintar();
  });
}

// ---------- Biblioteca ----------
const filtroEj = { prueba: 'todas' };
export function pantallaEjercicios(main) {
  const todos = todosEjercicios();
  const vis = todos.filter(e => filtroEj.prueba === 'todas' || e.pruebas.includes(filtroEj.prueba));
  main.innerHTML = `
    <p class="volver"><a href="#fisico">‹ Físico</a></p>
    <div class="fila entre"><h1>Ejercicios</h1><button class="btn principal" id="crear">+ Crear ejercicio</button></div>
    <p class="sub">${todos.length} ejercicios para preparar las cuatro pruebas${ejerciciosPropios().length ? `, ${ejerciciosPropios().length} tuyo${ejerciciosPropios().length > 1 ? 's' : ''}` : ''}.</p>
    <div class="chips" style="margin-bottom:.8rem">${[['todas', 'Todas'], ...PRUEBAS.map(p => [p.id, p.corto])].map(([k, v]) => `<button class="chip" data-p="${k}" aria-pressed="${filtroEj.prueba === k}">${esc(v)}</button>`).join('')}</div>
    ${Object.entries(TIPOS_EJ).map(([t, nombre]) => {
      const de = vis.filter(e => e.tipo === t);
      return de.length ? `<section class="tarjeta"><h2 style="margin-top:0">${nombre}</h2><ul class="lista">${de.map(e => `<li><a href="#" data-ej="${esc(e.id)}"><span class="espacio"><strong>${esc(e.nombre)}</strong>${e.propio ? ' <span class="estado">propio</span>' : ''}<br><span class="peq">${esc(e.desc)}</span></span><span class="peq">${e.pruebas.map(p => esc(pruebaPorId(p).corto)).join(', ')}</span></a></li>`).join('')}</ul></section>` : '';
    }).join('')}`;
  main.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { filtroEj.prueba = b.dataset.p; pantallaEjercicios(main); });
  main.querySelectorAll('[data-ej]').forEach(a => a.onclick = async e => { e.preventDefault(); if (await verEjercicio(a.dataset.ej)) pantallaEjercicios(main); });
  main.querySelector('#crear').onclick = async () => { if (await editarPropio(null)) pantallaEjercicios(main); };
}

async function verEjercicio(id) {
  const e = ejercicioPorId(id);
  const r = await abrirDialogo(e.nombre, `
    <p class="peq">${TIPOS_EJ[e.tipo] || ''}${e.pruebas.length ? ` · ${e.pruebas.map(p => esc(pruebaPorId(p).nombre)).join(', ')}` : ''}${e.propio ? ' · creado por ti' : ''}</p>
    <p>${esc(e.desc)}</p>
    ${e.como.length ? `<ol>${e.como.map(c => `<li>${esc(c)}</li>`).join('')}</ol>` : ''}
    ${e.ojo ? `<div class="aviso-caja">${esc(e.ojo)}</div>` : ''}
    ${!e.propio ? '' : e.borrado ? '<p class="peq">Lo borraste de la biblioteca; sigue aquí porque esta sesión lo lleva.</p><button class="btn" id="dlg-volver">Recuperarlo</button>'
      : `<div class="fila entre" style="margin-top:1rem"><button class="btn peligro" id="dlg-borrar">Borrar</button><button class="btn" id="dlg-editar">Editar</button></div>`}
    <button class="btn ancho" data-cerrar style="margin-top:.6rem">Cerrar</button>`,
  (el, cerrar) => {
    el.querySelector('#dlg-editar')?.addEventListener('click', () => cerrar('editar'));
    el.querySelector('#dlg-borrar')?.addEventListener('click', () => cerrar('borrar'));
    el.querySelector('#dlg-volver')?.addEventListener('click', () => cerrar('volver'));
  });
  if (r === 'editar') return editarPropio(e);
  if (r === 'volver') { await guardarPropio({ ...e, borrado: undefined }); avisar('Vuelve a estar en la biblioteca'); return true; }
  if (r === 'borrar') {
    await guardarPropio({ ...e, borrado: true });
    avisar('Ejercicio borrado de la biblioteca', async () => { await guardarPropio(e); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    return true;
  }
  return false;
}

// Guarda uno de los propios sin tocar los demás
const guardarPropio = ej => cambiarAjustes(a => ({ ejerciciosPropios: [...(a.ejerciciosPropios || []).filter(x => x.id !== ej.id), ej] }));

// Crear o editar un ejercicio propio
function editarPropio(e) {
  const x = e ? clonar(e) : { nombre: '', tipo: 'fuerza', desc: '', como: [], pruebas: [], medida: 'reps', ojo: '' };
  const MEDIDAS = [['reps', 'Series y repeticiones'], ['dist', 'Distancia'], ['tiempo', 'Tiempo'], ['min', 'Minutos seguidos']];
  return abrirDialogo(e ? 'Editar ejercicio' : 'Crear ejercicio', `
    <label class="campo"><span>Nombre</span><input id="dlg-n" value="${esc(x.nombre)}" maxlength="60" required></label>
    <label class="campo"><span>Tipo</span><select id="dlg-t">${Object.entries(TIPOS_EJ).map(([k, v]) => `<option value="${k}" ${x.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="campo"><span>Se mide por</span><select id="dlg-m">${MEDIDAS.map(([k, v]) => `<option value="${k}" ${x.medida === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="campo"><span>Para qué sirve</span><input id="dlg-d" value="${esc(x.desc)}" maxlength="140"></label>
    <label class="campo"><span>Cómo se hace (un paso por línea)</span><textarea id="dlg-c" rows="4">${esc(x.como.join('\n'))}</textarea></label>
    <label class="campo"><span>Precaución (opcional)</span><input id="dlg-o" value="${esc(x.ojo || '')}" maxlength="160"></label>
    <p style="margin:.6rem 0 .3rem">Pruebas con las que se relaciona</p>
    <div class="chips">${PRUEBAS.map(p => `<button class="chip" type="button" data-pr="${p.id}" aria-pressed="${x.pruebas.includes(p.id)}">${esc(p.corto)}</button>`).join('')}</div>
    <div class="fila entre" style="margin-top:1rem"><button class="btn" data-cerrar>Cancelar</button><button class="btn principal" id="dlg-ok">Guardar</button></div>`,
  (el, cerrar) => {
    el.querySelectorAll('[data-pr]').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
    el.querySelector('#dlg-ok').onclick = async () => {
      const nombre = el.querySelector('#dlg-n').value.trim();
      if (!nombre) { el.querySelector('#dlg-n').focus(); return; }
      const ej = {
        id: x.id || `propio-${Date.now()}`, propio: true, nombre, tipo: el.querySelector('#dlg-t').value, medida: el.querySelector('#dlg-m').value,
        desc: el.querySelector('#dlg-d').value.trim(), como: el.querySelector('#dlg-c').value.split('\n').map(l => l.trim()).filter(Boolean),
        ojo: el.querySelector('#dlg-o').value.trim() || undefined,
        pruebas: [...el.querySelectorAll('[data-pr][aria-pressed="true"]')].map(b => b.dataset.pr),
      };
      await guardarPropio(ej);
      avisar(e ? 'Ejercicio guardado' : 'Ejercicio creado');
      cerrar(true);
    };
  });
}

// ---------- Sesión guiada ----------
// Se guarda en el aparato a cada paso: si sales con «atrás» o se cierra la app, luego sigue por donde iba.
// { v: versión con la que se empezó, plan, inicioPlan, semana, sesion: { id, nombre, items }, i, hechos: [pasos], marcas: [ids], fecha del último paso hecho, seg, desde, fin }
const CLAVE = 'sesionGuiada';
let relojG = null;
const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; } };
const guardar = g => g ? localStorage.setItem(CLAVE, JSON.stringify(g)) : localStorage.removeItem(CLAVE);
const cambiar = fn => { const g = leer(); if (g) { fn(g); guardar(g); } return g; };      // null si ya no hay sesión: acabada o descartada

// La que está a medias, con su total de pasos («de»). Si no tiene nada hecho, no cuenta como empezada.
export function guiadaEnCurso() {
  const g = leer();
  return g && (g.hechos.length || g.marcas.length) ? { ...g, de: pasosDe(g).length } : null;
}
function guiadaDe(plan, semana, id) {
  const g = guiadaEnCurso();
  return g && g.sesion.id === id && semanaDeEntreno(plan, g) === semana ? g : null;
}
// Al salir, a su semana del plan (si se ha vuelto a empezar con ella a medias, no es la que tenía)
const volverAlPlan = g => { const plan = estado.ajustes.plan, n = plan && semanaDeEntreno(plan, g); location.hash = n ? `#plan/${n}` : '#plan'; };

// Tiempo de entreno (seg): lo que pasas dentro de la sesión, desde que entras («desde») hasta que sales.
// Más de 2 horas entre un paso y el siguiente es que se cerró la app y se quedó a medias: ese rato no cuenta.
function contar(g, sigue) {
  const ms = Date.now() - (g.desde || 0);
  if (ms < 2 * 3600000) g.seg += ms / 1000;
  g.desde = sigue ? Date.now() : 0;
}
const alSalir = () => { if (location.hash !== '#guiada') cambiar(g => contar(g, false)); };

async function empezarGuiada(main, plan, semana, s) {
  const otra = guiadaEnCurso();
  if (otra) {
    const r = await preguntar('Tienes otra sesión a medias', `«${otra.sesion.nombre}», por el paso ${otra.i + 1} de ${otra.de}. ¿Qué hago con ella?`,
      [['guardar', 'Guardarla como hecha hasta ahí'], ['descartar', 'Descartarla']]);
    if (!r) return;
    if (r === 'guardar') await guardarEntreno(otra);
  }
  clearInterval(relojG);
  guardar({ v: 22, plan: plan.id, inicioPlan: plan.inicio, semana, sesion: { id: s.id, nombre: s.nombre, items: s.items }, i: 0, hechos: [], marcas: [], fecha: hoyISO(), seg: 0 });
  if (main.isConnected) location.hash = '#guiada';
}

function pasosDe({ v, sesion }) {
  const pasos = [];
  for (const it of sesion.items) {
    const { e, texto } = describirItem(it);
    // Un paso por serie o, sin series, por repetición. En fuerza y core, «30 repeticiones» seguidas son un solo paso
    const seguidas = v >= 22 && !it.series && !it.dist && !it.seg && ['fuerza', 'core'].includes(e.tipo);
    const total = it.series || (seguidas ? 1 : it.reps) || 1;
    const porSerie = it.series && it.reps ? `${it.reps} repeticiones` : it.seg ? `${it.seg} s` : it.dist ? `${it.dist} m` : it.min ? `${it.min} min` : '';
    for (let k = 1; k <= total; k++) {
      pasos.push({ tipo: e.tipo === 'test' && e.prueba ? 'test' : 'trabajo', ej: e, titulo: e.nombre, sub: total > 1 ? `${k} de ${total}${porSerie ? ` · ${porSerie}` : ''}` : (texto || e.desc), ritmo: ritmoTexto(it.ritmo), seg: it.seg && !(it.series && it.reps) ? it.seg : null });
      if (it.descanso && k < total) pasos.push({ tipo: 'descanso', seg: it.descanso, titulo: 'Descanso', sub: `Después: ${e.nombre} ${k + 1} de ${total}` });
    }
  }
  return pasos;
}

let ctx = null;      // un solo canal de sonido para todos los avisos: el navegador no deja abrir muchos
export function pitido() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume().catch(() => {});      // se para solo cuando la app pasa a segundo plano
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.value = 0.15;
    o.start(); o.stop(ctx.currentTime + 0.25);
  } catch { /* sin audio */ }
  navigator.vibrate?.([200, 100, 200]);
}

export function pantallaGuiada(main) {
  clearInterval(relojG);
  const g = leer();
  if (!g) { location.replace('#plan'); return; }
  const pasos = pasosDe(g), p = pasos[g.i];
  if (!p) return terminarGuiada(main);
  contar(g, main.isConnected);
  if (p.tipo === 'descanso') g.fin ||= Date.now() + p.seg * 1000;      // a qué hora acaba: sigue corriendo aunque mires otra pantalla
  guardar(g);
  window.addEventListener('hashchange', alSalir);
  const sig = pasos.slice(g.i + 1).find(x => x.tipo !== 'descanso');
  const quedan = fin => Math.max(0, Math.ceil((fin - Date.now()) / 1000));
  main.innerHTML = `
    <div class="fila entre"><button class="btn chico" id="salir">✕ Salir</button><strong>${esc(g.sesion.nombre)}</strong><span class="peq">${g.i + 1}/${pasos.length}</span></div>
    <div class="barra" style="margin:.6rem 0"><i style="width:${g.i / pasos.length * 100}%"></i></div>
    <section class="tarjeta" style="text-align:center;padding:1.5rem 1rem">
      <p class="peq">${p.tipo === 'descanso' ? 'Recupera' : esc(TIPOS_EJ[p.ej.tipo])}</p>
      <h1 style="font-size:1.6rem">${esc(p.titulo)}</h1>
      <p>${esc(p.sub)}</p>
      ${p.ritmo ? `<p><strong>${esc(p.ritmo)}</strong></p>` : ''}
      ${p.seg ? `<div class="cifra reloj" id="cuenta" style="font-size:3.5rem;margin:.5rem 0">${fmt(g.fin ? quedan(g.fin) : p.seg)}</div>` : ''}
      ${p.tipo !== 'descanso' && p.ej.como?.length ? `<details style="text-align:left;margin-top:.6rem"><summary style="cursor:pointer">Cómo se hace</summary><ol>${p.ej.como.map(c => `<li>${esc(c)}</li>`).join('')}</ol>${p.ej.ojo ? `<div class="aviso-caja">${esc(p.ej.ojo)}</div>` : ''}</details>` : ''}
      ${p.tipo === 'test' ? `<button class="btn suave ancho" id="marca" style="margin-top:.8rem">Registrar marca de ${esc(pruebaPorId(p.ej.prueba).corto)}</button>` : ''}
    </section>
    <div class="fila entre">
      <button class="btn" id="ant" ${g.i === 0 ? 'disabled' : ''}>‹ Atrás</button>
      ${p.tipo === 'descanso' ? '<button class="btn principal" id="ok">Saltar descanso ›</button>'
        : p.seg ? `<button class="btn principal" id="go" ${g.fin ? 'disabled' : ''}>${g.fin ? 'En marcha…' : 'Empezar'}</button>` : '<button class="btn principal" id="ok">Hecho ›</button>'}
    </div>
    ${sig ? `<p class="peq" style="margin-top:1rem">Siguiente: ${esc(sig.titulo)}</p>` : ''}
    <p class="peq">Mantén la pantalla encendida; sonará y vibrará al acabar cada tiempo.</p>`;

  const ir = fn => { if (cambiar(x => { fn(x); delete x.fin; })) pantallaGuiada(main); };
  const avanzar = () => ir(x => {
    if (p.tipo !== 'descanso') { if (!x.hechos.includes(x.i)) x.hechos.push(x.i); x.fecha = hoyISO(); }
    x.i++;
  });
  const cuenta = fin => {
    const el = main.querySelector('#cuenta');
    relojG = setInterval(() => {
      const r = quedan(fin);
      if (el) el.textContent = fmt(r);
      if (r <= 0) { clearInterval(relojG); pitido(); avanzar(); }
    }, 250);
  };
  if (g.fin) cuenta(g.fin);
  main.querySelector('#go')?.addEventListener('click', e => {
    const fin = Date.now() + p.seg * 1000;
    cambiar(x => { x.fin = fin; });
    e.target.disabled = true; e.target.textContent = 'En marcha…'; cuenta(fin);
  });
  main.querySelector('#ok')?.addEventListener('click', avanzar);
  main.querySelector('#ant').onclick = () => ir(x => { x.i = Math.max(0, x.i - 1); });
  main.querySelector('#marca')?.addEventListener('click', async () => { const id = await registrarMarca(p.ej.prueba, null, 'test'); if (typeof id === 'number') cambiar(x => { x.marcas.push(id); }); });
  main.querySelector('#salir').onclick = async () => {
    if (!guiadaEnCurso()) { clearInterval(relojG); guardar(null); volverAlPlan(g); return; }      // sin nada hecho no hay nada que guardar
    const r = await preguntar('¿Salir de la sesión?', 'Guárdala como hecha hasta donde has llegado, o déjala a medias para seguir luego.',
      [['guardar', 'Guardar y salir'], ['luego', 'Seguir en otro momento'], ['descartar', 'Descartar lo hecho']]);
    if (!r) return;
    if (r === 'guardar') return terminarGuiada(main);
    clearInterval(relojG);
    const x = cambiar(y => { delete y.fin; contar(y, false); });
    if (r === 'descartar') {
      guardar(null);
      avisar('Sesión descartada', () => { guardar(x); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    } else if (guiadaEnCurso()) avisar('Se queda a medias: síguela cuando quieras');
    volverAlPlan(g);
  };
}
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

async function terminarGuiada(main) {
  clearInterval(relojG);
  const g = leer();
  if (!g) return;
  guardar(null);
  contar(g, false);
  const total = await guardarEntreno(g);
  avisar(g.hechos.length === total ? '¡Sesión completada!' : `Sesión guardada: ${g.hechos.length} de ${total} pasos`);
  if (main.isConnected) volverAlPlan(g);      // si ha acabado mientras miras otra pantalla, no te mueve de ella
}

async function guardarEntreno(g) {
  const total = pasosDe(g).filter(p => p.tipo !== 'descanso').length;
  // Se guarda lo que se hizo de verdad: si luego cambia el plan, el historial no cambia
  await db.guardar('entrenos', {
    fecha: g.fecha, origen: 'plan', plan: g.plan, inicioPlan: g.inicioPlan, semana: g.semana, sesion: g.sesion.id, nombre: g.sesion.nombre,
    hechos: g.hechos.length, total, duracion: Math.round(g.seg),
    items: g.sesion.items.map(it => ({ ...it, texto: describirItem(it).texto, nombreEj: ejercicioPorId(it.ej).nombre })), marcas: g.marcas,
  });
  return total;
}
