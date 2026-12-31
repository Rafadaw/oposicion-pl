// Pantalla Inicio: saludo, cuenta atrás con la preparación global, mosaico de apartados, lo que toca hoy y el resumen de la semana
import { db } from '../db.js';
import { esc, estado, hoyISO, diasHasta, faltan, fechaLarga, mayus, deISO, avisar } from '../util.js';
import { TEMAS } from '../temario.js';
import { registrarMarca } from './fisico.js';
import { alternarBloque } from './calendario.js';
import { sesionesDeHoy } from './entreno.js';
import { resumenHoy, apuntarPeso } from './salud.js';
import { todas as todasConv, estadoDe, proximosPlazos } from './convocatorias.js';
import { resumenEstudio, resumenFisico, nota } from './portadas.js';
import { resumenSemana } from '../analisis.js';
import { miniLinea, coma } from '../graficas.js';
import * as S from '../salud.js';
import { ico } from '../iconos.js';
import { fila } from '../vista.js';
import { sinVer } from '../novedades.js';
import { actualizarTodo } from '../actualizar.js';
import { registro, porCorregir } from '../cambios.js';
import { hayCarpetas, permisoCarpeta, sincronizarCarpeta } from '../sincro.js';

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// El navegador del PC puede retirar el permiso de la carpeta de sincronizar. Se mira con Inicio ya pintado, porque leerlo a veces tarda.
// parada: lo último que se sabe, para que la fila no parpadee al repintar
let parada = false;
const filaSincro = () => fila({ id: 'sincronizar', i: 'sincro', s: 'ajustes', titulo: 'Sincronización parada', desc: 'El navegador pide permiso otra vez para usar la carpeta: toca aquí' });
async function mirarSincro(main) {
  if (!hayCarpetas()) return;
  parada = ['prompt', 'denied'].includes(await permisoCarpeta().catch(() => ''));
  const lista = main.querySelector('#avisos'), ya = lista?.querySelector('#sincronizar');
  if (!lista || !!ya === parada) return;
  if (parada) lista.insertAdjacentHTML('afterbegin', filaSincro()); else ya.closest('li').remove();
  lista.hidden = !lista.children.length;
}

export async function pantalla(main) {
  const a = estado.ajustes;
  const hoy = hoyISO();
  const d = diasHasta(a.fechaExamen);
  const [est, fis, sal, ses, plazos, conv, sem, medidas] = await Promise.all([resumenEstudio(), resumenFisico(), resumenHoy(), sesionesDeHoy(), proximosPlazos(), todasConv(), resumenSemana(), S.medidas(), registro()]);
  const bloques = (await db.todos('bloques')).filter(b => b.fecha === hoy);
  const abiertas = conv.filter(c => estadoDe(c) === 'abierta').length;
  const pendientes = bloques.filter(b => !b.hecho);
  const minutos = pendientes.reduce((s, b) => s + (b.minutos || 0), 0);
  const nPend = pendientes.length + ses.filter(s => !s.hecha).length;
  const pesos = medidas.filter(m => m.peso);
  const ritmo = S.ritmoReal(pesos);

  // Preparación global: 40 % temario, 30 % pruebas físicas, 30 % nota media de los tests
  const pTests = est.media != null ? Math.min(1, est.media / 50) : 0;
  const prep = Math.round((est.avance * 0.4 + fis.avance * 0.3 + pTests * 0.3) * 100);
  const r = 26, circ = 2 * Math.PI * r;

  const urgentes = plazos.filter(x => diasHasta(x.fecha) <= 10);
  const filasHoy = [
    ...ses.map(s => `<div class="bloque f ${s.hecha ? 'hecho' : ''}">${s.hecha ? '<span class="sema good" role="img" aria-label="hecha"></span>' : '<span class="aro" role="img" aria-label="pendiente"></span>'}
      <span class="txt espacio"><a href="#sesion/${s.semana}/${s.id}">${esc(s.nombre)}</a><span class="peq">Entreno del plan${s.hecha ? ' · hecho' : s.aMedias ? ' · a medias' : ''}</span></span></div>`),
    ...bloques.map(b => {
      const t = TEMAS.find(x => x.n === b.tema);
      const tipo = b.tipo === 'repaso' ? 'Repaso' : b.tipo === 'fisico' ? 'Entreno' : 'Estudio';
      return `<div class="bloque ${b.tipo === 'fisico' ? 'f' : ''} ${b.hecho ? 'hecho' : ''}">
        <input type="checkbox" data-bloque="${b.id}" ${b.hecho ? 'checked' : ''} aria-label="Hecho: ${esc(t ? `tema ${t.n}` : b.nota || 'entreno')}">
        <span class="txt espacio">${t ? `<a href="#tema/${t.n}">Tema ${t.n} · ${esc(t.corto)}</a>` : `<strong>${esc(b.nota || tipo)}</strong>`}
          <span class="peq">${tipo}${b.minutos ? ` · ${b.minutos} min` : ''}${b.hecho ? ' · hecho' : ''}</span></span></div>`;
    }),
    ...urgentes.map(x => {
      const dd = diasHasta(x.fecha);
      return `<div class="bloque t-ros"><span class="sema ${dd <= 3 ? 'bad' : 'warn'}" role="img" aria-label="plazo cercano"></span>
        <span class="txt espacio"><a href="#convocatorias/${esc(encodeURIComponent(x.c.id))}">${esc(x.que.length > 60 ? x.que.slice(0, 58) + '…' : x.que)}</a><span class="peq">${esc(x.c.organismo || 'Convocatoria')} · ${dd === 0 ? 'hoy' : dd === 1 ? 'mañana' : `en ${dd} días`}</span></span></div>`;
    }),
  ];

  // Noticias sin ver: una sola línea, con lo más importante (primero lo de tu oposición)
  const nuevas = sinVer();
  const primera = nuevas.find(n => n.cat === 'mia') || nuevas.find(n => (a.seguidas || []).includes(n.conv)) || nuevas.find(n => n.cat === 'leyes') || nuevas[0];
  const avisoNoticias = primera ? fila({ href: '#noticias', i: 'noticias', s: primera.cat === 'mia' ? 'estudiar' : 'conv',
    titulo: primera.cat === 'mia' ? 'Hay novedades en tu oposición' : nuevas.length === 1 ? 'Una noticia nueva' : `${nuevas.length} noticias nuevas`,
    desc: `${esc(primera.titulo)}${nuevas.length > 1 ? ` y ${nuevas.length - 1} más` : ''}` }) : '';
  // Cambios de los temas que aún no has marcado como corregidos en tu copia impresa
  const corregir = porCorregir();
  const avisoCambios = corregir.length ? fila({ href: '#cambios', i: 'lapiz', s: 'estudiar', titulo: plural(corregir.length, 'cambio en los temas', 'cambios en los temas'),
    desc: corregir.length === 1 ? `Tema ${corregir[0].tema}: ${esc(corregir[0].titulo)}` : `Corrige tu copia impresa: ${[...new Set(corregir.map(c => c.tema))].sort((x, y) => x - y).map(n => `tema ${n}`).join(', ')}` }) : '';

  const avisos = (parada ? filaSincro() : '') + avisoCambios + avisoNoticias;

  // Teselas: icono en un círculo blanco, nombre, un dato y un detalle pequeño (barra, puntos o línea)
  const tesela = (href, s, i, titulo, dato, extra = '') => `<div class="tesela s-${s}"><span class="badge">${ico(i)}</span>
    <a class="tesela-enlace" href="${href}"><strong>${titulo}</strong><span>${dato}</span></a>${extra}</div>`;
  const hayMarcas = fis.filas.some(f => f.v != null);
  const tendencia = ritmo == null ? '' : ritmo < -0.05 ? ' · bajando' : ritmo > 0.05 ? ' · subiendo' : ' · estable';

  main.innerHTML = `
    <header class="cabecera inicio">
      <div class="cab-sup">
        <div class="cab-titulo"><p class="saludo">Hola${a.nombre ? ', ' + esc(a.nombre) : ''}</p><p class="suave">${mayus(fechaLarga(hoy))}</p></div>
        <button type="button" class="btn-redondo" id="actualizar" aria-label="Actualizar todo">${ico('sincro')}</button>
        <a class="btn-redondo" href="#ajustes" aria-label="Ajustes">${ico('ajustes')}</a>
      </div>
      <div class="heroe">
        <svg class="anillo" width="84" height="84" viewBox="0 0 64 64" role="img" aria-label="Preparación global: ${prep} %">
          <circle class="pista" cx="32" cy="32" r="${r}" fill="none" stroke-width="7"/>
          <circle class="valor" cx="32" cy="32" r="${r}" fill="none" stroke-width="7" stroke-linecap="round"
            stroke-dasharray="${(circ * prep / 100).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 32 32)" ${prep ? '' : 'opacity="0"'}/>
          <text x="32" y="37" text-anchor="middle">${prep}%</text></svg>
        <div class="heroe-txt">
          ${d == null ? '<a class="grande" href="#ajustes/datos" style="font-size:1.2rem">Pon la fecha del examen</a>'
            : d > 0 ? `<div class="grande">${plural(d, 'día', 'días')}</div><div class="suave">para el examen</div>` : `<div class="grande" style="font-size:1.2rem">${faltan(d)}</div>`}
          <div class="chips-mini"><span class="t-lav">Temario ${Math.round(est.avance * 100)} %</span><span class="t-mel">Físico ${Math.round(fis.avance * 100)} %</span><span class="t-cie">Tests ${Math.round(pTests * 100)} %</span></div>
        </div>
      </div>
    </header>
    <nav class="mosaico" aria-label="Apartados">
      ${tesela('#estudiar', 'estudiar', 'libro', 'Estudiar', `${est.dominados} de 40 dominados`,
        `<span class="mini-barra" aria-hidden="true"><i style="width:${Math.max(2, Math.round(est.avance * 100))}%"></i></span>`)}
      ${tesela('#test', 'tests', 'test', 'Tests', est.ultimo ? `Último: ${nota(est.ultimo.nota50)} / 50` : est.nPreg ? `${est.nPreg} preguntas` : 'Sin preguntas',
        est.nPreg ? '<a class="chip-mini" href="#test/rapido">Test rápido</a>' : '')}
      ${tesela('#fisico', 'fisico', 'pesa', 'Físico', hayMarcas ? `${fis.aptas} de 4 aptas` : 'Sin marcas aún',
        `<span class="mini-puntos" aria-hidden="true">${fis.filas.map(f => `<i class="${f.est}"></i>`).join('')}</span>`)}
      ${tesela('#salud', 'salud', 'corazon', 'Salud', sal.ult ? `${coma(sal.ult.peso)} kg${tendencia}` : 'Apunta tu peso', miniLinea(pesos.slice(-10).map(m => m.peso)))}
      ${tesela('#agenda', 'agenda', 'calendario', 'Agenda', nPend ? `${plural(nPend, 'tarea', 'tareas')} hoy${minutos ? ` · ${minutos} min` : ''}` : 'Nada pendiente hoy')}
      ${tesela('#convocatorias', 'conv', 'megafono', 'Convocatorias', abiertas ? `${plural(abiertas, 'plazo abierto', 'plazos abiertos')}` : 'Oposiciones y bolsas')}
    </nav>
    <ul class="subs" id="avisos" ${avisos ? '' : 'hidden'}>${avisos}</ul>
    <div class="fila entre titulo-seccion"><h2>Hoy toca</h2><a class="btn-txt" href="#calendario">Ver agenda</a></div>
    <div style="margin:.3rem 0 1.1rem">${filasHoy.length ? filasHoy.join('') : '<p class="vacio">No hay nada planificado para hoy. <a href="#asistente">Planifica con el asistente</a></p>'}</div>
    <p class="titulo-grupo">Apuntar rápido</p>
    <div class="herr">
      <button type="button" id="reg">${ico('diana')} Marca física</button>
      <button type="button" id="peso">${ico('bascula')} Peso</button>
      <a href="#dieta">${ico('cubiertos')} Comida</a>
      ${est.nPreg ? `<a href="#test/rapido">${ico('test')} Test rápido</a>` : ''}
    </div>
    <section class="tarjeta semana">
      <div class="fila entre"><h2 style="margin:0">Tu semana</h2><span class="peq">desde el lunes ${deISO(sem.lunes).getDate()}</span></div>
      <div class="cuatro">
        <div class="t-man"><span class="ic">${ico('fuego')}</span><span><b>${plural(sem.racha, 'día', 'días')}</b><span class="peq">${sem.racha === 1 ? 'con algo hecho' : 'seguidos con algo hecho'}</span></span></div>
        <div class="t-cie"><span class="ic">${ico('test')}</span><span><b>${sem.tests}</b><span class="peq">${sem.tests === 1 ? 'test hecho' : 'tests hechos'}</span></span></div>
        <div class="t-men"><span class="ic">${ico('bascula')}</span><span><b>${sem.kilos != null ? `${sem.kilos > 0 && coma(sem.kilos) !== '0' ? '+' : ''}${coma(sem.kilos)} kg` : '—'}</b><span class="peq">${sem.kilos != null ? 'en una semana' : sem.pesadas ? 'falta una pesada anterior' : 'sin pesarte'}</span></span></div>
        <div class="t-mel"><span class="ic">${ico('diana')}</span><span><b>${sem.marcas}</b><span class="peq">${sem.marcas === 1 ? 'marca' : 'marcas'}${sem.records ? ` · ${plural(sem.records, 'récord', 'récords')}` : ''}</span></span></div>
      </div>
      ${sem.racha >= 2 && !sem.hoyActivo ? `<p class="peq" style="margin:.7rem 0 0">Llevas ${sem.racha} días seguidos: haz algo hoy para no cortar la racha.</p>` : ''}
    </section>`;

  main.querySelector('#actualizar').onclick = actualizarTodo;
  main.querySelector('#avisos').onclick = async e => {
    if (!e.target.closest('#sincronizar')) return;
    const r = await sincronizarCarpeta({ pedirPermiso: true }).catch(() => null);
    if (r?.estado !== 'ok') { location.hash = '#ajustes/sincro'; return; }
    parada = false;
    avisar(r.traidos ? `Sincronizado: ${plural(r.traidos, 'cambio recibido', 'cambios recibidos')}` : 'Sincronizado: no había cambios nuevos');
    if (main.isConnected) pantalla(main);
  };
  mirarSincro(main);
  main.querySelector('#reg').onclick = async () => { if (await registrarMarca()) pantalla(main); };
  main.querySelector('#peso').onclick = async () => { if (await apuntarPeso()) pantalla(main); };
  main.querySelectorAll('[data-bloque]').forEach(c => c.onchange = async () => { await alternarBloque(Number(c.dataset.bloque)); pantalla(main); });
}

export const etiquetaSema = e => ({ good: 'pasa la mínima con margen', warn: 'pasa la mínima por poco', bad: 'no llega a la mínima', none: 'sin marcas' }[e]);
