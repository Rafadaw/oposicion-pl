// Simulacro físico: las 4 pruebas del anexo V seguidas, con descansos, intentos y nulos, y resultado apto / no apto.
// Decreto 179/2021, anexo V, C): apto solo si se es apto en cada uno de los cuatro ejercicios.
// El decreto numera las pruebas 60 m, balón, 1.000 m y natación, pero no fija descansos: se eligen aquí.
import { db } from '../db.js';
import { esc, estado, minimaDe, hoyISO, fechaCorta, avisar, confirmar, preguntar } from '../util.js';
import { PRUEBAS, pruebaPorId, parsearMarca, marcaValida, formatearMarca, estadoMarca, mejorDe } from '../pruebas.js';
import { pitido } from './entreno.js';

const CLAVE = 'simulacroFisico';
// Intentos según el anexo V: 60 m, dos; el resto, uno y un segundo solo si el primero es nulo. Dos nulos eliminan.
const MAX_INTENTOS = { p60: 2, balon: 2, p1000: 2, nado: 2 };
const SEGUNDO_SOLO_SI_NULO = { p60: false, balon: true, p1000: true, nado: true };

let reloj = null;

const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; } };
const guardar = s => s ? localStorage.setItem(CLAVE, JSON.stringify(s)) : localStorage.removeItem(CLAVE);
export const simulacroEnCurso = () => leer();

// Estado de una prueba a partir de sus intentos: { valida, nulos, terminada, apto }
export function evaluarPrueba(id, intentos) {
  const p = pruebaPorId(id);
  const validos = intentos.filter(x => x !== 'nulo');
  const nulos = intentos.length - validos.length;
  const valida = mejorDe(p, validos);
  const eliminado = nulos >= 2;
  const terminada = eliminado || intentos.length >= MAX_INTENTOS[id] || (SEGUNDO_SOLO_SI_NULO[id] && validos.length >= 1);
  const apto = !eliminado && valida != null && estadoMarca(p, valida, minimaDe(id), 0) !== 'bad';
  return { valida, nulos, eliminado, terminada, apto };
}

const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export async function pantalla(main) {
  clearInterval(reloj);
  const s = leer();
  if (!s) return intro(main);
  if (s.fase === 'descanso') return descanso(main, s);
  if (s.fase === 'fin') return fin(main, s);
  return prueba(main, s);
}

function intro(main) {
  const a = estado.ajustes;
  const cfg = { descanso: 10, nadoAparte: false };
  const pintar = () => {
    main.innerHTML = `
      <p class="volver"><a href="#fisico">‹ Físico</a></p>
      <h1>Simulacro físico</h1>
      <p class="sub">Las cuatro pruebas seguidas, con sus intentos y nulos, como el día del examen. Al final sabrás si serías apto.</p>
      <section class="tarjeta">
        <ol>${PRUEBAS.map(p => `<li><strong>${esc(p.nombre)}</strong> · mínima ${formatearMarca(p, minimaDe(p.id))}${p.peso ? ` (balón de ${p.peso[a.sexo]})` : ''} · ${esc(p.intentos)}</li>`).join('')}</ol>
        <p class="peq">Orden en que las recoge el anexo V del Decreto 179/2021. Para ser apto hay que serlo en las cuatro; dos nulos en una prueba eliminan.</p>
      </section>
      <section class="tarjeta">
        <h2 style="margin-top:0">Descanso entre pruebas</h2>
        <div class="chips" role="group" aria-label="Descanso">${[3, 5, 10, 15, 20].map(m => `<button class="chip" data-d="${m}" aria-pressed="${cfg.descanso === m}">${m} min</button>`).join('')}</div>
        <p class="peq">El decreto no fija los descansos: depende del tribunal y de cuántos aspirantes haya. Pon algo parecido a lo que esperas.</p>
        <label class="fila" style="margin:.6rem 0 0;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="aparte" ${cfg.nadoAparte ? 'checked' : ''}> <span>La natación la haré otro día (en otra instalación). El simulacro quedará a medias y lo continúas en la piscina.</span></label>
      </section>
      <div class="aviso-caja">Calienta antes de empezar. Necesitas a alguien que cronometre o el cronómetro del reloj; aquí apuntas cada intento.</div>
      <button class="btn principal ancho" id="empezar" style="margin-top:1rem">Empezar simulacro</button>
      ${historialHtml()}`;
    main.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { cfg.descanso = Number(b.dataset.d); pintar(); });
    main.querySelector('#aparte').onchange = e => { cfg.nadoAparte = e.target.checked; };
    main.querySelector('#empezar').onclick = () => {
      guardar({ fase: 'prueba', i: 0, descanso: cfg.descanso, nadoAparte: cfg.nadoAparte, inicio: hoyISO(), intentos: PRUEBAS.map(() => []) });
      pantalla(main);
    };
    cargarHistorial(main);
  };
  pintar();
}

const historialHtml = () => '<div id="sim-hist"></div>';
async function cargarHistorial(main) {
  const sims = (await db.todos('entrenos')).filter(e => e.origen === 'simulacro').sort((a, b) => b.fecha.localeCompare(a.fecha));
  const el = main.querySelector('#sim-hist');
  if (!el || !sims.length) return;
  el.innerHTML = `<h2>Simulacros hechos</h2><ul class="lista">${sims.map(e => `<li class="fila entre"><span>${fechaCorta(e.fecha)} · ${e.resultados.map(r => { const p = pruebaPorId(r.prueba); return `${esc(p.corto)} ${r.valor != null ? formatearMarca(p, r.valor) : r.intentos?.length ? 'nulo' : 'sin hacer'}`; }).join(' · ')}</span>
    <span class="estado" style="font-weight:700;color:var(${e.apto ? '--bien' : '--mal'})">${e.apto ? 'APTO' : 'NO APTO'}</span></li>`).join('')}</ul>`;
}

function cabecera(s) {
  return `<div class="fila entre"><button class="btn chico" id="salir">✕ Salir</button><strong>Simulacro físico</strong><span class="peq">${Math.min(s.i + 1, 4)}/4</span></div>
    <div class="barra" style="margin:.6rem 0"><i style="width:${s.i / 4 * 100}%"></i></div>`;
}
function botonSalir(main) {
  main.querySelector('#salir').onclick = async () => {
    const s = leer();
    if (!s.intentos.some(x => x.length)) { clearInterval(reloj); guardar(null); location.hash = '#fisico'; return; }      // aún no hay nada apuntado
    const r = await preguntar('¿Salir del simulacro?', 'Puedes seguirlo luego, o terminarlo aquí: las pruebas sin hacer cuentan como no apto.',
      [['luego', 'Dejarlo a medias'], ['terminar', 'Terminarlo aquí'], ['descartar', 'Descartarlo']]);
    if (r === 'luego') location.hash = '#fisico';
    if (r === 'terminar') { clearInterval(reloj); s.fase = 'fin'; s.abandonado = true; guardar(s); pantalla(main); }
    if (r === 'descartar') {
      clearInterval(reloj); guardar(null); location.hash = '#fisico';
      avisar('Simulacro descartado', () => { guardar(s); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    }
  };
}

function prueba(main, s) {
  const p = PRUEBAS[s.i], ints = s.intentos[s.i];
  const ev = evaluarPrueba(p.id, ints);
  const min = minimaDe(p.id);
  const unidad = { seg: 'segundos, p. ej. 9,8', min: 'minutos y segundos, p. ej. 3:45 o 3,45', m: 'metros, p. ej. 6,10' }[p.formato];
  const ultimo = s.i === PRUEBAS.length - 1;
  main.innerHTML = `
    ${cabecera(s)}
    <section class="tarjeta">
      <p class="peq">Prueba ${s.i + 1} de 4 · ${esc(p.mide)}</p>
      <h1 style="margin-top:.2rem">${esc(p.nombre)}</h1>
      <p>Mínima: <strong>${formatearMarca(p, min)}</strong>${p.peso ? ` · balón de ${p.peso[estado.ajustes.sexo]}` : ''} · ${esc(p.intentos)}</p>
      <details><summary style="cursor:pointer">Normas y nulos</summary><ul>${p.reglas.map(r => `<li>${esc(r)}</li>`).join('')}</ul></details>
    </section>
    <section class="tarjeta">
      <h2 style="margin-top:0">Intentos</h2>
      ${ints.length ? `<ol>${ints.map(x => `<li>${x === 'nulo' ? '<strong>Nulo</strong>' : `<strong>${formatearMarca(p, x)}</strong> ${estadoMarca(p, x, min, 0) === 'bad' ? '· no llega' : '· pasa'}`}</li>`).join('')}</ol>` : '<p class="peq">Aún ninguno.</p>'}
      ${ev.terminada ? '' : `
        <label class="campo"><span>Intento ${ints.length + 1} (${unidad})</span><input class="grande" id="v" inputmode="decimal" autocomplete="off"></label>
        <div id="fb" aria-live="polite"></div>
        <div class="fila"><button class="btn principal" id="anotar">Anotar intento</button><button class="btn peligro" id="nulo">Nulo</button>
        ${ints.length ? '<button class="btn" id="deshacer">Deshacer último</button>' : ''}</div>`}
      ${ev.terminada ? `<div class="aviso-caja ${ev.apto ? 'bien' : 'mal'}" style="margin-top:.6rem"><strong>${ev.apto ? 'Apto' : 'No apto'}</strong> en ${esc(p.corto)}${ev.eliminado ? ': dos nulos eliminan.' : ev.valida != null ? ` con ${formatearMarca(p, ev.valida)}.` : '.'}
        ${ev.apto ? '' : ' En el examen quedarías eliminado; sigue si quieres para entrenar el resto.'}</div>
        <div class="fila entre" style="margin-top:.6rem"><button class="btn" id="deshacer">Deshacer último</button>
        <button class="btn principal" id="seguir">${ultimo ? 'Ver resultado' : 'Siguiente prueba ›'}</button></div>`
        : (p.id === 'p60' && ints.length === 1 && ints[0] !== 'nulo' ? '<p class="peq">Tienes un segundo intento; cuenta el mejor. Si no lo haces, pulsa «Terminar prueba».</p><button class="btn" id="terminar">Terminar prueba con este intento</button>' : '')}
    </section>`;
  botonSalir(main);
  const inp = main.querySelector('#v'), fb = main.querySelector('#fb');
  const anotar = x => { s.intentos[s.i].push(x); (s.fechas ||= [])[s.i] = hoyISO(); guardar(s); pantalla(main); };      // cada prueba, con su día
  if (inp) {
    setTimeout(() => inp.focus(), 50);
    inp.onkeydown = e => { if (e.key === 'Enter') main.querySelector('#anotar').click(); };
    main.querySelector('#anotar').onclick = () => {
      const v = parsearMarca(p, inp.value);
      if (!marcaValida(p, v)) { fb.innerHTML = `<div class="aviso-caja mal">Escribe una marca válida (${unidad}).</div>`; inp.focus(); return; }
      anotar(v);
    };
    main.querySelector('#nulo').onclick = () => anotar('nulo');
  }
  main.querySelector('#deshacer')?.addEventListener('click', () => { s.intentos[s.i].pop(); guardar(s); pantalla(main); });
  main.querySelector('#terminar')?.addEventListener('click', () => siguiente(main, s));
  main.querySelector('#seguir')?.addEventListener('click', () => siguiente(main, s));
}

function siguiente(main, s) {
  if (s.i >= PRUEBAS.length - 1) { s.fase = 'fin'; guardar(s); return pantalla(main); }
  s.i++;
  s.fase = 'descanso';
  s.finDescanso = Date.now() + s.descanso * 60000;
  guardar(s);
  pantalla(main);
}

function descanso(main, s) {
  const p = PRUEBAS[s.i];
  const aparte = s.nadoAparte && p.id === 'nado';
  main.innerHTML = `
    ${cabecera(s)}
    <section class="tarjeta" style="text-align:center;padding:1.5rem 1rem">
      ${aparte ? `<h1 style="font-size:1.4rem">Natación otro día</h1>
        <p>Has hecho las pruebas de pista. El simulacro queda guardado: cuando estés en la piscina, entra en <strong>Físico → Simulacro físico</strong> y continúa.</p>`
        : `<p class="peq">Recupera</p><div class="cifra reloj" id="cuenta" style="font-size:3.5rem;margin:.5rem 0">${fmt(Math.max(0, Math.ceil((s.finDescanso - Date.now()) / 1000)))}</div>`}
      <p>Siguiente: <strong>${esc(p.nombre)}</strong> · mínima ${formatearMarca(p, minimaDe(p.id))}</p>
    </section>
    <div class="fila entre"><a class="btn" href="#fisico">${aparte ? 'Volver a Físico' : 'Minimizar'}</a><button class="btn principal" id="ok">${aparte ? 'Estoy en la piscina: seguir' : 'Saltar descanso ›'}</button></div>
    ${aparte ? '' : '<p class="peq">Mantén la pantalla encendida; sonará y vibrará al acabar.</p>'}`;
  botonSalir(main);
  const vale = () => leer()?.finDescanso === s.finDescanso;      // no, si mientras se ha seguido en otra ventana, se ha descartado o se ha borrado todo
  const ir = () => {
    clearInterval(reloj);
    if (vale()) { s.fase = 'prueba'; delete s.finDescanso; guardar(s); if (!main.isConnected) avisar('Fin del descanso: toca la siguiente prueba del simulacro'); }
    if (main.isConnected) pantalla(main);
  };
  main.querySelector('#ok').onclick = ir;
  if (!aparte) {
    const el = main.querySelector('#cuenta');
    reloj = setInterval(() => {      // sigue aunque se minimice, para avisar al acabar
      const r = Math.max(0, Math.ceil((s.finDescanso - Date.now()) / 1000));
      el.textContent = fmt(r);
      if (r <= 0) { if (vale()) pitido(); ir(); }
    }, 250);
  }
}

async function fin(main, s) {
  const res = PRUEBAS.map((p, k) => ({ prueba: p.id, intentos: s.intentos[k], ...evaluarPrueba(p.id, s.intentos[k]) }));
  const apto = res.every(r => r.apto);
  main.innerHTML = `
    <p class="volver"><a href="#fisico">‹ Físico</a></p>
    <h1>Resultado del simulacro</h1>
    <section class="tarjeta" style="text-align:center">
      <div class="cifra" style="font-size:2.6rem;color:var(${apto ? '--bien' : '--mal'})">${apto ? 'APTO' : 'NO APTO'}</div>
      <p>${apto ? 'Has superado las cuatro pruebas.' : `No apto en ${res.filter(r => !r.apto).map(r => pruebaPorId(r.prueba).corto).join(', ')}.`}${s.abandonado ? ' Simulacro sin terminar.' : ''}</p>
    </section>
    <table class="tabla"><thead><tr><th>Prueba</th><th>Marca</th><th>Mínima</th><th></th></tr></thead><tbody>
      ${res.map(r => { const p = pruebaPorId(r.prueba), min = minimaDe(p.id), est = r.apto ? estadoMarca(p, r.valida, min, estado.ajustes.margenSemaforo) : 'bad';
        return `<tr><td>${esc(p.corto)}</td><td>${r.valida != null ? formatearMarca(p, r.valida) : r.intentos.length ? 'nulo' : 'sin hacer'}${r.nulos ? ` <span class="peq">(${r.nulos} nulo${r.nulos > 1 ? 's' : ''})</span>` : ''}</td><td>${formatearMarca(p, min)}</td><td><span class="sema ${est}" role="img" aria-label="${r.apto ? 'apto' : 'no apto'}"></span></td></tr>`; }).join('')}
    </tbody></table>
    <p class="peq">Al guardar, cada marca válida se añade a su prueba como «Test (como el examen)» y el simulacro aparece en el historial de entrenos.</p>
    <div class="fila entre"><button class="btn" id="descartar">Descartar</button>${s.abandonado ? '<button class="btn" id="retomar">Seguir con él</button>' : ''}<button class="btn principal" id="guardar">Guardar</button></div>`;
  main.querySelector('#retomar')?.addEventListener('click', () => { s.fase = s.finDescanso ? 'descanso' : 'prueba'; delete s.abandonado; guardar(s); window.scrollTo(0, 0); pantalla(main); });
  main.querySelector('#descartar').onclick = async () => {
    if (!await confirmar('¿Descartar este simulacro? No se guardará nada.', 'Descartar')) return;
    guardar(null); location.hash = '#fisico';
  };
  main.querySelector('#guardar').onclick = async () => {
    if (!leer()) { avisar('Ya lo has guardado o descartado en otra ventana de la app'); location.replace('#fisico'); return; }
    const deCada = PRUEBAS.map((p, k) => s.fechas?.[k] || s.inicio || hoyISO()), fecha = s.fechas?.filter(Boolean).sort().at(-1) || hoyISO();
    const marcas = [];
    for (const [k, r] of res.entries()) if (r.valida != null) marcas.push(await db.guardar('marcas', { prueba: r.prueba, fecha: deCada[k], valor: r.valida, tipo: 'test', nota: 'Simulacro físico' }));
    await db.guardar('entrenos', {
      fecha, origen: 'simulacro', deporte: 'otro', nombre: 'Simulacro físico', apto, abandonado: !!s.abandonado, descanso: s.descanso,
      resultados: res.map(r => ({ prueba: r.prueba, valor: r.valida, intentos: r.intentos, apto: r.apto })),
      marcas, nota: `${apto ? 'APTO' : 'NO APTO'}${s.inicio !== fecha ? ` · empezado el ${fechaCorta(s.inicio)}` : ''}`,
    });
    guardar(null);
    avisar(`Simulacro guardado: ${apto ? 'apto' : 'no apto'}`);
    location.hash = '#fisico';
  };
}
