// Pantalla Hoy: resumen del día
import { db } from '../db.js';
import { esc, estado, minimaDe, hoyISO, diasHasta, fechaLarga, mayus } from '../util.js';
import { formatearMarca, estadoMarca } from '../pruebas.js';
import { resumenPruebas } from '../datos.js';
import { TEMAS } from '../temario.js';
import { registrarMarca } from './fisico.js';
import { alternarBloque } from './calendario.js';
import { sesionDeHoy } from './entreno.js';
import { resumenHoy, registrarMedida } from './salud.js';
import { proximosPlazos } from './convocatorias.js';

export async function pantalla(main) {
  const a = estado.ajustes;
  const hoy = hoyISO();
  const d = diasHasta(a.fechaExamen);
  const resumen = await resumenPruebas();
  const bloques = (await db.todos('bloques')).filter(b => b.fecha === hoy);
  const intentos = (await db.todos('intentos')).sort((x, y) => y.id - x.id);
  const ultimo = intentos[0];
  const nPreg = (await db.todos('preguntas')).length;
  const ses = await sesionDeHoy();
  const sal = await resumenHoy();
  const plazos = await proximosPlazos();

  const filasPruebas = resumen.map(r => {
    const min = minimaDe(r.prueba.id);
    const v = r.ultima?.valor;
    const est = estadoMarca(r.prueba, v, min, a.margenSemaforo);
    return `<li><a href="#prueba/${r.prueba.id}">
      <span class="sema ${est}" role="img" aria-label="${etiquetaSema(est)}"></span>
      <span class="espacio"><strong>${esc(r.prueba.corto)}</strong> · ${v != null ? formatearMarca(r.prueba, v) : 'sin marcas'}</span>
      <span class="peq">mín. ${formatearMarca(r.prueba, min)}</span></a></li>`;
  }).join('');

  const filasEstudio = bloques.length ? bloques.map(b => {
    const t = TEMAS.find(x => x.n === b.tema);
    return `<div class="bloque ${b.tipo === 'fisico' ? 'f' : ''} ${b.hecho ? 'hecho' : ''}">
      <input type="checkbox" data-bloque="${b.id}" ${b.hecho ? 'checked' : ''} aria-label="Hecho">
      <span class="txt espacio">${b.tipo === 'repaso' ? 'Repaso · ' : b.tipo === 'fisico' ? 'Entreno · ' : ''}${t ? `<a href="#tema/${t.n}">Tema ${t.n} · ${esc(t.corto)}</a>` : esc(b.nota || 'Entreno')}</span>
      <span class="peq">${b.minutos ? b.minutos + ' min' : ''}</span></div>`;
  }).join('') : `<p class="vacio">No hay nada planificado para hoy. <a href="#calendario">Abrir calendario</a></p>`;

  main.innerHTML = `
    <h1>Hoy</h1>
    <p class="sub">${mayus(fechaLarga(hoy))} · ${d == null ? '<a href="#ajustes">Pon la fecha del examen</a>' : d >= 0 ? `faltan <strong>${d}</strong> días para el examen` : 'la fecha de examen ya ha pasado'}</p>
    <div class="rejilla">
      <section class="tarjeta">
        <div class="fila entre"><h2 style="margin:0">Pruebas físicas</h2><button class="btn chico suave" id="reg">+ Marca</button></div>
        <ul class="lista">${filasPruebas}</ul>
        <p class="peq">El semáforo compara tu última marca con la mínima (${a.sexo === 'H' ? 'hombres' : 'mujeres'}).</p>
      </section>
      <section class="tarjeta">
        <div class="fila entre"><h2 style="margin:0">Estudio de hoy</h2><a class="btn chico" href="#calendario">Calendario</a></div>
        ${ses ? `<div class="bloque f ${ses.hecha ? 'hecho' : ''}"><span class="sema ${ses.hecha ? 'good' : 'none'}" role="img" aria-label="${ses.hecha ? 'hecha' : 'pendiente'}"></span>
          <span class="txt espacio">Entreno · <a href="#sesion/${ses.semana}/${ses.id}">${esc(ses.nombre)}</a></span></div>` : ''}
        ${filasEstudio}
      </section>
      <section class="tarjeta">
        <div class="fila entre"><h2 style="margin:0">Salud</h2><button class="btn chico suave" id="peso">+ Peso</button></div>
        <p>Peso: <strong>${sal.ult ? String(Math.round(sal.ult.peso * 10) / 10).replace('.', ',') + ' kg' : '—'}</strong>${sal.ult ? ` <span class="peq">(${sal.ult.fecha === hoy ? 'hoy' : 'último'})</span>` : ''}</p>
        <p>Comido hoy: <strong>${sal.kcal} kcal</strong>${sal.c ? ` de ${sal.c.objetivo}` : ''}</p>
        ${sal.c ? `<div class="barra" aria-hidden="true"><i style="width:${Math.min(100, sal.kcal / sal.c.objetivo * 100)}%"></i></div>` : ''}
        <a class="btn ancho" href="#dieta" style="margin-top:.6rem">Apuntar lo que como</a>
      </section>
      <section class="tarjeta">
        <div class="fila entre"><h2 style="margin:0">Convocatorias</h2><a class="btn chico" href="#convocatorias">Ver todas</a></div>
        ${plazos.length ? `<ul class="lista">${plazos.slice(0, 4).map(x => {
          const d = diasHasta(x.fecha);
          return `<li><a href="#convocatorias"><span class="sema ${d <= 3 ? 'bad' : d <= 10 ? 'warn' : 'good'}" role="img" aria-label="${d <= 3 ? 'urgente' : d <= 10 ? 'pronto' : 'con tiempo'}"></span>
            <span class="espacio"><strong>${esc(x.que.length > 70 ? x.que.slice(0, 68) + '…' : x.que)}</strong> · ${esc(x.c.organismo || x.c.titulo)}</span><span class="peq">${d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`}</span></a></li>`;
        }).join('')}</ul>` : '<p class="peq">Marca «Me interesa» en las convocatorias que sigas y aquí verás sus próximos plazos.</p>'}
      </section>
      <section class="tarjeta">
        <h2>Tests</h2>
        ${ultimo ? `<p>Último test: <strong>${ultimo.nota50.toFixed(1).replace('.', ',')}</strong> sobre 50 ${ultimo.nota50 >= 25 ? '<span class="sema good" role="img" aria-label="aprobado"></span>' : '<span class="sema bad" role="img" aria-label="suspenso"></span>'}
          <br><span class="peq">${ultimo.aciertos} aciertos, ${ultimo.errores} errores, ${ultimo.blanco} en blanco · <a href="#resultado/${ultimo.id}">ver</a></span></p>` : '<p class="peq">Aún no has hecho ningún test.</p>'}
        ${nPreg ? `<a class="btn principal ancho" href="#test/rapido">Test rápido · 10 preguntas</a>`
          : `<p class="peq">Primero carga preguntas en el <a href="#banco">banco de preguntas</a>.</p>`}
      </section>
    </div>`;

  main.querySelector('#reg').onclick = async () => { if (await registrarMarca()) pantalla(main); };
  main.querySelector('#peso').onclick = async () => { if (await registrarMedida()) pantalla(main); };
  main.querySelectorAll('[data-bloque]').forEach(c => c.onchange = async () => { await alternarBloque(Number(c.dataset.bloque)); pantalla(main); });
}

export const etiquetaSema = e => ({ good: 'pasa la mínima con margen', warn: 'pasa la mínima por poco', bad: 'no llega a la mínima', none: 'sin marcas' }[e]);
