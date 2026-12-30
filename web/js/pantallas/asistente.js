// Asistente de estudio: reparte los temas en el calendario hasta la fecha del examen
import { db } from '../db.js';
import { esc, estado, cambiarAjustes, hoyISO, deISO, sumarDias, fechaCorta, diasHasta, avisar, confirmar } from '../util.js';
import { temasConDatos } from '../datos.js';

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function configInicial() {
  const a = estado.ajustes;
  return {
    dias: [1, 2, 3, 4, 5], minutos: Math.round((a.horasSemana || 10) * 60 / 5 / 15) * 15 || 90,
    reservaSemanas: 2, incluirDominados: false, repasosEspaciados: false, segundaVuelta: true,
    ...(a.asistente || {}), desde: hoyISO(),
  };
}

// Devuelve la lista de bloques propuestos y un resumen
export function generar(cfg, temas, fechaExamen) {
  const fin = sumarDias(fechaExamen, -1);
  const finEstudio = sumarDias(fechaExamen, -cfg.reservaSemanas * 7 - 1);
  const dias = new Set(cfg.dias);
  const diasEstudio = [], diasReserva = [];
  for (let f = cfg.desde; f <= fin; f = sumarDias(f, 1)) {
    if (!dias.has(deISO(f).getDay())) continue;
    (f <= finEstudio ? diasEstudio : diasReserva).push(f);
  }
  const lista = temas.filter(t => cfg.incluirDominados || t.estado !== 'dominado');
  const bloques = [];
  if (!lista.length || !diasEstudio.length) return { bloques, diasEstudio, diasReserva, lista, finPrimera: null };

  // Peso de cada tema según la extensión de su enunciado oficial (más epígrafes = más estudio)
  const media = lista.reduce((s, t) => s + t.titulo.length, 0) / lista.length;
  const peso = t => Math.min(1.6, Math.max(0.7, t.titulo.length / media));
  const pesoTotal = lista.reduce((s, t) => s + peso(t), 0);

  const parte = cfg.segundaVuelta ? 0.65 : 1;
  const nPrimera = Math.max(1, Math.round(diasEstudio.length * parte));
  const primera = diasEstudio.slice(0, nPrimera), segunda = diasEstudio.slice(nPrimera);

  // Reparte "slots" (un día entero = 1) entre los temas en proporción a su peso
  const repartir = (diasDisp, tipo, nota) => {
    const n = diasDisp.length;
    if (!n) return;
    const pesos = lista.map(t => (tipo === 'estudio' ? peso(t) : 1));
    const total = pesos.reduce((s, p) => s + p, 0);
    const k = lista.length;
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
    lista.forEach((t, i) => {
      const ini = limites[i], finT = limites[i + 1];
      for (let d = Math.floor(ini + 1e-9); d < Math.ceil(finT - 1e-9); d++) {
        const ocupa = Math.min(finT, d + 1) - Math.max(ini, d);
        if (ocupa <= 1e-9) continue;
        bloques.push({ tipo, fecha: diasDisp[Math.min(d, n - 1)], tema: t.n, minutos: Math.max(15, Math.round(cfg.minutos * ocupa / 5) * 5), nota, hecho: false, origen: 'asistente' });
      }
    });
  };
  repartir(primera, 'estudio', '');
  if (cfg.segundaVuelta) repartir(segunda, 'repaso', 'Segunda vuelta');

  if (cfg.repasosEspaciados) {
    const vistos = new Map();
    bloques.filter(b => b.tipo === 'estudio').forEach(b => { if (!vistos.has(b.tema) || b.fecha > vistos.get(b.tema)) vistos.set(b.tema, b.fecha); });
    for (const [tema, f] of vistos) for (const n of [1, 7, 30]) {
      const fr = sumarDias(f, n);
      if (fr <= fin) bloques.push({ tipo: 'repaso', fecha: fr, tema, minutos: 20, nota: `Repaso a ${n} día${n > 1 ? 's' : ''}`, hecho: false, origen: 'asistente' });
    }
  }
  diasReserva.forEach((f, i) => bloques.push({ tipo: 'repaso', fecha: f, tema: null, minutos: cfg.minutos,
    nota: i % 2 === 0 ? 'Simulacro oficial (50 + 10 de reserva, 60 min) y repaso de falladas' : 'Repaso general de los temas con peor acierto', hecho: false, origen: 'asistente' }));

  bloques.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.tema || 99) - (b.tema || 99));
  const ultimaPrimera = bloques.filter(b => b.tipo === 'estudio').at(-1)?.fecha || null;
  return { bloques, diasEstudio, diasReserva, lista, finPrimera: ultimaPrimera };
}

export async function pantalla(main) {
  const examen = estado.ajustes.fechaExamen;
  if (!examen || diasHasta(examen) < 7) {
    main.innerHTML = `<p><a href="#agenda">‹ Agenda</a></p><h1>Asistente de estudio</h1>
      <div class="aviso-caja">Necesito una fecha de examen al menos a una semana vista. <a href="#ajustes">Ponla en Ajustes</a>.</div>`;
    return;
  }
  const temas = await temasConDatos();
  const cfg = configInicial();
  const existentes = (await db.todos('bloques')).filter(b => b.origen === 'asistente');

  const pintar = () => {
    const r = generar(cfg, temas, examen);
    const minTot = r.bloques.reduce((s, b) => s + b.minutos, 0);
    const semanas = Math.max(1, Math.round((deISO(examen) - deISO(cfg.desde)) / 604800000));
    const primeras = r.bloques.filter(b => b.fecha < sumarDias(cfg.desde, 14));
    main.innerHTML = `
      <p><a href="#agenda">‹ Agenda</a></p>
      <h1>Asistente de estudio</h1>
      <p class="sub">Reparte los temas en tu calendario hasta el examen (${fechaCorta(examen)}, dentro de ${semanas} semanas). Los temas largos reciben más tiempo.</p>
      <section class="tarjeta">
        <span class="peq">Días de estudio</span>
        <div class="chips" style="margin:.3rem 0 .4rem">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button class="chip" data-dia="${d}" aria-pressed="${cfg.dias.includes(d)}">${DIAS[d]}</button>`).join('')}</div>
        <div class="fila">
          <label class="campo" style="flex:1 1 10rem"><span>Empezar el</span><input type="date" id="desde" value="${cfg.desde}" min="${hoyISO()}" max="${sumarDias(examen, -7)}"></label>
          <label class="campo" style="flex:1 1 10rem"><span>Minutos por día</span><input type="number" id="min" min="15" max="600" step="15" value="${cfg.minutos}"></label>
          <label class="campo" style="flex:1 1 10rem"><span>Semanas finales de simulacros</span><input type="number" id="reserva" min="0" max="8" value="${cfg.reservaSemanas}"></label>
        </div>
        <label class="fila" style="margin:.3rem 0"><input type="checkbox" id="vuelta2" ${cfg.segundaVuelta ? 'checked' : ''}> Segunda vuelta (repaso de todos los temas tras la primera)</label>
        <label class="fila" style="margin:.3rem 0"><input type="checkbox" id="espaciados" ${cfg.repasosEspaciados ? 'checked' : ''}> Repasos cortos a 1, 7 y 30 días de cada tema</label>
        <label class="fila" style="margin:.3rem 0"><input type="checkbox" id="dominados" ${cfg.incluirDominados ? 'checked' : ''}> Incluir los temas que ya tienes como dominados</label>
      </section>
      <section class="tarjeta">
        <h2 style="margin-top:0">Propuesta</h2>
        ${!r.diasEstudio.length ? '<div class="aviso-caja mal">No quedan días de estudio con esta configuración.</div>' : `
        <ul>
          <li><strong>${r.lista.length}</strong> temas en <strong>${r.diasEstudio.length}</strong> días de estudio${r.diasReserva.length ? ` y <strong>${r.diasReserva.length}</strong> días finales de simulacros` : ''}.</li>
          <li>Primera vuelta terminada el <strong>${r.finPrimera ? fechaCorta(r.finPrimera) : '—'}</strong>.</li>
          <li>${r.bloques.length} bloques, unas <strong>${Math.round(minTot / 60)}</strong> horas en total (${Math.round(minTot / 60 / semanas * 10) / 10} h a la semana; en Ajustes pusiste ${estado.ajustes.horasSemana}).</li>
        </ul>
        ${r.diasEstudio.length < r.lista.length * 1.2 ? '<div class="aviso-caja">Vas justo de tiempo: algunos días tocan dos temas. Si puedes, añade días o minutos.</div>' : ''}
        <h3>Primeras dos semanas</h3>
        <table class="tabla"><tbody>${primeras.map(b => `<tr><td>${fechaCorta(b.fecha)}</td><td>${b.tipo === 'estudio' ? 'Estudio' : 'Repaso'}</td><td>${b.tema ? `Tema ${b.tema} · ${esc(temas.find(t => t.n === b.tema).corto)}` : esc(b.nota)}</td><td class="peq">${b.minutos} min</td></tr>`).join('')}</tbody></table>`}
        ${existentes.length ? `<p class="peq">Ya hay ${existentes.length} bloques de una propuesta anterior: se sustituirán los que no estén hechos desde la fecha de inicio. Tus bloques añadidos a mano no se tocan.</p>` : ''}
        <div class="fila" style="margin-top:.6rem">
          <button class="btn principal" id="aplicar" ${r.bloques.length ? '' : 'disabled'}>Poner en el calendario</button>
          ${existentes.length ? '<button class="btn peligro" id="quitar">Quitar la propuesta del calendario</button>' : ''}
        </div>
      </section>`;

    const leer = () => {
      cfg.desde = main.querySelector('#desde').value || hoyISO();
      cfg.minutos = Math.max(15, Number(main.querySelector('#min').value) || 60);
      cfg.reservaSemanas = Math.max(0, Number(main.querySelector('#reserva').value) || 0);
      cfg.segundaVuelta = main.querySelector('#vuelta2').checked;
      cfg.repasosEspaciados = main.querySelector('#espaciados').checked;
      cfg.incluirDominados = main.querySelector('#dominados').checked;
    };
    main.querySelectorAll('input').forEach(i => i.onchange = () => { leer(); pintar(); });
    main.querySelectorAll('[data-dia]').forEach(b => b.onclick = () => {
      const d = Number(b.dataset.dia);
      cfg.dias = cfg.dias.includes(d) ? cfg.dias.filter(x => x !== d) : [...cfg.dias, d];
      pintar();
    });
    main.querySelector('#aplicar')?.addEventListener('click', async () => {
      const borrar = existentes.filter(b => !b.hecho && b.fecha >= cfg.desde);
      if (!(await confirmar(`Se añadirán ${r.bloques.length} bloques al calendario${borrar.length ? ` y se quitarán ${borrar.length} de la propuesta anterior` : ''}.`, 'Poner en el calendario'))) return;
      for (const b of borrar) await db.borrar('bloques', b.id);
      await db.guardarVarios('bloques', r.bloques);
      const { desde, ...guardar } = cfg; void desde;
      await cambiarAjustes({ asistente: guardar });
      avisar(`${r.bloques.length} bloques en el calendario`);
      if (main.isConnected) location.hash = '#calendario';      // si mientras guardaba te has ido a otra pantalla, no te mueve de ella
    });
    main.querySelector('#quitar')?.addEventListener('click', async () => {
      const borrar = existentes.filter(b => !b.hecho);
      if (!(await confirmar(`Se quitarán ${borrar.length} bloques de la propuesta que aún no están hechos. Los hechos y los tuyos se quedan.`, 'Quitar'))) return;
      for (const b of borrar) await db.borrar('bloques', b.id);
      avisar('Propuesta quitada'); if (main.isConnected) location.hash = '#calendario';
    });
  };
  pintar();
}
