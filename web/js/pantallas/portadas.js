// Portadas de cada apartado: cabecera de color con el resumen y, debajo, sus subsecciones.
import { db } from '../db.js';
import { esc, estado, hoyISO, diasHasta, fechaLarga, fechaCorta, mayus, minimaDe, sumarDias } from '../util.js';
import { ico } from '../iconos.js';
import { temasConDatos, resumenPruebas } from '../datos.js';
import { formatearMarca, estadoMarca } from '../pruebas.js';
import { sesionDeHoy, semanaActual } from './entreno.js';
import { simulacroEnCurso } from './simfisico.js';
import { registrarMarca } from './fisico.js';
import { resumenHoy, registrarMedida, misDatos } from './salud.js';
import * as S from '../salud.js';
import { todas as todasConv, estadoDe, proximosPlazos } from './convocatorias.js';

const n1 = v => (Math.round(v * 10) / 10).toLocaleString('es-ES', { maximumFractionDigits: 1 });
export const nota = v => v.toFixed(1).replace('.', ',');

// Una fila de subsección: icono de color, nombre, una línea de qué hay dentro y, si hay, un dato
export const fila = ({ href, i, titulo, desc = '', dato = '', s = '', id = '' }) => {
  const dentro = `<span class="ic">${ico(i)}</span><span class="txt"><strong>${titulo}</strong>${desc ? `<span>${desc}</span>` : ''}</span>${dato ? `<span class="dato">${dato}</span>` : ''}${ico('derecha', 'flecha')}`;
  return `<li class="${s ? 's-' + s : ''}">${href ? `<a href="${href}">${dentro}</a>` : `<button type="button" id="${id}">${dentro}</button>`}</li>`;
};

// ---------- Cálculos que comparten Inicio y las portadas ----------
const PESO_TEMA = { dominado: 1, repasado: 0.6, primera: 0.25 };
export async function resumenEstudio() {
  const temas = await temasConDatos();
  const cuenta = e => temas.filter(t => t.estado === e).length;
  const intentos = (await db.todos('intentos')).sort((x, y) => y.id - x.id);
  const ult5 = intentos.slice(0, 5);
  return {
    dominados: cuenta('dominado'), repasados: cuenta('repasado'), primera: cuenta('primera'),
    avance: temas.reduce((s, t) => s + (PESO_TEMA[t.estado] || 0), 0) / 40,
    ultimo: intentos[0] || null,
    media: ult5.length ? ult5.reduce((s, it) => s + it.nota50, 0) / ult5.length : null,
    nPreg: (await db.todos('preguntas')).length,
  };
}
const VALOR_SEMA = { good: 1, warn: 0.75, bad: 0.25, none: 0 };
export async function resumenFisico() {
  const a = estado.ajustes;
  const filas = (await resumenPruebas()).map(r => {
    const min = minimaDe(r.prueba.id), v = r.ultima?.valor;
    return { ...r, min, v, est: estadoMarca(r.prueba, v, min, a.margenSemaforo) };
  });
  return { filas, aptas: filas.filter(f => f.est === 'good' || f.est === 'warn').length, avance: filas.reduce((s, f) => s + VALOR_SEMA[f.est], 0) / 4 };
}
const TXT_SEMA = { good: 'Apto', warn: 'Apto justo', bad: 'No llega', none: 'Sin marcas' };

function cabeceraSimple(titulo, sub, extra = '', boton = '', s = '') {
  return `<header class="cabecera${s ? ' s-' + s : ''}">
    <div class="cab-sup"><h1>${titulo}</h1>${boton}</div>
    ${sub ? `<p class="suave" style="margin:.2rem 0 0">${sub}</p>` : ''}
    ${extra}</header>`;
}

// ===================== Estudiar =====================
export async function estudiar(main) {
  const r = await resumenEstudio();
  const pct = Math.round(r.avance * 100);
  main.innerHTML = `
    ${cabeceraSimple('Estudiar', 'Temario oficial de agente: 40 temas en 7 grupos', `
      <div class="fila entre suave" style="margin-top:.8rem"><span>Temario trabajado</span><strong style="color:var(--cab-texto)">${pct} %</strong></div>
      <div class="barra" role="progressbar" aria-label="Temario trabajado" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
      <p class="suave" style="margin:.35rem 0 0">${r.dominados} dominado${r.dominados === 1 ? '' : 's'} · ${r.repasados} repasado${r.repasados === 1 ? '' : 's'} · ${r.primera} en primera vuelta</p>
      <div class="cajas4">
        <div class="caja"><span class="suave">Último test</span><b>${r.ultimo ? nota(r.ultimo.nota50) + ' / 50' : '—'}</b></div>
        <div class="caja"><span class="suave">Media (5 últimos)</span><b>${r.media != null ? nota(r.media) : '—'}</b></div>
        <div class="caja"><span class="suave">Preguntas</span><b>${r.nPreg}</b></div>
        <div class="caja"><span class="suave">Para aprobar</span><b>25 / 50</b></div>
      </div>`,
      r.nPreg ? `<a class="btn principal chico" href="#test/rapido">${ico('test')} Test rápido</a>` : '', 'estudiar')}
    <ul class="subs dos">
      ${fila({ href: '#teoria', i: 'libro', titulo: 'Temario', desc: 'Los 40 temas con contenido, apuntes y enlaces', dato: `${r.dominados}/40`, s: 'estudiar' })}
      ${fila({ href: '#test', i: 'test', titulo: 'Tests', desc: 'Rápido, a medida o formato examen', dato: r.ultimo ? nota(r.ultimo.nota50) : '', s: 'tests' })}
      ${fila({ href: '#supuestos', i: 'documento', titulo: 'Supuesto práctico', desc: 'Casos de examen, 1 hora cada uno', s: 'estudiar' })}
      ${fila({ href: '#valenciano', i: 'idioma', titulo: 'Valenciano', desc: 'Traducción, 30 minutos', s: 'estudiar' })}
      ${fila({ href: '#estadisticas', i: 'grafica', titulo: 'Estadísticas', desc: 'Evolución de notas y temas flojos', s: 'tests' })}
    </ul>
    <p class="titulo-grupo">Herramientas</p>
    <div class="herr">
      <a href="#banco">${ico('banco')} Banco de preguntas</a>
      <a href="#exportar/nuevo">${ico('descarga')} Exportar temas a PDF</a>
    </div>`;
}

// ===================== Físico =====================
export async function fisico(main) {
  const a = estado.ajustes;
  const f = await resumenFisico();
  const ses = await sesionDeHoy();
  const enCurso = simulacroEnCurso();
  main.innerHTML = `
    ${cabeceraSimple('Físico', `Mínimas de ${a.sexo === 'H' ? 'hombres' : 'mujeres'} · hay que ser apto en las cuatro`, `
      <div class="cajas4">${f.filas.map(x => `<a class="caja" href="#prueba/${x.prueba.id}">
        <span class="suave">${esc(x.prueba.corto)}</span><b>${x.v != null ? formatearMarca(x.prueba, x.v) : '—'}</b>
        <span class="suave ${x.est === 'good' || x.est === 'warn' ? 'ok' : ''}">${TXT_SEMA[x.est]}</span></a>`).join('')}</div>`,
      `<button class="btn principal chico" id="reg">${ico('mas')} Marca</button>`, 'fisico')}
    ${a.plan ? `<section class="tarjeta s-fisico" style="border-color:color-mix(in srgb, var(--s-fisico) 35%, var(--borde))">
        <p class="peq" style="margin:0">Plan de entrenamiento · semana ${semanaActual(a.plan)}</p>
        <h2 style="margin:.2rem 0 .5rem">${ses ? `Hoy: ${esc(ses.nombre)}${ses.hecha ? ' ✓' : ''}` : 'Hoy no hay sesión'}</h2>
        ${ses && !ses.hecha ? `<a class="btn principal ancho" href="#sesion/${ses.semana}/${ses.id}">Ver la sesión de hoy</a>` : ''}
      </section>` : ''}
    ${enCurso ? '<div class="aviso-caja">Tienes un simulacro físico a medias. <a href="#simulacro-fisico">Continuar</a></div>' : ''}
    <ul class="subs dos">
      ${fila({ href: '#plan', i: 'calendario', titulo: 'Plan de entrenamiento', desc: a.plan ? 'Sesiones de la semana y personalizar' : 'Elige un plan y la app te guía', dato: a.plan ? `Sem. ${semanaActual(a.plan)}` : '', s: 'fisico' })}
      ${fila({ href: '#pruebas', i: 'diana', titulo: 'Mis pruebas', desc: 'Marcas, mejor marca y gráficas', dato: `${f.aptas}/4 aptas`, s: 'fisico' })}
      ${fila({ href: '#simulacro-fisico', i: 'crono', titulo: 'Simulacro físico', desc: 'Las 4 pruebas seguidas, como el examen', dato: enCurso ? 'A medias' : '', s: 'fisico' })}
      ${fila({ href: '#historial', i: 'historial', titulo: 'Historial de entrenos', desc: 'Lo que has entrenado, por meses', s: 'fisico' })}
      ${fila({ href: '#ejercicios', i: 'lista', titulo: 'Ejercicios', desc: 'Cómo se hace cada uno y crear los tuyos', s: 'fisico' })}
      ${fila({ href: '#importar', i: 'reloj', titulo: 'Importar del reloj', desc: 'Archivos .fit, .tcx o .gpx', s: 'fisico' })}
    </ul>`;
  main.querySelector('#reg').onclick = async () => { if (await registrarMarca()) fisico(main); };
}

// ===================== Salud =====================
export async function salud(main) {
  const sal = await resumenHoy();
  const s = S.datosSalud();
  const rango = S.rangoMedico(s.altura, s.atletico);
  const med = S.estadoMedico(sal.ult?.peso, rango);
  const TXT_MED = { good: 'Dentro', warn: 'Cerca del límite', bad: 'Fuera', none: '—' };
  main.innerHTML = `
    ${cabeceraSimple('Salud', 'Peso, medidas y dieta para llegar en forma al reconocimiento médico', `
      <div class="cajas4">
        <div class="caja"><span class="suave">Peso${sal.ult ? ` (${sal.ult.fecha === hoyISO() ? 'hoy' : fechaCorta(sal.ult.fecha)})` : ''}</span><b>${sal.ult ? n1(sal.ult.peso) + ' kg' : '—'}</b></div>
        <div class="caja"><span class="suave">Objetivo</span><b>${s.pesoObjetivo ? n1(s.pesoObjetivo) + ' kg' : '—'}</b></div>
        <div class="caja"><span class="suave">Comido hoy</span><b>${sal.kcal}${sal.c ? ` / ${sal.c.objetivo}` : ''} kcal</b></div>
        <div class="caja"><span class="suave">Reconocimiento</span><b class="${med === 'good' ? 'ok' : ''}">${rango ? TXT_MED[med] : 'Faltan datos'}</b></div>
      </div>`,
      `<button class="btn principal chico" id="peso">${ico('mas')} Peso</button>`, 'salud')}
    ${!s.altura ? '<div class="aviso-caja">Pon tu altura y tus datos para ver el límite de peso del reconocimiento médico y tus calorías. <button class="btn chico" id="datos2">Poner mis datos</button></div>' : ''}
    <ul class="subs dos">
      ${fila({ href: '#peso', i: 'bascula', titulo: 'Peso y medidas', desc: 'Gráfica, límite médico, cintura, fotos e historial', s: 'salud' })}
      ${fila({ href: '#dieta', i: 'cubiertos', titulo: 'Dieta', desc: 'Lo que comes cada día y sus calorías', dato: sal.c ? `${Math.max(0, sal.c.objetivo - sal.kcal)} kcal libres` : '', s: 'salud' })}
      ${fila({ i: 'usuario', titulo: 'Mis datos', desc: 'Altura, año de nacimiento, actividad y objetivo', id: 'datos', s: 'salud' })}
    </ul>`;
  const repintar = () => salud(main);
  main.querySelector('#peso').onclick = async () => { if (await registrarMedida()) repintar(); };
  main.querySelectorAll('#datos, #datos2').forEach(b => b.onclick = async () => { if (await misDatos()) repintar(); });
}

// ===================== Agenda =====================
export async function agenda(main) {
  const a = estado.ajustes, hoy = hoyISO();
  const d = diasHasta(a.fechaExamen);
  const bloques = await db.todos('bloques');
  const deHoy = bloques.filter(b => b.fecha === hoy);
  const fin = sumarDias(hoy, 6);
  const semana = bloques.filter(b => b.fecha >= hoy && b.fecha <= fin);
  const horas = Math.round(semana.reduce((s, b) => s + (b.minutos || 0), 0) / 6) / 10;
  const conv = await todasConv();
  const abiertas = conv.filter(c => estadoDe(c) === 'abierta').length;
  const plazos = await proximosPlazos();
  main.innerHTML = `
    ${cabeceraSimple('Agenda', mayus(fechaLarga(hoy)), `
      <p style="margin:.7rem 0 0">${d == null ? '<a href="#ajustes/datos">Pon la fecha del examen</a>' : d >= 0 ? `<span class="grande">${d}</span> <span class="suave">días para el examen (${fechaCorta(a.fechaExamen)})</span>` : '<span class="suave">La fecha del examen ya ha pasado</span>'}</p>
      <div class="cajas4">
        <div class="caja"><span class="suave">Hoy</span><b>${deHoy.length} tarea${deHoy.length === 1 ? '' : 's'}</b></div>
        <div class="caja"><span class="suave">Hechas hoy</span><b>${deHoy.filter(b => b.hecho).length}</b></div>
        <div class="caja"><span class="suave">Próximos 7 días</span><b>${String(horas).replace('.', ',')} h</b></div>
        <div class="caja"><span class="suave">Plazos abiertos</span><b>${abiertas}</b></div>
      </div>`, '', 'agenda')}
    <ul class="subs dos">
      ${fila({ href: '#calendario', i: 'calendario', titulo: 'Calendario', desc: 'Estudio y entrenos por días, avisos en el móvil', dato: deHoy.length ? `${deHoy.length} hoy` : '', s: 'agenda' })}
      ${fila({ href: '#asistente', i: 'chispa', titulo: 'Asistente de estudio', desc: 'Reparte los temas hasta el examen', s: 'agenda' })}
      ${fila({ href: '#convocatorias', i: 'megafono', titulo: 'Convocatorias', desc: 'Oposiciones de agente, bolsas de interinos y plazos', dato: abiertas ? `${abiertas} abierta${abiertas > 1 ? 's' : ''}` : '', s: 'conv' })}
    </ul>
    ${plazos.length ? `<p class="titulo-grupo">Próximos plazos de lo que sigues</p>
      <section class="tarjeta"><ul class="lista">${plazos.slice(0, 4).map(x => {
        const dd = diasHasta(x.fecha);
        return `<li><a href="#convocatorias"><span class="sema ${dd <= 3 ? 'bad' : dd <= 10 ? 'warn' : 'good'}" role="img" aria-label="${dd <= 3 ? 'urgente' : dd <= 10 ? 'pronto' : 'con tiempo'}"></span>
          <span class="espacio"><strong>${esc(x.que.length > 70 ? x.que.slice(0, 68) + '…' : x.que)}</strong> · ${esc(x.c.organismo || x.c.titulo)}</span><span class="peq">${dd === 0 ? 'hoy' : dd === 1 ? 'mañana' : `en ${dd} días`}</span></a></li>`;
      }).join('')}</ul></section>` : ''}`;
}
