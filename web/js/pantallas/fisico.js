// Bloque físico: «Mis pruebas» (marcas, récords, gráfica con la zona de apto y cuándo llegarás) y apuntar marcas
import { db } from '../db.js';
import { esc, estado, minimaDe, hoyISO, fechaCorta, fechaLarga, mayus, abrirDialogo, avisar, cambiarAjustes, sumarDias, diasHasta } from '../util.js';
import { PRUEBAS, pruebaPorId, parsearMarca, limitesDe, marcaValida, formatearMarca, estadoMarca, mejorDe, textoDiferencia, faltaPara } from '../pruebas.js';
import { marcasDe } from '../datos.js';
import { etiquetaSema } from './hoy.js';
import { ico } from '../iconos.js';
import { cabecera, pastilla, paso, enlazarPaso, fechaRapida, enlazarFecha, SIN_LLEGAR, segmento } from '../vista.js';
import { lienzo, rango as rangoY, marcasEje, rejillaY, ejeFechas, lineaH, polilinea, toque, marco, enlazarGraficas, tendenciaFechas, diaMes, diaMesLargo, dias } from '../graficas.js';

let ultimaVista = 'p60';
// «Mis pruebas» abre la última prueba que se miró; los chips de arriba cambian de prueba
export async function pruebas(main) { return detalle(main, [ultimaVista]); }

export async function detalle(main, [id]) {
  const p = pruebaPorId(id);
  if (!p) { location.replace('#fisico'); return; }
  ultimaVista = id;
  const a = estado.ajustes;
  const min = minimaDe(id), obj = a.objetivos[id];
  const todas = await marcasDe(id);
  const resumen = await Promise.all(PRUEBAS.map(async x => ({ p: x, ult: (await marcasDe(x.id)).at(-1) })));
  const periodo = main.dataset.periodo || 'todo';
  const desde = { '1m': sumarDias(hoyISO(), -30), '3m': sumarDias(hoyISO(), -91) }[periodo] || '';
  const marcas = todas.filter(m => m.fecha >= desde);
  const ult = todas.at(-1);
  const mejor = mejorDe(p, todas.map(m => m.valor));
  const mejorM = todas.find(m => m.valor === mejor);
  const falta = faltaPara(p, ult?.valor, min);
  const tend = tendenciaFechas(todas.map(m => ({ fecha: m.fecha, valor: m.valor })));
  // Hacia dónde vas: ni con marcas de hace más de tres semanas ni si están estables
  const hacia = tend && dias(ult.fecha, hoyISO()) <= 21 && !estable(tend, ult) ? tend : null;
  const g = marcas.length ? grafica(p, marcas, min, obj, hacia, falta) : null;

  main.innerHTML = `
    ${cabecera({ titulo: 'Mis pruebas', sub: `Mínimas de ${a.sexo === 'H' ? 'hombres' : 'mujeres'}: hay que ser apto en las cuatro`, volver: '#fisico', textoVolver: 'Volver a Físico', s: 'fisico',
      accion: pastilla({ id: 'reg', texto: 'Marca' }) })}
    <div class="chips" role="group" aria-label="Prueba" style="margin:0 0 .8rem">${resumen.map(({ p: x, ult: u }) => {
      const e = estadoMarca(x, u?.valor, minimaDe(x.id), a.margenSemaforo);
      return `<a class="chip" href="#prueba/${x.id}" aria-pressed="${x.id === id}" aria-label="${esc(x.nombre)}: ${etiquetaSema(e)}">${esc(x.corto)}</a>`;
    }).join('')}</div>
    <div class="datos3">
      <div class="dato"><span class="suave">Última${ult ? ` · ${diaMes(ult.fecha)}` : ''}</span><b>${ult ? formatearMarca(p, ult.valor) : '—'}</b></div>
      <div class="dato"><span class="suave">${ico('trofeo')} Mejor</span><b>${mejor != null ? formatearMarca(p, mejor) : '—'}</b></div>
      <div class="dato"><span class="suave">Mínima ${formatearMarca(p, min)}</span><b>${!ult ? '—' : falta ? `Faltan ${textoDiferencia(p, falta)}` : 'Apto ✓'}</b></div>
    </div>
    <section class="tarjeta">
      <div class="fila entre"><h2 style="margin:0">${esc(p.nombre)}</h2>
        <div class="chips" role="group" aria-label="Periodo">${[['1m', '1 mes'], ['3m', '3 meses'], ['todo', 'Todo']].map(([k, t]) =>
          `<button class="chip" data-periodo="${k}" aria-pressed="${k === periodo}">${t}</button>`).join('')}</div></div>
      ${g ? `<div class="grafica">${g.html}</div>
        <div class="leyenda"><span><i class="l-punto"></i>Test</span><span><i class="l-hueco"></i>Entreno</span><span><i class="l-cuadro" style="background:var(--men-bg);border:1px solid var(--men)"></i>Zona apto</span>${obj ? '<span><i class="l-cuadro" style="background:var(--lav)"></i>Objetivo</span>' : ''}${g.prev ? '<span><i class="l-prev"></i>Hacia dónde vas</span>' : ''}</div>`
        : `<p class="vacio">${todas.length ? 'No hay marcas en este periodo.' : 'Aún no has apuntado marcas de esta prueba.'}</p>`}
      <div class="aviso-caja lila con-ico idea-caja">${ico('bombilla')}<span>${esc(idea(p, todas, min, obj, tend))}</span></div>
      <div class="fila" style="margin-top:.6rem">
        <button class="btn principal" id="reg2">${ico('mas')} Apuntar marca</button>
        <button class="btn" id="obj">${obj ? `Objetivo: ${formatearMarca(p, obj)}` : 'Fijar objetivo'}</button>
      </div>
      ${mejorM ? `<p class="peq">Mejor marca: ${formatearMarca(p, mejor)} el ${fechaCorta(mejorM.fecha)}${mejorM.tipo === 'test' ? ' (test)' : ' (entreno)'}.${p.peso ? ` Balón de ${p.peso[a.sexo]}.` : ''}</p>` : ''}
    </section>
    <section class="tarjeta">
      <h2>Historial</h2>
      ${todas.length ? `<table class="tabla"><thead><tr><th>Fecha</th><th>Marca</th><th></th></tr></thead><tbody>
        ${[...todas].reverse().map(m => `<tr><td>${fechaCorta(m.fecha)}<br><span class="peq">${m.tipo === 'test' ? 'Test' : 'Entreno'}</span></td>
          <td><strong>${formatearMarca(p, m.valor)}</strong>${m.valor === mejor ? ` <span class="estado-mini good">Récord</span>` : ''}${m.nota ? `<br><span class="peq parte">${esc(m.nota)}</span>` : ''}</td>
          <td class="fin"><button class="btn-txt" data-editar="${m.id}" aria-label="Editar la marca del ${fechaCorta(m.fecha)}">Editar</button></td></tr>`).join('')}
        </tbody></table>` : '<p class="vacio">Sin marcas todavía.</p>'}
    </section>
    <section class="tarjeta">
      <h2>Ficha de la prueba</h2>
      <p><strong>Qué mide:</strong> ${esc(p.mide)}. <strong>Intentos:</strong> ${esc(p.intentos)}</p>
      <h3>Reglas del examen</h3><ul>${p.reglas.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
      <h3>Cómo entrenarla</h3><ul>${p.tecnica.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
      <p class="peq">Fuente: Decreto 179/2021, anexo V (DOGV núm. 9218, 18/11/2021).</p>
    </section>`;

  enlazarGraficas(main);
  main.querySelectorAll('[data-periodo]').forEach(b => b.onclick = () => { main.dataset.periodo = b.dataset.periodo; detalle(main, [id]); });
  main.querySelectorAll('#reg, #reg2').forEach(b => b.onclick = async () => { if (await registrarMarca(id)) detalle(main, [id]); });
  main.querySelector('#obj').onclick = async () => { if (await fijarObjetivo(p)) detalle(main, [id]); };
  main.querySelectorAll('[data-editar]').forEach(b => b.onclick = async () => {
    const m = todas.find(x => x.id === Number(b.dataset.editar));
    if (await registrarMarca(id, m)) detalle(main, [id]);
  });
}

const estable = (tend, ult) => Math.abs(tend.porSemana) < Math.abs(ult.valor) * 0.002;

// Una frase que resume hacia dónde vas: ritmo por semana y cuándo serás apto (si vas hacia la mínima)
function idea(p, todas, min, obj, tend) {
  const a = estado.ajustes, ult = todas.at(-1);
  if (!ult) return 'Apunta tu primera marca y aquí verás cómo evolucionas y cuándo serás apto.';
  const falta = faltaPara(p, ult.valor, min), vieja = dias(ult.fecha, hoyISO()) > 21;
  if (!tend || vieja) {
    return (falta ? `Te faltan ${textoDiferencia(p, falta)} para la mínima. ` : `Pasas la mínima por ${textoDiferencia(p, Math.abs(ult.valor - min))}. `)
      + (vieja ? `Tu última marca es del ${fechaCorta(ult.fecha)}: haz un test para saber cómo vas ahora.` : 'Con 3 marcas en al menos una semana verás a qué ritmo mejoras y cuándo serás apto.');
  }
  const mejora = p.tipo === 'tiempo' ? -tend.porSemana : tend.porSemana;   // positivo = va a mejor
  const cambio = textoDiferencia(p, tend.porSemana);
  const quieta = estable(tend, ult), ritmo = quieta ? 'Tus marcas están estables.'
    : mejora > 0 ? `${p.tipo === 'tiempo' ? 'Bajas' : 'Ganas'} unos ${cambio} por semana.`
    : `Tus últimas marcas van a peor (unos ${cambio} por semana).`;
  const examen = f => { const d = diasHasta(a.fechaExamen); return d != null && d >= 0 ? (f <= a.fechaExamen ? ', antes del examen' : ', después del examen') : ''; };
  if (falta) {
    const f = mejora > 0 && !quieta ? tend.fechaPara(min) : null;
    return f && dias(hoyISO(), f) <= 365 ? `${ritmo} A este ritmo serás apto hacia el ${diaMesLargo(f)}${examen(f)}.`
      : `${ritmo} Te faltan ${textoDiferencia(p, falta)} para la mínima.`;
  }
  const faltaObj = obj ? faltaPara(p, ult.valor, obj) : null;
  const fObj = faltaObj && mejora > 0 && !quieta ? tend.fechaPara(obj) : null;
  return `${ritmo} Ya pasas la mínima por ${textoDiferencia(p, Math.abs(ult.valor - min))}.`
    + (fObj && dias(hoyISO(), fObj) <= 365 ? ` Llegarías a tu objetivo (${formatearMarca(p, obj)}) hacia el ${diaMesLargo(fObj)}.` : '');
}

// Gráfica: más arriba = mejor (en las de tiempo, el eje va al revés). Zona verde = apto. Punteado: hacia dónde vas.
function grafica(p, marcas, min, obj, tend, falta) {
  const ult = marcas.at(-1);
  let desde = marcas[0].fecha, hasta = ult.fecha;
  if (desde === hasta) { desde = sumarDias(desde, -3); hasta = sumarDias(hasta, 3); }
  const span = Math.max(21, dias(desde, hasta));
  const fPrev = tend && falta ? tend.fechaPara(min) : null;
  // la previsión solo se dibuja si no aplasta demasiado la gráfica (hasta vez y media lo que ya se ve, o 75 días)
  const prev = fPrev && dias(ult.fecha, fPrev) <= Math.max(span * 1.5, 75) ? fPrev : null;
  if (prev) hasta = prev;
  const vals = marcas.map(m => m.valor).concat([min], obj ? [obj] : []);
  const [yMin, yMax] = rangoY(vals, { minimo: p.tipo === 'distancia' ? 0.15 : p.formato === 'min' ? 4 : 0.3 });
  const l = lienzo({ desde, hasta, yMin, yMax, invertir: p.tipo === 'tiempo', iz: p.formato === 'min' ? 54 : 50 });
  const etq = v => formatearMarca(p, v);
  const info = m => `${mayus(fechaLarga(m.fecha))}: ${etq(m.valor)} · ${m.tipo === 'test' ? 'test' : 'entreno'}${m.nota ? ' · ' + m.nota : ''}`;
  const yApto = l.Y(min);
  const html = marco(l, `${p.nombre}: ${marcas.length} marcas, la última ${etq(ult.valor)}`, `
    <rect class="g-zona" x="${l.x0}" y="${l.y0}" width="${l.x1 - l.x0}" height="${Math.max(0, yApto - l.y0).toFixed(1)}" rx="6"/>
    ${yApto - l.y0 > 40 ? `<text class="tx-zona" x="${l.x0 + 6}" y="${l.y0 + 16}">Zona apto</text>` : ''}
    ${rejillaY(l, marcasEje(yMin, yMax), etq)}
    ${ejeFechas(l, desde, hasta)}
    ${lineaH(l, min, 'g-min', `Mínima ${etq(min)}`, 'tx-min', true)}
    ${obj ? lineaH(l, obj, 'g-obj', `Objetivo ${etq(obj)}`, 'tx-obj') : ''}
    ${polilinea(marcas.map(m => [l.X(m.fecha), l.Y(m.valor)]), 'g-linea')}
    ${prev ? `${polilinea([[l.X(ult.fecha), l.Y(tend.valorEn(ult.fecha))], [l.X(prev), yApto]], 'g-prev')}
      <circle class="g-meta" cx="${l.X(prev).toFixed(1)}" cy="${yApto.toFixed(1)}" r="5"/>
      <text class="tx-fuerte" x="${l.X(prev).toFixed(1)}" y="${(yApto - 9).toFixed(1)}" text-anchor="end">≈ ${diaMes(prev)}</text>` : ''}
    ${marcas.map(m => m.tipo === 'test'
      ? `<circle class="g-punto" cx="${l.X(m.fecha).toFixed(1)}" cy="${l.Y(m.valor).toFixed(1)}" r="5.5"/>`
      : `<circle class="g-hueco" cx="${l.X(m.fecha).toFixed(1)}" cy="${l.Y(m.valor).toFixed(1)}" r="4.5"/>`).join('')}
    ${marcas.map(m => toque(l.X(m.fecha), l.Y(m.valor), info(m))).join('')}`,
    `Última: ${info(ult)}. Toca un punto para ver su marca.`);
  return { html, prev };
}

// ---------- Apuntar o corregir una marca: hoja que sube desde abajo ----------
// Número grande con − y + (empieza en tu última marca), Hoy / Ayer / fecha y Entreno / Test.
// Avisa al momento si es récord y lo que falta para la mínima. Devuelve el id guardado (true si se ha borrado; null si se cierra).
// como: con qué tipo se abre una marca nueva ('entreno' o 'test')
const SALTO = { seg: 0.1, m: 0.05, min: 1 };
const enCaja = (p, v) => formatearMarca(p, v).replace(/ (s|m)$/, '');
const UNIDAD = { seg: 's', m: 'm', min: '' };

export async function registrarMarca(idPrueba, existente, como = 'entreno') {
  const a = estado.ajustes;
  let sel = existente?.prueba || idPrueba || 'p60';
  let tipo = existente?.tipo || como;
  const todas = (await db.todos('marcas')).filter(m => m.id !== existente?.id).sort((x, y) => x.fecha.localeCompare(y.fecha) || x.id - y.id);
  const ultimaDe = id => todas.filter(m => m.prueba === id).at(-1);
  const inicial = id => existente && id === existente.prueba ? existente.valor : ultimaDe(id)?.valor ?? minimaDe(id);
  // La mejor que tenías, si esta la supera. Corregir solo la nota o la fecha de una marca no es un récord nuevo
  const mejoraA = (p, v) => {
    const antes = existente && existente.prueba === p.id && existente.valor === v ? null : mejorDe(p, todas.filter(m => m.prueba === p.id).map(m => m.valor));
    return antes != null && (p.tipo === 'tiempo' ? v < antes : v > antes) ? antes : null;
  };
  const cuerpo = `
    <div class="chips" role="group" aria-label="Prueba" style="margin:.5rem 0 .2rem">${PRUEBAS.map(p =>
      `<button type="button" class="chip" data-p="${p.id}" aria-pressed="${p.id === sel}">${esc(p.corto)}</button>`).join('')}</div>
    <div class="fila" style="gap:.4rem 1.2rem;align-items:flex-end">
      <div><span class="etiqueta">Fecha</span>${fechaRapida(existente?.fecha || hoyISO())}</div>
      <div><span class="etiqueta">Tipo</span>${segmento('t', [['entreno', 'Entreno'], ['test', 'Test']], tipo, 'Tipo de marca')}</div>
    </div>
    <div class="panel" style="margin-top:.9rem">
      ${paso({ id: 'v', texto: enCaja(pruebaPorId(sel), inicial(sel)), unidad: UNIDAD[pruebaPorId(sel).formato], etiqueta: 'Marca' })}
      <p class="panel-sub centrado" id="ayuda-v">Toca el número para escribirlo</p>
    </div>
    <div id="fb" aria-live="polite"></div>
    <label class="campo"><span>Nota (opcional)</span><input id="n" maxlength="120" placeholder="Pista, sin clavos, viento…" value="${esc(existente?.nota || '')}"></label>
    <div class="fila entre" style="margin-top:.6rem">
      ${existente ? '<button type="button" class="btn peligro" id="borrar">Borrar</button>' : '<span></span>'}
      <button type="button" class="btn principal" id="guardar">Guardar marca</button></div>`;

  return abrirDialogo(existente ? 'Corregir marca' : 'Apuntar marca', cuerpo, (el, cerrar) => {
    const fb = el.querySelector('#fb');
    const prueba = () => pruebaPorId(sel);
    const refrescar = () => {
      const p = prueba(), v = parsearMarca(p, inp.value), min = minimaDe(sel);
      el.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === sel));
      el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tipo));
      el.querySelector('.paso .valor > span[aria-hidden]').textContent = UNIDAD[p.formato];
      el.querySelector('#ayuda-v').textContent = `Toca el número para escribirlo${p.formato === 'min' ? ' (3,55 son 3 minutos y 55 segundos)' : ''} · mínima ${formatearMarca(p, min)}`;
      if (!inp.value.trim() || isNaN(v)) { fb.innerHTML = ''; return; }
      const mejorAntes = mejoraA(p, v), falta = faltaPara(p, v, min);
      fb.innerHTML = `${mejorAntes != null ? `<div class="aviso-caja bien con-ico">${ico('trofeo')}<span><strong>¡Nuevo récord!</strong> Mejora tu ${formatearMarca(p, mejorAntes)}.</span></div>` : ''}
        ${falta ? `<div class="aviso-caja mal">Te faltan ${textoDiferencia(p, falta)} para la mínima (${formatearMarca(p, min)}).</div>`
          : `<div class="aviso-caja ${estadoMarca(p, v, min, a.margenSemaforo) === 'good' ? 'bien' : ''}">Pasas la mínima por ${textoDiferencia(p, v - min)}.</div>`}`;
    };
    const inp = enlazarPaso(el, {
      leer: t => parsearMarca(prueba(), t), escribir: v => enCaja(prueba(), v),
      salto: () => SALTO[prueba().formato], min: () => limitesDe(prueba())[0], max: () => limitesDe(prueba())[1],
      inicial: () => inicial(sel), alCambiar: () => refrescar(),
    });
    const fecha = enlazarFecha(el);
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { sel = b.dataset.p; inp.value = enCaja(prueba(), inicial(sel)); refrescar(); });
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tipo = b.dataset.t; refrescar(); });
    inp.onkeydown = e => { if (e.key === 'Enter') el.querySelector('#guardar').click(); };
    refrescar();
    el.querySelector('#guardar').onclick = async () => {
      const p = prueba();
      const v = parsearMarca(p, inp.value);
      if (!marcaValida(p, v)) { fb.innerHTML = `<div class="aviso-caja mal">Escribe una marca válida (p. ej. ${enCaja(p, p.minima[a.sexo])}).</div>`; inp.focus(); return; }
      if (fecha() > hoyISO()) { fb.innerHTML = `<div class="aviso-caja mal">${SIN_LLEGAR}</div>`; return; }
      const esMejor = mejoraA(p, v) != null;
      const reg = { ...(existente || {}), prueba: sel, fecha: fecha(), valor: v, tipo, nota: el.querySelector('#n').value.trim() };
      const idGuardado = await db.guardar('marcas', reg);
      avisar(esMejor ? `¡Nuevo récord en ${p.corto}: ${formatearMarca(p, v)}!` : 'Marca guardada');
      cerrar(idGuardado ?? true);   // devuelve el id de la marca (para enlazarla con el entreno)
    };
    el.querySelector('#borrar')?.addEventListener('click', async () => {
      const copia = { ...existente };
      await db.borrar('marcas', existente.id);
      cerrar(true);
      avisar('Marca borrada', async () => { await db.guardar('marcas', copia); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    });
  }, { clase: 'hoja s-fisico' });
}

async function fijarObjetivo(p) {
  const a = estado.ajustes, actual = a.objetivos[p.id], min = minimaDe(p.id);
  return abrirDialogo('Objetivo de ' + p.corto, `
    <p class="peq">Pon una marca algo mejor que la mínima (${formatearMarca(p, min)}) para ir con margen el día del examen.</p>
    <label class="campo"><span>Objetivo</span><input class="grande" id="o" inputmode="decimal" value="${actual ? esc(formatearMarca(p, actual).replace(/ (s|m)$/, '')) : ''}"></label>
    <div id="fb" aria-live="polite"></div>
    <div class="fila entre">${actual ? '<button class="btn" id="quitar">Quitar objetivo</button>' : '<span></span>'}<button class="btn principal" id="ok">Guardar</button></div>`,
    (el, cerrar) => {
      el.querySelector('#o').onkeydown = e => { if (e.key === 'Enter') el.querySelector('#ok').click(); };
      el.querySelector('#ok').onclick = async () => {
        const v = parsearMarca(p, el.querySelector('#o').value);
        if (!marcaValida(p, v)) { el.querySelector('#fb').innerHTML = `<div class="aviso-caja mal">Escribe una marca válida (p. ej. ${enCaja(p, min)}).</div>`; el.querySelector('#o').focus(); return; }
        await cambiarAjustes(x => ({ objetivos: { ...x.objetivos, [p.id]: v } })); cerrar(true);
      };
      el.querySelector('#quitar')?.addEventListener('click', async () => {
        await cambiarAjustes(x => { const { [p.id]: fuera, ...objetivos } = x.objetivos; return { objetivos }; }); cerrar(true);
      });
    }, { clase: 'hoja s-fisico' });
}
