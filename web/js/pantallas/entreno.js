// Plan de entrenamiento físico: plan semanal, biblioteca de ejercicios y sesión guiada
import { db } from '../db.js';
import { esc, estado, cambiarAjustes, hoyISO, deISO, sumarDias, fechaCorta, fechaLarga, mayus, abrirDialogo, avisar, confirmar, minimaDe } from '../util.js';
import { EJERCICIOS, TIPOS_EJ, ejercicioPorId, PLANES, planPorId, semanaDePlan } from '../ejercicios.js';
import { PRUEBAS, pruebaPorId, formatearMarca } from '../pruebas.js';
import { registrarMarca } from './fisico.js';

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

// ---------- Utilidades del plan ----------
export function semanaActual(plan, iso = hoyISO()) {
  const d = Math.floor((deISO(iso) - deISO(plan.inicio)) / 86400000);
  return Math.max(1, Math.floor(d / 7) + 1);
}
// Fecha de cada sesión de la semana n: la semana empieza el lunes de la semana de inicio
function lunesDe(iso) { const d = deISO(iso); const dow = (d.getDay() + 6) % 7; return sumarDias(iso, -dow); }
export function sesionesDeSemana(plan, n) {
  const p = planPorId(plan.id), sem = semanaDePlan(p, n);
  const lunes = sumarDias(lunesDe(plan.inicio), (n - 1) * 7);
  const dias = [...plan.dias].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  return { ...sem, sesiones: sem.sesiones.map((s, i) => ({ ...s, fecha: sumarDias(lunes, ((dias[i] ?? dias.at(-1)) + 6) % 7) })) };
}
export async function sesionDeHoy() {
  const plan = estado.ajustes.plan;
  if (!plan) return null;
  const n = semanaActual(plan);
  const s = sesionesDeSemana(plan, n).sesiones.find(x => x.fecha === hoyISO());
  if (!s) return null;
  const hecha = (await db.todos('entrenos')).some(e => e.semana === n && e.sesion === s.id && e.plan === plan.id);
  return { ...s, semana: n, hecha };
}

function ritmoTexto(r) {
  if (!r) return '';
  const p = pruebaPorId(r.prueba);
  const total = p.id === 'p1000' ? 1000 : p.id === 'nado' ? 50 : 60;
  const ref = estado.ajustes.objetivos[p.id] || minimaDe(p.id);
  const t = ref * (r.dist / total) * r.factor;
  return `ritmo objetivo ${formatearMarca({ ...p, formato: t >= 60 ? 'min' : 'seg' }, Math.round(t * 2) / 2)} cada ${r.dist} m`;
}

export function describirItem(it) {
  const e = ejercicioPorId(it.ej);
  const partes = [];
  if (it.series && it.reps) partes.push(`${it.series} × ${it.reps}`);
  else if (it.series && it.seg) partes.push(`${it.series} × ${it.seg} s`);
  else if (it.reps) partes.push(`${it.reps} ×${it.dist ? ` ${it.dist} m` : ''}${it.seg ? ` ${it.seg} s` : ''}`);
  if (it.min) partes.push(`${it.min} min`);
  if (it.descanso) partes.push(`descanso ${it.descanso >= 60 ? `${Math.floor(it.descanso / 60)}${it.descanso % 60 ? `:${String(it.descanso % 60).padStart(2, '0')}` : ''} min` : `${it.descanso} s`}`);
  const r = ritmoTexto(it.ritmo);
  if (r) partes.push(r);
  return { e, texto: partes.join(' · ') };
}

// ---------- Pantalla del plan ----------
export async function pantallaPlan(main, params) {
  const plan = estado.ajustes.plan;
  if (!plan || params[0] === 'elegir') return elegirPlan(main);
  const nHoy = semanaActual(plan);
  const n = Number(params[0]) || nHoy;
  const sem = sesionesDeSemana(plan, n);
  const hechos = (await db.todos('entrenos')).filter(e => e.plan === plan.id);
  const hecha = s => hechos.some(e => e.semana === n && e.sesion === s.id);
  const p = planPorId(plan.id);
  const ultimos = [...hechos].sort((a, b) => b.id - a.id).slice(0, 5);

  main.innerHTML = `
    <p><a href="#fisico">‹ Pruebas físicas</a></p>
    <div class="fila entre"><h1>Plan de entrenamiento</h1><a class="btn" href="#ejercicios">Ejercicios</a></div>
    <p class="sub">${esc(p.nombre)} · ${plan.dias.map(d => DIAS[d]).join(', ')} · desde el ${fechaCorta(plan.inicio)}</p>
    <section class="tarjeta">
      <div class="fila entre">
        <button class="btn chico" id="ant" ${n <= 1 ? 'disabled' : ''} aria-label="Semana anterior">‹</button>
        <h2 style="margin:0">Semana ${n}${n === nHoy ? ' (esta)' : ''}</h2>
        <button class="btn chico" id="sig" aria-label="Semana siguiente">›</button>
      </div>
      ${sem.nota ? `<div class="aviso-caja">${esc(sem.nota)}</div>` : ''}
      ${sem.sesiones.map(s => `<a class="bloque f ${hecha(s) ? 'hecho' : ''}" href="#sesion/${n}/${s.id}" style="text-decoration:none;color:inherit">
          <span class="sema ${hecha(s) ? 'good' : 'none'}" role="img" aria-label="${hecha(s) ? 'hecha' : 'pendiente'}"></span>
          <span class="txt espacio"><strong>${esc(s.nombre)}</strong><br><span class="peq">${mayus(fechaLarga(s.fecha))} · ${s.items.length} ejercicios</span></span>
          <span aria-hidden="true">›</span></a>`).join('')}
    </section>
    <section class="tarjeta">
      <h2 style="margin-top:0">Últimas sesiones hechas</h2>
      ${ultimos.length ? `<ul class="lista">${ultimos.map(e => `<li><div class="item"><span class="espacio">${fechaCorta(e.fecha)} · semana ${e.semana} · ${esc(e.nombre)}</span><span class="peq">${e.hechos}/${e.total} pasos · ${Math.round(e.duracion / 60)} min</span></div></li>`).join('')}</ul>`
        : '<p class="peq">Aún no has hecho ninguna sesión.</p>'}
    </section>
    <p><button class="btn" id="cambiar">Cambiar de plan o de días</button></p>
    <p class="peq">Orientativo. Si notas dolor, para. Adapta las cargas a tu nivel y, si puedes, revísalo con un entrenador.</p>`;
  main.querySelector('#ant').onclick = () => { location.hash = `#plan/${n - 1}`; };
  main.querySelector('#sig').onclick = () => { location.hash = `#plan/${n + 1}`; };
  main.querySelector('#cambiar').onclick = () => { location.hash = '#plan/elegir'; };
}

function elegirPlan(main) {
  const actual = estado.ajustes.plan;
  let sel = actual?.id || 'base3';
  let dias = new Set(actual?.dias || planPorId(sel).diasDefecto);
  const pintar = () => {
    const p = planPorId(sel);
    main.innerHTML = `
      <p><a href="#fisico">‹ Pruebas físicas</a></p>
      <h1>Elegir plan</h1>
      <p class="sub">Un plan semanal que trabaja las cuatro pruebas. Se repite en ciclos de 8 semanas hasta el examen.</p>
      ${PLANES.map(x => `<button class="tarjeta opcion" data-plan="${x.id}" aria-pressed="${x.id === sel}" style="display:block"><strong>${esc(x.nombre)}</strong><br><span class="peq">${esc(x.desc)}</span></button>`).join('')}
      <section class="tarjeta">
        <h2 style="margin-top:0">Qué días entrenas</h2>
        <p class="peq">Elige ${p.dias} días, mejor no seguidos.</p>
        <div class="chips">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button class="chip" data-dia="${d}" aria-pressed="${dias.has(d)}">${DIAS[d]}</button>`).join('')}</div>
        <label class="campo"><span>Empieza el</span><input type="date" id="inicio" value="${actual?.inicio || hoyISO()}"></label>
        <p class="peq" id="aviso-dias"></p>
        <div class="fila entre">${actual ? '<button class="btn peligro" id="quitar">Dejar sin plan</button>' : '<span></span>'}<button class="btn principal" id="ok">Guardar plan</button></div>
      </section>`;
    main.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => { sel = b.dataset.plan; dias = new Set(planPorId(sel).diasDefecto); pintar(); });
    main.querySelectorAll('[data-dia]').forEach(b => b.onclick = () => { const d = Number(b.dataset.dia); dias.has(d) ? dias.delete(d) : dias.add(d); pintar(); });
    main.querySelector('#aviso-dias').textContent = dias.size === p.dias ? '' : `Has marcado ${dias.size} días; el plan tiene ${p.dias} sesiones.`;
    main.querySelector('#ok').onclick = async () => {
      if (dias.size !== p.dias) { avisar(`Marca ${p.dias} días`); return; }
      await cambiarAjustes({ plan: { id: sel, dias: [...dias], inicio: lunesDe(main.querySelector('#inicio').value || hoyISO()) } });
      avisar('Plan guardado'); location.hash = '#plan';
    };
    main.querySelector('#quitar')?.addEventListener('click', async () => {
      if (!(await confirmar('Se quita el plan. Las sesiones que hayas hecho se conservan.', 'Quitar plan'))) return;
      await cambiarAjustes({ plan: null }); location.hash = '#fisico';
    });
  };
  pintar();
}

// ---------- Detalle de una sesión ----------
export async function pantallaSesion(main, [n, id]) {
  const plan = estado.ajustes.plan;
  if (!plan) { location.hash = '#plan'; return; }
  const sem = sesionesDeSemana(plan, Number(n));
  const s = sem.sesiones.find(x => x.id === id);
  if (!s) { location.hash = '#plan'; return; }
  main.innerHTML = `
    <p><a href="#plan/${n}">‹ Semana ${n}</a></p>
    <h1>${esc(s.nombre)}</h1>
    <p class="sub">${mayus(fechaLarga(s.fecha))} · semana ${n}</p>
    <section class="tarjeta"><ol style="padding-left:1.2rem;margin:0">${s.items.map(it => {
      const { e, texto } = describirItem(it);
      return `<li style="margin:.5rem 0"><button class="btn-txt" data-ej="${e.id}" style="padding:0">${esc(e.nombre)}</button>
        <span class="estado">${TIPOS_EJ[e.tipo]}</span><br><span class="peq">${esc(texto || e.desc)}</span></li>`;
    }).join('')}</ol></section>
    <button class="btn principal ancho" id="empezar">Empezar sesión guiada</button>`;
  main.querySelectorAll('[data-ej]').forEach(b => b.onclick = () => verEjercicio(b.dataset.ej));
  main.querySelector('#empezar').onclick = () => { guiada = crearGuiada(plan, Number(n), s); location.hash = '#guiada'; };
}

// ---------- Biblioteca ----------
const filtroEj = { prueba: 'todas' };
export function pantallaEjercicios(main) {
  const vis = EJERCICIOS.filter(e => filtroEj.prueba === 'todas' || e.pruebas.includes(filtroEj.prueba));
  main.innerHTML = `
    <p><a href="#plan">‹ Plan</a></p>
    <h1>Ejercicios</h1>
    <p class="sub">${EJERCICIOS.length} ejercicios para preparar las cuatro pruebas.</p>
    <div class="chips" style="margin-bottom:.8rem">${[['todas', 'Todas'], ...PRUEBAS.map(p => [p.id, p.corto])].map(([k, v]) => `<button class="chip" data-p="${k}" aria-pressed="${filtroEj.prueba === k}">${esc(v)}</button>`).join('')}</div>
    ${Object.entries(TIPOS_EJ).map(([t, nombre]) => {
      const de = vis.filter(e => e.tipo === t);
      return de.length ? `<section class="tarjeta"><h2 style="margin-top:0">${nombre}</h2><ul class="lista">${de.map(e => `<li><a href="#" data-ej="${e.id}"><span class="espacio"><strong>${esc(e.nombre)}</strong><br><span class="peq">${esc(e.desc)}</span></span><span class="peq">${e.pruebas.map(p => esc(pruebaPorId(p).corto)).join(', ')}</span></a></li>`).join('')}</ul></section>` : '';
    }).join('')}`;
  main.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { filtroEj.prueba = b.dataset.p; pantallaEjercicios(main); });
  main.querySelectorAll('[data-ej]').forEach(a => a.onclick = e => { e.preventDefault(); verEjercicio(a.dataset.ej); });
}

function verEjercicio(id) {
  const e = ejercicioPorId(id);
  abrirDialogo(e.nombre, `
    <p class="peq">${TIPOS_EJ[e.tipo]} · ${e.pruebas.map(p => esc(pruebaPorId(p).nombre)).join(', ')}</p>
    <p>${esc(e.desc)}</p>
    <ol>${e.como.map(c => `<li>${esc(c)}</li>`).join('')}</ol>
    ${e.ojo ? `<div class="aviso-caja">${esc(e.ojo)}</div>` : ''}
    <button class="btn ancho" data-cerrar>Cerrar</button>`);
}

// ---------- Sesión guiada ----------
let guiada = null;   // { plan, semana, sesion, pasos[], i, inicio, hechos:Set }
let relojG = null;
export const hayGuiada = () => !!guiada;

function crearGuiada(plan, semana, s) {
  const pasos = [];
  for (const it of s.items) {
    const { e, texto } = describirItem(it);
    const total = it.series || it.reps || 1;
    const porSerie = it.series && it.reps ? `${it.reps} repeticiones` : it.seg ? `${it.seg} s` : it.dist ? `${it.dist} m` : it.min ? `${it.min} min` : '';
    for (let k = 1; k <= total; k++) {
      pasos.push({ tipo: e.tipo === 'test' ? 'test' : 'trabajo', ej: e, titulo: e.nombre, sub: total > 1 ? `${k} de ${total}${porSerie ? ` · ${porSerie}` : ''}` : (texto || e.desc), ritmo: ritmoTexto(it.ritmo), seg: it.seg && !it.reps ? it.seg : null });
      if (it.descanso && k < total) pasos.push({ tipo: 'descanso', seg: it.descanso, titulo: 'Descanso', sub: `Después: ${e.nombre} ${k + 1} de ${total}` });
    }
  }
  return { plan, semana, sesion: s, pasos, i: 0, inicio: Date.now(), hechos: new Set() };
}

function pitido() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.value = 0.15;
    o.start(); o.stop(ctx.currentTime + 0.25);
  } catch { /* sin audio */ }
  navigator.vibrate?.([200, 100, 200]);
}

export function pantallaGuiada(main) {
  if (!guiada) { location.replace('#plan'); return; }
  clearInterval(relojG);
  const g = guiada, p = g.pasos[g.i];
  if (!p) return terminarGuiada(main);
  const sig = g.pasos.slice(g.i + 1).find(x => x.tipo !== 'descanso');
  main.innerHTML = `
    <div class="fila entre"><button class="btn chico" id="salir">✕ Salir</button><strong>${esc(g.sesion.nombre)}</strong><span class="peq">${g.i + 1}/${g.pasos.length}</span></div>
    <div class="barra" style="margin:.6rem 0"><i style="width:${g.i / g.pasos.length * 100}%"></i></div>
    <section class="tarjeta" style="text-align:center;padding:1.5rem 1rem">
      <p class="peq">${p.tipo === 'descanso' ? 'Recupera' : esc(TIPOS_EJ[p.ej.tipo])}</p>
      <h1 style="font-size:1.6rem">${esc(p.titulo)}</h1>
      <p>${esc(p.sub)}</p>
      ${p.ritmo ? `<p><strong>${esc(p.ritmo)}</strong></p>` : ''}
      ${p.seg ? `<div class="cifra reloj" id="cuenta" style="font-size:3.5rem;margin:.5rem 0">${fmt(p.seg)}</div>` : ''}
      ${p.tipo !== 'descanso' && p.ej.como ? `<details style="text-align:left;margin-top:.6rem"><summary style="cursor:pointer">Cómo se hace</summary><ol>${p.ej.como.map(c => `<li>${esc(c)}</li>`).join('')}</ol>${p.ej.ojo ? `<div class="aviso-caja">${esc(p.ej.ojo)}</div>` : ''}</details>` : ''}
      ${p.tipo === 'test' ? `<button class="btn suave ancho" id="marca" style="margin-top:.8rem">Registrar marca de ${esc(pruebaPorId(p.ej.prueba).corto)}</button>` : ''}
    </section>
    <div class="fila entre">
      <button class="btn" id="ant" ${g.i === 0 ? 'disabled' : ''}>‹ Atrás</button>
      ${p.tipo === 'descanso' ? '<button class="btn principal" id="ok">Saltar descanso ›</button>'
        : p.seg ? '<button class="btn principal" id="go">Empezar</button>' : '<button class="btn principal" id="ok">Hecho ›</button>'}
    </div>
    ${sig ? `<p class="peq" style="margin-top:1rem">Siguiente: ${esc(sig.titulo)}</p>` : ''}
    <p class="peq">Mantén la pantalla encendida; sonará y vibrará al acabar cada tiempo.</p>`;

  const avanzar = hecho => { if (hecho) g.hechos.add(g.i); g.i++; pantallaGuiada(main); };
  const cuenta = (seg, alFinal) => {
    const fin = Date.now() + seg * 1000;
    const el = main.querySelector('#cuenta');
    relojG = setInterval(() => {
      const r = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
      if (el) el.textContent = fmt(r);
      if (r <= 0) { clearInterval(relojG); pitido(); alFinal(); }
    }, 250);
  };
  if (p.tipo === 'descanso') cuenta(p.seg, () => avanzar(true));
  main.querySelector('#go')?.addEventListener('click', e => { e.target.disabled = true; e.target.textContent = 'En marcha…'; cuenta(p.seg, () => avanzar(true)); });
  main.querySelector('#ok')?.addEventListener('click', () => avanzar(p.tipo !== 'descanso'));
  main.querySelector('#ant').onclick = () => { g.i = Math.max(0, g.i - 1); pantallaGuiada(main); };
  main.querySelector('#marca')?.addEventListener('click', () => registrarMarca(p.ej.prueba));
  main.querySelector('#salir').onclick = async () => {
    if (await confirmar('¿Salir de la sesión? Puedes guardarla como hecha hasta donde has llegado.', 'Guardar y salir')) terminarGuiada(main);
  };
}
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

async function terminarGuiada(main) {
  clearInterval(relojG);
  const g = guiada; guiada = null;
  const trabajo = g.pasos.filter(p => p.tipo !== 'descanso').length;
  const hechos = [...g.hechos].filter(i => g.pasos[i].tipo !== 'descanso').length;
  await db.guardar('entrenos', { fecha: hoyISO(), plan: g.plan.id, semana: g.semana, sesion: g.sesion.id, nombre: g.sesion.nombre, hechos, total: trabajo, duracion: Math.round((Date.now() - g.inicio) / 1000) });
  avisar(hechos === trabajo ? '¡Sesión completada!' : `Sesión guardada: ${hechos} de ${trabajo} pasos`);
  location.hash = `#plan/${g.semana}`;
}
