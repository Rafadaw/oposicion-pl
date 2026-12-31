// Asistente de estudio: reparte los temas en el calendario hasta la fecha del examen
import { db } from '../db.js';
import { esc, estado, cambiarAjustes, hoyISO, deISO, sumarDias, fechaCorta, diasHasta, faltan, avisar, confirmar, cuantos } from '../util.js';
import { temasConDatos } from '../datos.js';
import { coma } from '../graficas.js';

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function configInicial(desde) {
  const a = estado.ajustes;
  return {
    dias: [1, 2, 3, 4, 5], minutos: Math.round((a.horasSemana || 10) * 60 / 5 / 15) * 15 || 90,
    reservaSemanas: 2, incluirDominados: false, saltarVistos: true, repasosEspaciados: false, segundaVuelta: true,
    ...(a.asistente || {}), desde,
  };
}

// Devuelve la lista de bloques propuestos y un resumen. vistos: los temas ya estudiados, que solo salen en la segunda vuelta
export function generar(cfg, temas, fechaExamen, vistos = new Set()) {
  const fin = sumarDias(fechaExamen, -1);
  const finEstudio = sumarDias(fechaExamen, -cfg.reservaSemanas * 7 - 1);
  const dias = new Set(cfg.dias);
  const diasEstudio = [], diasReserva = [];
  for (let f = cfg.desde; f <= fin; f = sumarDias(f, 1)) {
    if (!dias.has(deISO(f).getDay())) continue;
    (f <= finEstudio ? diasEstudio : diasReserva).push(f);
  }
  const lista = temas.filter(t => cfg.incluirDominados || t.estado !== 'dominado');
  const nuevos = cfg.saltarVistos === false ? lista : lista.filter(t => !vistos.has(t.n));
  const bloques = [];
  if (!(cfg.segundaVuelta ? lista : nuevos).length || !diasEstudio.length) return { bloques, diasEstudio, diasReserva, lista, nuevos, finPrimera: null };

  // Peso de cada tema según la extensión de su enunciado oficial (más epígrafes = más estudio)
  const media = lista.reduce((s, t) => s + t.titulo.length, 0) / lista.length;
  const peso = t => Math.min(1.6, Math.max(0.7, t.titulo.length / media));
  const suma = temas => temas.reduce((s, t) => s + peso(t), 0);

  // La primera vuelta se lleva el 65 % de los días, o menos si ya hay temas vistos
  const p1 = 0.65 * suma(nuevos) / suma(lista), p2 = cfg.segundaVuelta ? 0.35 : 0;
  const nPrimera = nuevos.length ? Math.max(1, Math.round(diasEstudio.length * p1 / (p1 + p2))) : 0;

  // Reparte "slots" (un día entero = 1) entre los temas en proporción a su peso
  const repartir = (diasDisp, de, tipo, nota) => {
    const n = diasDisp.length, k = de.length;
    if (!n || !k) return;
    const pesos = de.map(t => (tipo === 'estudio' ? peso(t) : 1));
    const total = pesos.reduce((s, p) => s + p, 0);
    // Grano: medio día si caben, si no la fracción que haga falta (nunca trozos sueltos de 15 min)
    const g = n * 2 >= k ? 0.5 : 1 / Math.ceil(k / n);
    const limites = [0];
    let acum = 0;
    pesos.forEach((p, i) => {
      acum += p;
      let b = Math.round(acum / total * n / g) * g;
      b = Math.max(b, limites[i] + g);              // cada tema, al menos un grano
      b = Math.min(b, n - (k - 1 - i) * g);         // deja sitio a los que faltan
      limites.push(i === k - 1 ? n : b);
    });
    de.forEach((t, i) => {
      const ini = limites[i], finT = limites[i + 1];
      for (let d = Math.floor(ini + 1e-9); d < Math.ceil(finT - 1e-9); d++) {
        const ocupa = Math.min(finT, d + 1) - Math.max(ini, d);
        if (ocupa <= 1e-9) continue;
        bloques.push({ tipo, fecha: diasDisp[Math.min(d, n - 1)], tema: t.n, minutos: Math.max(15, Math.round(cfg.minutos * ocupa / 5) * 5), nota, hecho: false, origen: 'asistente' });
      }
    });
  };
  repartir(diasEstudio.slice(0, nPrimera), nuevos, 'estudio', '');
  if (cfg.segundaVuelta) repartir(diasEstudio.slice(nPrimera), lista, 'repaso', 'Segunda vuelta');

  if (cfg.repasosEspaciados) {
    const vistoEl = new Map();
    bloques.filter(b => b.tipo === 'estudio').forEach(b => { if (!vistoEl.has(b.tema) || b.fecha > vistoEl.get(b.tema)) vistoEl.set(b.tema, b.fecha); });
    for (const [tema, f] of vistoEl) for (const n of [1, 7, 30]) {
      let fr = sumarDias(f, n);
      while (!dias.has(deISO(fr).getDay())) fr = sumarDias(fr, 1);      // en los días de estudio elegidos
      if (fr <= fin) bloques.push({ tipo: 'repaso', fecha: fr, tema, minutos: 20, nota: `Repaso a ${cuantos(n, 'día')}`, hecho: false, origen: 'asistente' });
    }
  }
  diasReserva.forEach((f, i) => bloques.push({ tipo: 'repaso', fecha: f, tema: null, minutos: cfg.minutos,
    nota: i % 2 === 0 ? 'Simulacro oficial (50 + 10 de reserva, 60 min) y repaso de falladas' : 'Repaso general de los temas con peor acierto', hecho: false, origen: 'asistente' }));

  bloques.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.tema || 99) - (b.tema || 99));
  const ultimaPrimera = bloques.filter(b => b.tipo === 'estudio').at(-1)?.fecha || null;
  return { bloques, diasEstudio, diasReserva, lista, nuevos, finPrimera: ultimaPrimera };
}

// El día con más minutos de una lista de bloques
function masCargado(bloques) {
  const dias = new Map();
  for (const b of bloques) {
    const d = dias.get(b.fecha) || { fecha: b.fecha, min: 0, temas: new Set() };
    d.min += b.minutos; if (b.tema) d.temas.add(b.tema);
    dias.set(b.fecha, d);
  }
  return [...dias.values()].sort((a, b) => b.min - a.min || a.fecha.localeCompare(b.fecha))[0];
}

export async function pantalla(main) {
  const hoy = hoyISO(), examen = estado.ajustes.fechaExamen, quedan = diasHasta(examen);
  const enCalendario = await db.todos('bloques'), propuestos = enCalendario.filter(b => b.origen === 'asistente' && !b.hecho);
  const botonQuitar = propuestos.length ? '<button class="btn peligro" id="quitar">Quitar la propuesta del calendario</button>' : '';
  const enlazarQuitar = () => main.querySelector('#quitar')?.addEventListener('click', async () => {
    if (!(await confirmar(`Se quitarán ${cuantos(propuestos.length, 'bloque')} de la propuesta que aún no están hechos. Los hechos, los tuyos y los que hayas cambiado a mano se quedan.`, 'Quitar'))) return;
    for (const b of propuestos) await db.borrar('bloques', b.id);
    avisar('Propuesta quitada', async () => { await db.guardarVarios('bloques', propuestos); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    if (main.isConnected) location.hash = '#calendario';      // si mientras tanto te has ido a otra pantalla, no te mueve de ella
  });
  if (quedan == null || quedan < 7) {
    main.innerHTML = `<p class="volver"><a href="#agenda">‹ Agenda</a></p><h1>Asistente de estudio</h1>
      <div class="aviso-caja">${quedan == null ? 'Para repartir los temas hace falta la fecha del examen. <a href="#ajustes/datos">Ponla en Ajustes</a>.'
        : quedan < 0 ? `La fecha del examen que tienes puesta (${fechaCorta(examen)}) ya ha pasado. <a href="#ajustes/datos">Cámbiala en Ajustes</a>.`
        : quedan === 0 ? 'Hoy es el examen. ¡Mucha suerte!'
        : `${faltan(quedan)} para el examen: ya no da tiempo a repartir los temas. Haz <a href="#test">simulacros</a> y repasa lo que más fallas.`}</div>
      ${botonQuitar ? `<p class="peq">En el calendario hay ${cuantos(propuestos.length, 'bloque')} sin hacer de la última propuesta.</p>${botonQuitar}` : ''}`;
    enlazarQuitar();
    return;
  }
  const temas = await temasConDatos();
  // Ya vistos: los que lo dicen en su estado, y los que tienen su bloque de estudio hecho y ninguno por hacer
  const conEstudio = hecho => new Set(enCalendario.filter(b => b.tipo === 'estudio' && b.tema && !!b.hecho === hecho).map(b => b.tema));
  const hechos = conEstudio(true), porHacer = conEstudio(false);
  const vistos = new Set(temas.filter(t => t.estado !== 'sin' || (hechos.has(t.n) && !porHacer.has(t.n))).map(t => t.n));
  const nVistos = temas.filter(t => vistos.has(t.n) && t.estado !== 'dominado').length;
  // Si lo de hoy ya está hecho, se empieza mañana
  const cfg = configInicial(enCalendario.some(b => b.fecha === hoy && b.hecho && b.tipo !== 'fisico') ? sumarDias(hoy, 1) : hoy);
  const casilla = (id, puesta, texto) => `<label class="fila" style="margin:.3rem 0;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="${id}" ${puesta ? 'checked' : ''}> <span>${texto}</span></label>`;

  // El formulario se pinta una vez; al cambiar algo solo se rehace la propuesta (así no se pierde el sitio mientras se escribe)
  main.innerHTML = `
    <p class="volver"><a href="#agenda">‹ Agenda</a></p>
    <h1>Asistente de estudio</h1>
    <p class="sub">Reparte los temas en tu calendario hasta el examen (${fechaCorta(examen)}, dentro de ${cuantos(Math.round(quedan / 7), 'semana')}). Los temas largos reciben más tiempo.</p>
    <section class="tarjeta">
      <span class="peq">Días de estudio</span>
      <div class="chips" style="margin:.3rem 0 .4rem">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button class="chip" data-dia="${d}" aria-pressed="${cfg.dias.includes(d)}">${DIAS[d]}</button>`).join('')}</div>
      <div class="fila">
        <label class="campo" style="flex:1 1 10rem"><span>Empezar el</span><input type="date" id="desde" value="${cfg.desde}" min="${hoy}" max="${sumarDias(examen, -7)}"></label>
        <label class="campo" style="flex:1 1 10rem"><span>Minutos por día</span><input type="number" id="min" min="15" max="600" step="15" value="${cfg.minutos}"></label>
        <label class="campo" style="flex:1 1 10rem"><span>Semanas finales de simulacros</span><input type="number" id="reserva" min="0" max="8" value="${cfg.reservaSemanas}"></label>
      </div>
      ${casilla('vuelta2', cfg.segundaVuelta, 'Segunda vuelta (repaso de todos los temas tras la primera)')}
      ${nVistos ? casilla('vistos', cfg.saltarVistos, `No empezar otra vez ${nVistos === 1 ? 'el tema que ya has visto: solo sale' : `los ${nVistos} temas que ya has visto: solo salen`} en la segunda vuelta`) : ''}
      ${casilla('espaciados', cfg.repasosEspaciados, 'Repasos cortos a 1, 7 y 30 días de cada tema')}
      ${casilla('dominados', cfg.incluirDominados, 'Incluir los temas que ya tienes como dominados')}
    </section>
    <section class="tarjeta">
      <h2 style="margin-top:0">Propuesta</h2>
      <div id="propuesta"></div>
      ${propuestos.length ? `<p class="peq">Ya hay ${cuantos(propuestos.length, 'bloque')} sin hacer de una propuesta anterior: se sustituyen los que haya desde la fecha de inicio. Los que añades o cambias a mano no se tocan.</p>` : ''}
      <div class="fila" style="margin-top:.6rem"><button class="btn principal" id="aplicar">Poner en el calendario</button>${botonQuitar}</div>
      <div id="primeras"></div>
    </section>`;

  let r;
  const pintar = () => {
    const puesta = main.querySelector('#desde').value;
    cfg.desde = puesta > hoy ? puesta : hoy;
    cfg.minutos = Math.min(600, Math.max(15, Math.round(Number(main.querySelector('#min').value)) || 60));
    cfg.reservaSemanas = Math.min(8, Math.max(0, Math.round(Number(main.querySelector('#reserva').value)) || 0));
    cfg.segundaVuelta = main.querySelector('#vuelta2').checked;
    cfg.saltarVistos = main.querySelector('#vistos')?.checked ?? cfg.saltarVistos;
    cfg.repasosEspaciados = main.querySelector('#espaciados').checked;
    cfg.incluirDominados = main.querySelector('#dominados').checked;
    r = generar(cfg, temas, examen, vistos);
    const horas = r.bloques.reduce((s, b) => s + b.minutos, 0) / 60, semanas = Math.max(1, Math.round((deISO(examen) - deISO(cfg.desde)) / 604800000));
    const tope = masCargado(r.bloques.filter(b => !b.nota.startsWith('Repaso a '))), conCortos = masCargado(r.bloques), pasa = d => d && d.min > cfg.minutos * 1.1;
    main.querySelector('#propuesta').innerHTML = `${puesta && puesta < hoy ? '<p class="peq">Esa fecha ya ha pasado: empieza hoy.</p>' : ''}
      ${!r.diasEstudio.length ? `<div class="aviso-caja mal">No quedan días de estudio${!cfg.dias.length ? ': elige alguno' : r.diasReserva.length ? ': pon menos semanas finales de simulacros' : ' con esta configuración'}.</div>`
        : !r.bloques.length ? '<div class="aviso-caja">Ya has visto todos los temas: elige la segunda vuelta para repasarlos.</div>' : `
      <ul>
        <li>${r.nuevos.length === r.lista.length ? `<strong>${r.lista.length}</strong> temas` : [r.nuevos.length && `<strong>${r.nuevos.length}</strong> por empezar`, cfg.segundaVuelta && `<strong>${r.lista.length}</strong> de repaso`].filter(Boolean).join(' y ')} en <strong>${r.diasEstudio.length}</strong> días de estudio${r.diasReserva.length ? ` y <strong>${r.diasReserva.length}</strong> días finales de simulacros` : ''}.</li>
        ${r.finPrimera ? `<li>Primera vuelta terminada el <strong>${fechaCorta(r.finPrimera)}</strong>.</li>` : ''}
        <li>${cuantos(r.bloques.length, 'bloque')}, unas <strong>${Math.round(horas)}</strong> horas en total (${coma(horas / semanas)} h a la semana; en Ajustes pusiste ${estado.ajustes.horasSemana}).</li>
        ${!pasa(tope) && pasa(conCortos) ? `<li>Con los repasos cortos, el día más cargado (${fechaCorta(conCortos.fecha)}) llega a ${conCortos.min} minutos.</li>` : ''}
      </ul>
      ${pasa(tope) ? `<div class="aviso-caja">Vas justo de tiempo: el día más cargado (${fechaCorta(tope.fecha)}) tiene ${cuantos(tope.temas.size, 'tema')} y ${tope.min} minutos. Añade días o minutos${cfg.segundaVuelta ? ', o quita la segunda vuelta' : ''}.</div>` : ''}`}`;
    const primeras = r.bloques.filter(b => b.fecha < sumarDias(cfg.desde, 14));
    main.querySelector('#primeras').innerHTML = primeras.length ? `<h3>Primeras dos semanas</h3>
      <table class="tabla"><tbody>${primeras.map(b => `<tr><td>${fechaCorta(b.fecha)}</td><td>${b.tipo === 'estudio' ? 'Estudio' : 'Repaso'}</td><td>${b.tema ? `Tema ${b.tema} · ${esc(temas.find(t => t.n === b.tema).corto)}` : esc(b.nota)}</td><td class="peq">${b.minutos} min</td></tr>`).join('')}</tbody></table>` : '';
    main.querySelector('#aplicar').disabled = !r.bloques.length;
  };
  pintar();
  main.querySelectorAll('input').forEach(i => i.oninput = pintar);
  main.querySelectorAll('[data-dia]').forEach(b => b.onclick = () => {
    const d = Number(b.dataset.dia);
    cfg.dias = cfg.dias.includes(d) ? cfg.dias.filter(x => x !== d) : [...cfg.dias, d];
    b.setAttribute('aria-pressed', cfg.dias.includes(d));
    pintar();
  });
  main.querySelector('#aplicar').onclick = async () => {
    const quitar = propuestos.filter(b => b.fecha >= cfg.desde);
    if (!(await confirmar(`Se añadirán ${cuantos(r.bloques.length, 'bloque')} al calendario${quitar.length ? ` y se quitarán ${quitar.length} de la propuesta anterior` : ''}.`, 'Poner en el calendario'))) return;
    // Cada bloque nuevo aprovecha la ficha de uno de los que se quitan, mejor si es del mismo tema: así, al volver a añadir el archivo de
    // avisos, el calendario del móvil cambia esa cita en vez de repetirla
    const cogidos = r.bloques.map(b => { const i = quitar.findIndex(v => v.tipo === b.tipo && v.tema === b.tema && v.nota === b.nota); return i < 0 ? null : quitar.splice(i, 1)[0]; });
    const nuevos = r.bloques.map((b, i) => { const v = cogidos[i] || quitar.shift(); return v ? { ...b, id: v.id, _uid: v._uid } : b; });
    for (const b of quitar) await db.borrar('bloques', b.id);
    await db.guardarVarios('bloques', nuevos);
    const { desde, ...guardar } = cfg; void desde;
    await cambiarAjustes({ asistente: guardar });
    avisar(`${cuantos(nuevos.length, 'bloque')} en el calendario`);
    if (main.isConnected) location.hash = '#calendario';
  };
  enlazarQuitar();
}
