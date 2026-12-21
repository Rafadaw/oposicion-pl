// Pantalla Inicio: cuenta atrás, preparación global, mosaico de apartados y lo que toca hoy
import { db } from '../db.js';
import { esc, estado, hoyISO, diasHasta, fechaLarga, mayus } from '../util.js';
import { TEMAS } from '../temario.js';
import { registrarMarca } from './fisico.js';
import { alternarBloque } from './calendario.js';
import { sesionDeHoy } from './entreno.js';
import { resumenHoy, registrarMedida } from './salud.js';
import { todas as todasConv, estadoDe, proximosPlazos } from './convocatorias.js';
import { resumenEstudio, resumenFisico, nota } from './portadas.js';
import { ico } from '../iconos.js';

export async function pantalla(main) {
  const a = estado.ajustes;
  const hoy = hoyISO();
  const d = diasHasta(a.fechaExamen);
  const [est, fis, sal, ses, plazos, conv] = await Promise.all([resumenEstudio(), resumenFisico(), resumenHoy(), sesionDeHoy(), proximosPlazos(), todasConv()]);
  const bloques = (await db.todos('bloques')).filter(b => b.fecha === hoy);
  const abiertas = conv.filter(c => estadoDe(c) === 'abierta').length;
  const pendientes = bloques.filter(b => !b.hecho).length + (ses && !ses.hecha ? 1 : 0);

  // Preparación global: 40 % temario, 30 % pruebas físicas, 30 % nota media de los tests
  const pTests = est.media != null ? Math.min(1, est.media / 50) : 0;
  const prep = Math.round((est.avance * 0.4 + fis.avance * 0.3 + pTests * 0.3) * 100);
  const r = 26, circ = 2 * Math.PI * r;

  const urgentes = plazos.filter(x => diasHasta(x.fecha) <= 10);
  const filasHoy = [
    ...(ses ? [`<div class="bloque f ${ses.hecha ? 'hecho' : ''}"><span class="sema ${ses.hecha ? 'good' : 'none'}" role="img" aria-label="${ses.hecha ? 'hecha' : 'pendiente'}"></span>
      <span class="txt espacio">Entreno · <a href="#sesion/${ses.semana}/${ses.id}">${esc(ses.nombre)}</a></span></div>`] : []),
    ...bloques.map(b => {
      const t = TEMAS.find(x => x.n === b.tema);
      return `<div class="bloque ${b.tipo === 'fisico' ? 'f' : ''} ${b.hecho ? 'hecho' : ''}">
        <input type="checkbox" data-bloque="${b.id}" ${b.hecho ? 'checked' : ''} aria-label="Hecho">
        <span class="txt espacio">${b.tipo === 'repaso' ? 'Repaso · ' : b.tipo === 'fisico' ? 'Entreno · ' : ''}${t ? `<a href="#tema/${t.n}">Tema ${t.n} · ${esc(t.corto)}</a>` : esc(b.nota || 'Entreno')}</span>
        <span class="peq">${b.minutos ? b.minutos + ' min' : ''}</span></div>`;
    }),
    ...urgentes.map(x => {
      const dd = diasHasta(x.fecha);
      return `<div class="bloque" style="border-left-color:var(--s-conv)"><span class="sema ${dd <= 3 ? 'bad' : 'warn'}" role="img" aria-label="plazo cercano"></span>
        <span class="txt espacio"><a href="#convocatorias">${esc(x.que.length > 60 ? x.que.slice(0, 58) + '…' : x.que)}</a> · ${esc(x.c.organismo || '')}</span>
        <span class="peq">${dd === 0 ? 'hoy' : dd === 1 ? 'mañana' : `en ${dd} días`}</span></div>`;
    }),
  ];

  const tesela = (href, s, i, titulo, dato) => `<a class="tesela s-${s}" href="${href}">${ico(i)}<strong>${titulo}</strong><span>${dato}</span></a>`;
  const pesoTxt = sal.ult ? String(Math.round(sal.ult.peso * 10) / 10).replace('.', ',') + ' kg' : 'Apunta tu peso';

  main.innerHTML = `
    <header class="cabecera">
      <div class="cab-sup"><span class="suave">${mayus(fechaLarga(hoy))}</span>
        <a class="btn-redondo" href="#ajustes" aria-label="Ajustes">${ico('ajustes')}</a></div>
      <div class="fila" style="gap:1rem;margin-top:.4rem;flex-wrap:nowrap">
        <svg class="anillo" width="84" height="84" viewBox="0 0 64 64" role="img" aria-label="Preparación global: ${prep} %">
          <circle class="fondo" cx="32" cy="32" r="${r}" fill="none" stroke-width="7"/>
          <circle class="valor" cx="32" cy="32" r="${r}" fill="none" stroke-width="7" stroke-linecap="round"
            stroke-dasharray="${(circ * prep / 100).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 32 32)" ${prep ? '' : 'opacity="0"'}/>
          <text x="32" y="37" text-anchor="middle">${prep}%</text></svg>
        <div style="min-width:0">
          ${d == null ? '<a class="grande" href="#ajustes/datos" style="font-size:1.2rem">Pon la fecha del examen</a>'
            : d >= 0 ? `<div class="grande">${d} día${d === 1 ? '' : 's'}</div><div class="suave">para el examen</div>` : '<div class="grande" style="font-size:1.2rem">Examen pasado</div>'}
          <div class="suave" style="margin-top:.3rem">Temario ${Math.round(est.avance * 100)} % · Físico ${Math.round(fis.avance * 100)} % · Tests ${Math.round(pTests * 100)} %</div>
        </div>
      </div>
    </header>
    <nav class="mosaico" aria-label="Accesos a los apartados">
      ${tesela('#estudiar', 'estudiar', 'libro', 'Estudiar', `${est.dominados}/40 temas dominados`)}
      ${tesela('#test', 'tests', 'test', 'Tests', est.ultimo ? `Último: ${nota(est.ultimo.nota50)} / 50` : est.nPreg ? `${est.nPreg} preguntas` : 'Sin preguntas')}
      ${tesela('#fisico', 'fisico', 'pesa', 'Físico', fis.filas.some(f => f.v != null) ? `${fis.aptas} de 4 aptas` : 'Sin marcas aún')}
      ${tesela('#salud', 'salud', 'corazon', 'Salud', pesoTxt)}
      ${tesela('#agenda', 'agenda', 'calendario', 'Agenda', pendientes ? `${pendientes} pendiente${pendientes > 1 ? 's' : ''} hoy` : 'Nada pendiente hoy')}
      ${tesela('#convocatorias', 'conv', 'megafono', 'Convocatorias', abiertas ? `${abiertas} plazo${abiertas > 1 ? 's' : ''} abierto${abiertas > 1 ? 's' : ''}` : 'Oposiciones y bolsas')}
    </nav>
    <div class="fila entre"><h2 style="margin:0">Hoy toca</h2><a class="btn-txt" href="#calendario">Calendario</a></div>
    <div style="margin:.4rem 0 1rem">${filasHoy.length ? filasHoy.join('') : '<p class="vacio">No hay nada planificado para hoy. <a href="#asistente">Planifica con el asistente</a></p>'}</div>
    <p class="titulo-grupo">Apuntar rápido</p>
    <div class="herr">
      <button type="button" id="reg">${ico('diana')} Marca física</button>
      <button type="button" id="peso">${ico('bascula')} Peso</button>
      <a href="#dieta">${ico('cubiertos')} Comida</a>
      ${est.nPreg ? `<a href="#test/rapido">${ico('test')} Test rápido</a>` : ''}
    </div>`;

  main.querySelector('#reg').onclick = async () => { if (await registrarMarca()) pantalla(main); };
  main.querySelector('#peso').onclick = async () => { if (await registrarMedida()) pantalla(main); };
  main.querySelectorAll('[data-bloque]').forEach(c => c.onchange = async () => { await alternarBloque(Number(c.dataset.bloque)); pantalla(main); });
}

export const etiquetaSema = e => ({ good: 'pasa la mínima con margen', warn: 'pasa la mínima por poco', bad: 'no llega a la mínima', none: 'sin marcas' }[e]);
