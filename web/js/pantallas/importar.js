// Importar un entreno del reloj (Huawei → Strava → archivo) y proponer marcas
import { db } from '../db.js';
import { esc, aISO, hoyISO, fechaCorta, avisar, minimaDe, estado, cuantos } from '../util.js';
import { pruebaPorId, formatearMarca, estadoMarca, mejorDe } from '../pruebas.js';
import { coma } from '../graficas.js';
import { leerArchivo, detectar } from '../reloj.js';
import { selectorEnlace, sesionesParaEnlazar, aplicarEnlace } from './historial.js';

const DEPORTE = { carrera: 'Carrera', natacion: 'Natación', otro: 'Actividad' };

export async function pantalla(main, params) {
  main.innerHTML = `
    <p class="volver"><a href="#fisico">‹ Físico</a></p>
    <h1>Importar del reloj</h1>
    <p class="sub">Carga el archivo de un entreno y la app busca tus 1.000 m o tus 50 m de piscina. No se guarda nada sin que lo confirmes.</p>
    <section class="tarjeta">
      <button class="btn principal" id="elegir">Elegir archivo (.fit, .tcx o .gpx)</button>
      <input type="file" id="archivo" accept=".fit,.tcx,.gpx,.gz,application/octet-stream,application/gpx+xml,application/vnd.garmin.tcx+xml" class="oculto">
      <div id="resultado" aria-live="polite"></div>
    </section>
    <section class="tarjeta">
      <h2 style="margin-top:0">Cómo sacar el archivo del reloj</h2>
      <ol>
        <li>Una sola vez: en <strong>Huawei Salud</strong> → Yo → Gestión de la privacidad → Uso compartido y autorización de datos → <strong>Strava</strong>. Solo se pasan los entrenos nuevos.</li>
        <li>Entrena con el reloj: para el 1.000 m usa «Carrera» (mejor si marcas la vuelta al pasar los 1.000 m); para la piscina, «Natación en piscina» con la longitud bien puesta.</li>
        <li>En <strong>strava.com</strong> (en el navegador; la app de Strava no deja descargar): abre la actividad → menú «…» → <strong>Exportar original</strong> (o «Exportar GPX»).</li>
        <li>Carga aquí el archivo descargado. En el móvil con la app instalada también puedes usar <strong>Compartir → Oposición PL</strong> desde la carpeta de descargas.</li>
      </ol>
      <p class="peq">El 60 m y el balón medicinal no se pueden medir con el reloj: regístralos a mano. El GPS puede fallar unos segundos en tramos cortos; la vuelta marcada a mano en el reloj es más fiable.</p>
    </section>`;
  const inp = main.querySelector('#archivo');
  main.querySelector('#elegir').onclick = () => inp.click();
  inp.onchange = () => inp.files[0] && procesar(main, inp.files[0]);

  if (params[0] === 'compartido') {
    const c = await caches.open('compartido');
    const r = await c.match('archivo');
    if (r) {
      const nombre = decodeURIComponent(r.headers.get('X-Nombre') || 'entreno.fit');
      const f = new File([await r.blob()], nombre);
      await c.delete('archivo');
      procesar(main, f);
    }
  }
}

async function procesar(main, archivo) {
  const res = main.querySelector('#resultado');
  res.innerHTML = '<p>Leyendo…</p>';
  let act, det;
  try { act = await leerArchivo(archivo); det = detectar(act); }
  // Los errores con texto propio (reloj.js) son «Error»; los del navegador, con un archivo roto o a medias, son de otras clases y en inglés
  catch (e) { res.innerHTML = `<div class="aviso-caja mal">No se ha podido leer «${esc(archivo.name)}»: ${e.constructor === Error ? esc(e.message) : 'el archivo está dañado o incompleto'}.</div>`; return; }

  const conFecha = act.inicio && !isNaN(act.inicio), fecha = conFecha ? aISO(act.inicio) : hoyISO();
  const dur = Math.round(det.duracion);
  const grupos = new Map();
  det.propuestas.forEach((p, i) => { if (!grupos.has(p.prueba)) grupos.set(p.prueba, []); grupos.get(p.prueba).push({ ...p, i }); });

  // ¿Ya se importó este mismo entreno?
  const repetido = (await db.todos('entrenos')).find(e => e.origen === 'reloj' && e.fecha === fecha && Math.abs((e.distancia || 0) - Math.round(det.distancia)) < 5 && Math.abs((e.duracion || 0) - dur) < 5);
  const prevista = sesionesParaEnlazar(fecha).prevista, esDelPlan = prevista && act.deporte !== 'otro';
  // Una marca que no mejora la mejor (un rodaje suave), de un entreno que ya estaba o de un deporte sin aclarar, no viene elegida
  const antes = (await db.todos('marcas')), mejor = Object.fromEntries([...grupos.keys()].map(id => [id, mejorDe(pruebaPorId(id), antes.filter(m => m.prueba === id).map(m => m.valor))]));
  const mejora = (id, v) => mejor[id] == null || (pruebaPorId(id).tipo === 'tiempo' ? v < mejor[id] : v > mejor[id]);
  const propuesta = (id, ops) => !repetido && !act.dudoso && mejora(id, ops[0].valor) ? ops[0].i : 'no';

  res.innerHTML = `
    <h2>${DEPORTE[act.deporte]} ${conFecha ? `del ${fechaCorta(fecha)}` : '<span class="peq">(el archivo no dice la fecha: se guardará con la de hoy)</span>'}</h2>
    <p class="peq">${esc(archivo.name)} · ${act.formato} · ${(det.distancia / 1000).toFixed(2).replace('.', ',')} km · ${Math.floor(dur / 60)} min ${dur % 60} s
      ${act.vueltas.length ? ` · ${cuantos(act.vueltas.length, 'vuelta')}` : ''}${act.largos.length ? ` · ${cuantos(act.largos.filter(l => l.activo !== false).length, 'largo')} de ${coma(act.piscina, 2)} m` : ''}</p>
    ${repetido ? `<div class="aviso-caja">Este entreno ya está en tu historial («${esc(repetido.nombre)}»). Si lo guardas otra vez saldrá repetido; las marcas puedes guardarlas igualmente.</div>` : ''}
    ${!det.propuestas.length ? `<div class="aviso-caja">${act.dudoso || act.deporte === 'carrera' ? 'No encuentro un tramo de 1.000 m en este entreno.' : act.deporte === 'otro' ? 'El archivo dice que no es carrera ni natación: no busco marcas en él.'
      : act.largos.length ? 'No encuentro 50 m seguidos en este entreno (en piscinas de 25 o 50 m).' : 'No encuentro 50 m de piscina: en natación hace falta el archivo original (.fit) con los largos.'}</div>` : `
      <p>Marcas encontradas: elige cuál guardar de cada prueba.${act.dudoso ? ' El archivo no aclara qué deporte es: guarda la marca solo si era una carrera.' : ''}</p>
      ${[...grupos].map(([id, ops]) => {
        const p = pruebaPorId(id), min = minimaDe(id), elegida = propuesta(id, ops);
        return `<fieldset style="border:var(--grosor) solid var(--borde);border-radius:var(--radio);margin:.6rem 0;padding:.6rem .8rem">
          <legend><strong>${esc(p.nombre)}</strong> · mínima ${formatearMarca(p, min)}</legend>
          ${ops.map(o => `<label class="fila" style="margin:.4rem 0;flex-wrap:nowrap;align-items:flex-start"><input type="radio" name="p-${id}" value="${o.i}" ${o.i === elegida ? 'checked' : ''}>
            <span><span class="sema ${estadoMarca(p, o.valor, min, estado.ajustes.margenSemaforo)}" aria-hidden="true" style="width:1.1rem;height:1.1rem;font-size:.7rem"></span> <strong>${formatearMarca(p, o.valor)}</strong><br><span class="peq">${esc(o.como)}</span></span></label>`).join('')}
          <label class="fila" style="margin:.4rem 0;flex-wrap:nowrap;align-items:flex-start"><input type="radio" name="p-${id}" value="no" ${elegida === 'no' ? 'checked' : ''}>
            <span>No guardar${!repetido && !mejora(id, ops[0].valor) ? `<br><span class="peq">Tu mejor marca es ${formatearMarca(p, mejor[id])}: esta no la mejora.</span>` : ''}</span></label>
        </fieldset>`;
      }).join('')}`}
    <fieldset style="border:var(--grosor) solid var(--borde);border-radius:var(--radio);margin:.6rem 0;padding:.6rem .8rem">
      <legend><strong>Historial de entrenos</strong></legend>
      <label class="fila" style="margin:.3rem 0;flex-wrap:nowrap"><input type="checkbox" id="al-historial" ${repetido ? '' : 'checked'}> <span>Guardar este entreno en el historial</span></label>
      <label class="campo"><span>Sesión del plan</span><select id="enlace">${selectorEnlace(fecha, esDelPlan ? prevista.valor : '')}</select></label>
      ${prevista ? `<p class="peq">Ese día tocaba «${esc(prevista.nombre)}»: ${esDelPlan ? 'queda marcada como hecha. Cámbialo si no corresponde.' : 'elígela si este entreno la sustituye.'}</p>` : ''}
    </fieldset>
    <button class="btn principal" id="guardar">Guardar</button>`;
  const sel = res.querySelector('#enlace');
  if (sel.options.length === 1) sel.disabled = true;

  res.querySelector('#guardar').addEventListener('click', async () => {
    const ids = [];
    for (const id of grupos.keys()) {
      const v = res.querySelector(`[name="p-${id}"]:checked`)?.value;
      if (!v || v === 'no') continue;
      const o = det.propuestas[Number(v)];
      ids.push(await db.guardar('marcas', { prueba: id, fecha, valor: o.valor, tipo: 'entreno', nota: `Importado del reloj (${act.formato})${o.fiable ? '' : ', tramo GPS'}` }));
    }
    const alHistorial = res.querySelector('#al-historial').checked;
    if (alHistorial) {
      const km = (det.distancia / 1000).toFixed(2).replace('.', ',');
      const entreno = aplicarEnlace({
        fecha, origen: 'reloj', deporte: act.deporte === 'natacion' ? 'natacion' : act.deporte === 'carrera' ? 'carrera' : 'otro',
        nombre: `${DEPORTE[act.deporte]} ${km} km`, distancia: Math.round(det.distancia) || undefined, duracion: dur || undefined,
        formato: act.formato, archivo: archivo.name, marcas: ids,
      }, sel.disabled ? '' : sel.value);
      entreno.nombre = `${DEPORTE[act.deporte]} ${km} km`;
      await db.guardar('entrenos', entreno);
    }
    const partes = [ids.length ? cuantos(ids.length, 'marca') : '', alHistorial ? 'el entreno' : ''].filter(Boolean);
    avisar(partes.length ? `Guardado: ${partes.join(' y ')}` : 'No se ha guardado nada');
    if (partes.length) location.hash = alHistorial ? '#historial' : '#fisico';
  });
}
