// Bloque físico: lista de pruebas, detalle con gráfica e historial, registro de marcas
import { db } from '../db.js';
import { esc, estado, minimaDe, hoyISO, fechaCorta, abrirDialogo, avisar, confirmar, cambiarAjustes, deISO } from '../util.js';
import { PRUEBAS, pruebaPorId, parsearMarca, formatearMarca, estadoMarca, mejorDe } from '../pruebas.js';
import { resumenPruebas, marcasDe } from '../datos.js';
import { etiquetaSema } from './hoy.js';
import { sesionDeHoy, semanaActual } from './entreno.js';
import { simulacroEnCurso } from './simfisico.js';

export async function lista(main) {
  const a = estado.ajustes;
  const resumen = await resumenPruebas();
  const hoySes = await sesionDeHoy();
  main.innerHTML = `
    <div class="fila entre"><h1>Pruebas físicas</h1><button class="btn principal" id="reg">+ Registrar marca</button></div>
    <p class="sub">Marcas mínimas de agente para ${a.sexo === 'H' ? 'hombres' : 'mujeres'} (Decreto 179/2021, anexo V). Hay que ser apto en las cuatro.</p>
    <section class="tarjeta">
      <div class="fila entre"><h2 style="margin:0">Plan de entrenamiento</h2>
        <span class="fila"><a class="btn chico" href="#ejercicios">Ejercicios</a><button class="btn chico" id="importar">Importar del reloj</button></span></div>
      ${a.plan ? `<p>Semana ${semanaActual(a.plan)}. ${hoySes ? `Hoy toca: <strong>${esc(hoySes.nombre)}</strong>${hoySes.hecha ? ' ✓ hecha' : ''}` : 'Hoy no hay sesión.'}</p>
        <div class="fila">${hoySes && !hoySes.hecha ? `<a class="btn principal" href="#sesion/${hoySes.semana}/${hoySes.id}">Ver la sesión de hoy</a>` : ''}<a class="btn" href="#plan">Ver el plan</a></div>`
        : `<p class="peq">Elige un plan semanal y la app te guía en cada sesión: series, descansos con cuenta atrás y tests.</p><a class="btn principal" href="#plan">Elegir plan</a>`}
    </section>
    <section class="tarjeta">
      <div class="fila entre"><span><h2 style="margin:0">Simulacro físico</h2><span class="peq">Las cuatro pruebas seguidas, como el día del examen: apto o no apto.</span></span>
        <a class="btn ${simulacroEnCurso() ? 'principal' : ''}" href="#simulacro-fisico">${simulacroEnCurso() ? 'Continuar simulacro' : 'Hacer simulacro'}</a></div>
    </section>
    <div class="rejilla">${resumen.map(r => {
      const min = minimaDe(r.prueba.id), v = r.ultima?.valor;
      const est = estadoMarca(r.prueba, v, min, a.margenSemaforo);
      return `<a class="tarjeta" href="#prueba/${r.prueba.id}" style="text-decoration:none;color:inherit;display:block">
        <div class="fila"><span class="sema ${est}" role="img" aria-label="${etiquetaSema(est)}"></span><h2 style="margin:0">${esc(r.prueba.nombre)}</h2></div>
        <p class="peq">Mínima: <strong>${formatearMarca(r.prueba, min)}</strong>${r.prueba.peso ? ` · balón de ${r.prueba.peso[a.sexo]}` : ''}</p>
        <div class="fila entre"><span>Última: <strong>${v != null ? formatearMarca(r.prueba, v) : '—'}</strong></span>
          <span>Mejor: <strong>${r.mejor != null ? formatearMarca(r.prueba, r.mejor) : '—'}</strong></span></div>
        ${r.marcas.length > 1 ? `<div class="grafica" aria-hidden="true">${grafica(r.prueba, r.marcas, min, a.objetivos[r.prueba.id], true)}</div>` : ''}
      </a>`;
    }).join('')}</div>`;
  main.querySelector('#reg').onclick = async () => { if (await registrarMarca()) lista(main); };
  main.querySelector('#importar').onclick = () => { location.hash = '#importar'; };
}

export async function detalle(main, [id]) {
  const p = pruebaPorId(id);
  if (!p) { location.hash = '#fisico'; return; }
  const a = estado.ajustes;
  const min = minimaDe(id), obj = a.objetivos[id];
  const todas = await marcasDe(id);
  const desdeSel = main.dataset.periodo || 'todo';
  const desde = { '1m': 30, '3m': 91 }[desdeSel];
  const limite = desde ? new Date(Date.now() - desde * 86400000) : null;
  const marcas = limite ? todas.filter(m => deISO(m.fecha) >= limite) : todas;
  const valores = todas.map(m => m.valor);
  const mejor = mejorDe(p, valores);
  const ult5 = valores.slice(-5);
  const media5 = ult5.length ? ult5.reduce((s, v) => s + v, 0) / ult5.length : null;
  const est = estadoMarca(p, todas.at(-1)?.valor, min, a.margenSemaforo);

  main.innerHTML = `
    <p><a href="#fisico">‹ Pruebas físicas</a></p>
    <div class="fila"><span class="sema ${est}" role="img" aria-label="${etiquetaSema(est)}"></span><h1 style="margin:0">${esc(p.nombre)}</h1></div>
    <p class="sub">Mínima ${formatearMarca(p, min)}${obj ? ` · objetivo ${formatearMarca(p, obj)}` : ''}${p.peso ? ` · balón de ${p.peso[a.sexo]}` : ''}</p>
    <section class="tarjeta">
      <div class="fila entre"><h2 style="margin:0">Evolución</h2>
        <div class="chips" role="group" aria-label="Periodo">${[['1m', '1 mes'], ['3m', '3 meses'], ['todo', 'Todo']].map(([k, t]) =>
          `<button class="chip" data-periodo="${k}" aria-pressed="${k === desdeSel}">${t}</button>`).join('')}</div></div>
      ${marcas.length ? `<div class="grafica">${grafica(p, marcas, min, obj, false)}</div>
        <p class="peq">${p.tipo === 'tiempo' ? 'Más arriba = más rápido.' : 'Más arriba = más lejos.'} Línea roja: mínima. Línea verde: tu objetivo.</p>`
        : '<p class="vacio">Aún no hay marcas en este periodo.</p>'}
      <div class="fila" style="gap:1.5rem">
        <div><div class="peq">Mejor</div><div class="cifra">${mejor != null ? formatearMarca(p, mejor) : '—'}</div></div>
        <div><div class="peq">Media de las 5 últimas</div><div class="cifra">${media5 != null ? formatearMarca(p, media5) : '—'}</div></div>
        <div><div class="peq">Tendencia</div><div class="cifra">${tendencia(p, valores)}</div></div>
      </div>
      <div class="fila" style="margin-top:.8rem">
        <button class="btn principal" id="reg">+ Registrar marca</button>
        <button class="btn" id="obj">${obj ? 'Cambiar objetivo' : 'Fijar objetivo'}</button>
      </div>
    </section>
    <section class="tarjeta">
      <h2>Historial</h2>
      ${todas.length ? `<table class="tabla"><thead><tr><th>Fecha</th><th>Marca</th><th>Tipo</th><th>Nota</th><th></th></tr></thead><tbody>
        ${[...todas].reverse().map(m => `<tr><td>${fechaCorta(m.fecha)}</td><td><strong>${formatearMarca(p, m.valor)}</strong></td>
          <td>${m.tipo === 'test' ? 'Test' : 'Entreno'}</td><td class="peq">${esc(m.nota || '')}</td>
          <td><button class="btn-txt" data-editar="${m.id}" aria-label="Editar">Editar</button></td></tr>`).join('')}
        </tbody></table>` : '<p class="vacio">Sin marcas todavía.</p>'}
    </section>
    <section class="tarjeta">
      <h2>Ficha de la prueba</h2>
      <p><strong>Qué mide:</strong> ${esc(p.mide)}. <strong>Intentos:</strong> ${esc(p.intentos)}</p>
      <h3>Reglas del examen</h3><ul>${p.reglas.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
      <h3>Cómo entrenarla</h3><ul>${p.tecnica.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
      <p class="peq">Fuente: Decreto 179/2021, anexo V (DOGV núm. 9218, 18/11/2021).</p>
    </section>`;

  main.querySelectorAll('[data-periodo]').forEach(b => b.onclick = () => { main.dataset.periodo = b.dataset.periodo; detalle(main, [id]); });
  main.querySelector('#reg').onclick = async () => { if (await registrarMarca(id)) detalle(main, [id]); };
  main.querySelector('#obj').onclick = async () => { if (await fijarObjetivo(p)) detalle(main, [id]); };
  main.querySelectorAll('[data-editar]').forEach(b => b.onclick = async () => {
    const m = todas.find(x => x.id === Number(b.dataset.editar));
    if (await registrarMarca(id, m)) detalle(main, [id]);
  });
}

function tendencia(p, valores) {
  if (valores.length < 4) return '—';
  const n = Math.min(5, Math.floor(valores.length / 2));
  const media = arr => arr.reduce((s, v) => s + v, 0) / arr.length;
  const antes = media(valores.slice(-2 * n, -n)), ahora = media(valores.slice(-n));
  const mejora = p.tipo === 'tiempo' ? antes - ahora : ahora - antes;
  if (Math.abs(mejora) / antes < 0.005) return '= estable';
  return mejora > 0 ? '↑ mejora' : '↓ empeora';
}

// Gráfica SVG: x por fecha, y con "mejor" arriba
export function grafica(p, marcas, min, obj, mini) {
  const W = 600, H = mini ? 90 : 230, iz = mini ? 6 : 46, de = 10, ar = 12, ab = mini ? 8 : 26;
  const vals = marcas.map(m => m.valor).concat([min], obj ? [obj] : []);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = (hi - lo) * 0.12 || hi * 0.05 || 1; lo -= pad; hi += pad;
  const tiempos = marcas.map(m => deISO(m.fecha).getTime());
  const t0 = Math.min(...tiempos), t1 = Math.max(...tiempos);
  const X = (m, i) => t1 > t0 ? iz + (deISO(m.fecha).getTime() - t0) / (t1 - t0) * (W - iz - de) : iz + (marcas.length > 1 ? i / (marcas.length - 1) : .5) * (W - iz - de);
  // para tiempos, el valor menor va arriba
  const Y = v => p.tipo === 'tiempo' ? ar + (v - lo) / (hi - lo) * (H - ar - ab) : ar + (hi - v) / (hi - lo) * (H - ar - ab);
  const pts = marcas.map((m, i) => `${X(m, i).toFixed(1)},${Y(m.valor).toFixed(1)}`).join(' ');
  const etq = v => esc(formatearMarca(p, v));
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución de ${esc(p.nombre)}">
    <line class="eje" x1="${iz}" x2="${W - de}" y1="${H - ab}" y2="${H - ab}"/>
    <line class="min" x1="${iz}" x2="${W - de}" y1="${Y(min)}" y2="${Y(min)}"/>
    ${obj ? `<line class="obj" x1="${iz}" x2="${W - de}" y1="${Y(obj)}" y2="${Y(obj)}"/>` : ''}
    ${mini ? '' : `<text x="${iz - 6}" y="${Y(min) + 4}" text-anchor="end">${etq(min)}</text>
      ${obj ? `<text x="${iz - 6}" y="${Y(obj) + 4}" text-anchor="end">${etq(obj)}</text>` : ''}
      <text x="${iz}" y="${H - 6}">${fechaCorta(marcas[0].fecha)}</text>
      ${marcas.length > 1 ? `<text x="${W - de}" y="${H - 6}" text-anchor="end">${fechaCorta(marcas.at(-1).fecha)}</text>` : ''}`}
    <polyline class="linea" points="${pts}"/>
    ${marcas.map((m, i) => `<circle class="punto" cx="${X(m, i).toFixed(1)}" cy="${Y(m.valor).toFixed(1)}" r="${mini ? 2.5 : 4}"><title>${fechaCorta(m.fecha)}: ${etq(m.valor)}</title></circle>`).join('')}
  </svg>`;
}

// Diálogo de registrar o editar una marca. Devuelve true si se ha guardado o borrado.
export async function registrarMarca(idPrueba, existente) {
  const a = estado.ajustes;
  let sel = existente?.prueba || idPrueba || 'p60';
  let tipo = existente?.tipo || 'entreno';
  const ejemplo = { seg: 'p. ej. 10,3', min: "p. ej. 3:55", m: 'p. ej. 6,40' };
  const unidad = { seg: 'segundos', min: 'minutos:segundos', m: 'metros' };
  const cuerpo = `
    <span class="peq">Prueba</span>
    <div class="chips" role="group" aria-label="Prueba" style="margin:.3rem 0 .6rem">${PRUEBAS.map(p =>
      `<button type="button" class="chip" data-p="${p.id}" aria-pressed="${p.id === sel}">${esc(p.corto)}</button>`).join('')}</div>
    <label class="campo"><span>Fecha</span><input type="date" id="f" value="${existente?.fecha || hoyISO()}" max="${hoyISO()}"></label>
    <label class="campo"><span id="u">Marca</span><input class="grande" id="v" inputmode="decimal" autocomplete="off"
      value="${existente ? esc(formatearMarca(pruebaPorId(sel), existente.valor).replace(/ (s|m)$/, '')) : ''}"></label>
    <span class="peq">Tipo</span>
    <div class="chips" role="group" aria-label="Tipo" style="margin:.3rem 0 .6rem">
      <button type="button" class="chip" data-t="entreno" aria-pressed="${tipo === 'entreno'}">Entreno</button>
      <button type="button" class="chip" data-t="test" aria-pressed="${tipo === 'test'}">Test (como el examen)</button></div>
    <label class="campo"><span>Nota (opcional)</span><input id="n" maxlength="120" placeholder="Pista, sin clavos, viento…" value="${esc(existente?.nota || '')}"></label>
    <div id="fb" aria-live="polite"></div>
    <div class="fila entre" style="margin-top:.8rem">
      ${existente ? '<button type="button" class="btn peligro" id="borrar">Borrar</button>' : '<span></span>'}
      <button type="button" class="btn principal" id="guardar">Guardar</button></div>`;

  return abrirDialogo(existente ? 'Editar marca' : 'Registrar marca', cuerpo, (el, cerrar) => {
    const inp = el.querySelector('#v'), fb = el.querySelector('#fb');
    const refrescar = () => {
      const p = pruebaPorId(sel);
      el.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === sel));
      el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tipo));
      el.querySelector('#u').textContent = `Marca (${unidad[p.formato]})`;
      inp.placeholder = ejemplo[p.formato];
      const v = parsearMarca(p, inp.value), min = minimaDe(sel);
      if (!inp.value.trim() || isNaN(v)) { fb.innerHTML = ''; return; }
      const dif = Math.abs(v - min);
      const est = estadoMarca(p, v, min, a.margenSemaforo);
      const txtDif = p.tipo === 'distancia' ? dif.toFixed(2).replace('.', ',') + ' m' : formatearMarca({ ...p, formato: p.formato === 'min' && dif >= 60 ? 'min' : 'seg' }, dif);
      fb.innerHTML = est === 'bad'
        ? `<div class="aviso-caja mal">Te faltan ${txtDif} para la mínima (${formatearMarca(p, min)}).</div>`
        : `<div class="aviso-caja ${est === 'good' ? 'bien' : ''}">Pasas la mínima por ${txtDif}.</div>`;
    };
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { sel = b.dataset.p; refrescar(); inp.focus(); });
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tipo = b.dataset.t; refrescar(); });
    inp.oninput = refrescar;
    inp.onkeydown = e => { if (e.key === 'Enter') el.querySelector('#guardar').click(); };
    refrescar();
    setTimeout(() => inp.focus(), 50);
    el.querySelector('#guardar').onclick = async () => {
      const p = pruebaPorId(sel);
      const v = parsearMarca(p, inp.value);
      const lim = p.tipo === 'distancia' ? [1, 30] : p.formato === 'min' ? [120, 900] : [4, 300];
      if (isNaN(v) || v < lim[0] || v > lim[1]) { fb.innerHTML = `<div class="aviso-caja mal">Escribe una marca válida (${ejemplo[p.formato]}).</div>`; inp.focus(); return; }
      const anteriores = (await marcasDe(sel)).filter(m => m.id !== existente?.id).map(m => m.valor);
      const mejorAntes = mejorDe(p, anteriores);
      const reg = { ...(existente || {}), prueba: sel, fecha: el.querySelector('#f').value || hoyISO(), valor: v, tipo, nota: el.querySelector('#n').value.trim() };
      const idGuardado = await db.guardar('marcas', reg);
      const esMejor = mejorAntes == null || (p.tipo === 'tiempo' ? v < mejorAntes : v > mejorAntes);
      avisar(esMejor && anteriores.length ? `¡Mejor marca en ${p.corto}: ${formatearMarca(p, v)}!` : 'Marca guardada');
      cerrar(idGuardado ?? true);   // devuelve el id de la marca (para enlazarla con el entreno)
    };
    el.querySelector('#borrar')?.addEventListener('click', async () => {
      const copia = { ...existente };
      await db.borrar('marcas', existente.id);
      cerrar(true);
      avisar('Marca borrada', async () => { await db.guardar('marcas', copia); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    });
  });
}

async function fijarObjetivo(p) {
  const a = estado.ajustes, actual = a.objetivos[p.id], min = minimaDe(p.id);
  return abrirDialogo('Objetivo de ' + p.corto, `
    <p class="peq">Pon una marca algo mejor que la mínima (${formatearMarca(p, min)}) para ir con margen el día del examen.</p>
    <label class="campo"><span>Objetivo</span><input class="grande" id="o" inputmode="decimal" value="${actual ? esc(formatearMarca(p, actual).replace(/ (s|m)$/, '')) : ''}"></label>
    <div class="fila entre"><button class="btn" id="quitar">Quitar objetivo</button><button class="btn principal" id="ok">Guardar</button></div>`,
    (el, cerrar) => {
      el.querySelector('#ok').onclick = async () => {
        const v = parsearMarca(p, el.querySelector('#o').value);
        if (isNaN(v)) return;
        await cambiarAjustes({ objetivos: { ...a.objetivos, [p.id]: v } }); cerrar(true);
      };
      el.querySelector('#quitar').onclick = async () => {
        const o = { ...a.objetivos }; delete o[p.id];
        await cambiarAjustes({ objetivos: o }); cerrar(true);
      };
    });
}
