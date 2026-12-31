// Portadas de cada apartado: cabecera con el resumen en una tarjeta de su color y, debajo, sus subsecciones.
import { db } from '../db.js';
import { esc, estado, hoyISO, diasHasta, fechaLarga, fechaCorta, mayus, minimaDe, sumarDias, cuantos } from '../util.js';
import { ico } from '../iconos.js';
import { temasConDatos, resumenPruebas } from '../datos.js';
import { formatearMarca, estadoMarca, faltaPara, textoDiferencia } from '../pruebas.js';
import { sesionesDeHoy, semanaActual, empieza, guiadaEnCurso } from './entreno.js';
import { simulacroEnCurso } from './simfisico.js';
import { registrarMarca } from './fisico.js';
import { testAMedias, resumenTest } from './tests.js';
import { resumenHoy, apuntarPeso, misDatos } from './salud.js';
import * as S from '../salud.js';
import { todas as todasConv, estadoDe, proximosPlazos } from './convocatorias.js';
import { sinVer, leyesSinRecoger } from '../novedades.js';
import { registro, porCorregir } from '../cambios.js';
import { resumen as resumenA2 } from '../a2.js';
import { preparado } from '../escuchar.js';
import { resumen as resumenEscuchar } from './escuchar.js';
import { cabecera, pastilla, fila } from '../vista.js';
import { esRepaso, datosTests, colaFallos } from '../analisis.js';
import { coma } from '../graficas.js';

export { fila };
export const nota = v => v.toFixed(1).replace('.', ',');

// ---------- Cálculos que comparten Inicio y las portadas ----------
const PESO_TEMA = { dominado: 1, repasado: 0.6, primera: 0.25 };
export async function resumenEstudio() {
  const temas = await temasConDatos();
  const cuenta = e => temas.filter(t => t.estado === e).length;
  // Los repasos de falladas no cuentan para la nota media (solo llevan preguntas ya falladas)
  const intentos = (await db.todos('intentos')).filter(it => !esRepaso(it)).sort((x, y) => (y.fecha || '').localeCompare(x.fecha || '') || y.id - x.id);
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
    const falta = faltaPara(r.prueba, v, min);
    return { ...r, min, v, falta, est: estadoMarca(r.prueba, v, min, a.margenSemaforo) };
  });
  return { filas, aptas: filas.filter(f => f.est === 'good' || f.est === 'warn').length, avance: filas.reduce((s, f) => s + VALOR_SEMA[f.est], 0) / 4 };
}
export const textoEstado = f => ({ good: 'Apto', warn: 'Apto justo', none: 'Sin marcas' }[f.est] || `Faltan ${textoDiferencia(f.prueba, f.falta)}`);

// ===================== Estudiar =====================
export async function estudiar(main) {
  const [r, t, , a2] = await Promise.all([resumenEstudio(), datosTests(), registro(), resumenA2(), preparado()]);
  const corregir = porCorregir().length, leyes = leyesSinRecoger().length;
  const cola = colaFallos(t.intentos, t.banco), aMedias = testAMedias();
  const pct = Math.round(r.avance * 100);
  main.innerHTML = `
    ${cabecera({ titulo: 'Estudiar', sub: 'Temario oficial de agente: 40 temas', s: 'estudiar',
      accion: r.nPreg ? pastilla({ href: '#test/rapido', i: 'test', texto: 'Test rápido' }) : '',
      panel: `<div class="panel">
        <div class="panel-cab"><strong>Temario trabajado</strong><span>${pct} %</span></div>
        <div class="barra" role="progressbar" aria-label="Temario trabajado" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
        <p class="panel-sub">${r.dominados} dominado${r.dominados === 1 ? '' : 's'} · ${r.repasados} repasado${r.repasados === 1 ? '' : 's'} · ${r.primera} en primera vuelta</p>
        <div class="cajas4">
          <div class="caja"><span class="suave">Último test</span><b>${r.ultimo ? nota(r.ultimo.nota50) + ' / 50' : '—'}</b></div>
          <div class="caja"><span class="suave">Media (5 últimos)</span><b>${r.media != null ? nota(r.media) : '—'}</b></div>
          <div class="caja"><span class="suave">Preguntas</span><b>${r.nPreg}</b></div>
          <div class="caja"><span class="suave">Para aprobar</span><b>25 / 50</b></div>
        </div></div>` })}
    ${aMedias ? `<div class="aviso-caja">Tienes un test a medias: ${esc(resumenTest(aMedias))}. <a href="#examen">Continuar</a></div>` : ''}
    ${cola.length ? `<section class="tarjeta destacada t-cie">
      <div class="fila" style="flex-wrap:nowrap"><span class="grande-num">${cola.length}</span>
        <div class="espacio"><strong>${cola.length === 1 ? 'pregunta por repasar' : 'preguntas por repasar'}</strong>
          <p class="peq" style="margin:.1rem 0 0">Las falladas y en blanco vuelven hasta que las aciertes dos veces seguidas.</p></div></div>
      <a class="btn principal ancho" style="margin-top:.7rem" href="#test/fallos">${ico('sincro')} Repasar ${Math.min(10, cola.length)} ahora</a>
    </section>` : ''}
    <ul class="subs dos">
      ${fila({ href: '#teoria', i: 'libro', titulo: 'Temario', desc: 'Los 40 temas con contenido, apuntes y enlaces', dato: `${r.dominados}/40`, s: 'estudiar' })}
      ${fila({ href: '#escuchar', i: 'auriculares', titulo: 'Escuchar los temas', desc: resumenEscuchar(), s: 'estudiar' })}
      ${fila({ href: '#cambios', i: 'lapiz', titulo: 'Cambios en los temas', desc: corregir ? `${corregir} por corregir en tu copia impresa` : leyes ? 'Hay leyes que han cambiado' : 'Para corregir los que tengas impresos', s: 'estudiar' })}
      ${fila({ href: '#test', i: 'test', titulo: 'Tests', desc: 'Rápido, a medida o como el examen', dato: r.ultimo ? nota(r.ultimo.nota50) : '', s: 'tests' })}
      ${fila({ href: '#estadisticas', i: 'tendencia', titulo: 'Evolución de los tests', desc: 'Fallos por test, temas flojos y dudas', s: 'tests' })}
      ${fila({ href: '#supuestos', i: 'documento', titulo: 'Supuesto práctico', desc: 'Casos de examen, 1 hora cada uno', s: 'estudiar' })}
      ${fila({ href: '#valenciano', i: 'idioma', titulo: 'Valenciano', desc: 'Traducción, 30 minutos', s: 'estudiar' })}
    </ul>
    <p class="titulo-grupo">Permiso de moto</p>
    <ul class="subs">${fila({ href: '#a2', i: 'moto', titulo: 'Carnet A2', desc: 'Teórico, circuito y circulación', dato: a2, s: 'estudiar' })}</ul>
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
  const deHoy = await sesionesDeHoy(), ses = deHoy.find(s => !s.hecha), futuro = a.plan && empieza(a.plan);
  const enCurso = simulacroEnCurso(), guiada = guiadaEnCurso();
  main.innerHTML = `
    ${cabecera({ titulo: 'Físico', sub: `Mínimas de ${a.sexo === 'H' ? 'hombres' : 'mujeres'} · hay que ser apto en las cuatro`, s: 'fisico',
      accion: pastilla({ id: 'reg', texto: 'Marca' }),
      panel: `<div class="panel">
        <div class="panel-cab"><strong>Tus 4 pruebas</strong><span>${f.filas.some(x => x.v != null) ? `${f.aptas} de 4 aptas` : 'Sin marcas aún'}</span></div>
        <div class="cajas4">${f.filas.map(x => `<a class="caja" href="#prueba/${x.prueba.id}">
          <span class="suave">${esc(x.prueba.corto)}</span><b>${x.v != null ? formatearMarca(x.prueba, x.v) : '—'}</b>
          <span class="estado-mini ${x.est}">${textoEstado(x)}</span></a>`).join('')}</div></div>` })}
    ${a.plan ? `<section class="tarjeta">
        <p class="peq" style="margin:0">${futuro ? `El plan empieza el ${fechaLarga(futuro)}` : `Semana ${semanaActual(a.plan)} del plan`}</p>
        <h2 style="margin:.15rem 0 .6rem">${deHoy.length ? `Hoy: ${deHoy.map(s => esc(s.nombre) + (s.hecha ? ' ✓' : '')).join(' y ')}` : 'Hoy no hay sesión'}</h2>
        ${ses ? `<a class="btn principal ancho" href="#sesion/${ses.semana}/${ses.id}">Ver la sesión${deHoy.length > 1 ? ` de ${esc(ses.nombre.charAt(0).toLowerCase() + ses.nombre.slice(1))}` : ' de hoy'}</a>` : ''}
      </section>` : ''}
    ${guiada ? `<div class="aviso-caja">Tienes a medias «${esc(guiada.sesion.nombre)}», por el paso ${guiada.i + 1} de ${guiada.de}. <a href="#guiada">Continuar</a></div>` : ''}
    ${enCurso ? `<div class="aviso-caja">Tienes un simulacro físico ${enCurso.fase === 'fin' ? 'terminado y sin guardar' : 'a medias'}. <a href="#simulacro-fisico">${enCurso.fase === 'fin' ? 'Ver el resultado' : 'Continuar'}</a></div>` : ''}
    <ul class="subs dos">
      ${fila({ href: '#plan', i: 'calendario', titulo: 'Plan de entrenamiento', desc: a.plan ? 'Sesiones de la semana y personalizar' : 'Elige un plan y la app te guía', dato: a.plan ? `Sem. ${semanaActual(a.plan)}` : '', s: 'fisico' })}
      ${fila({ href: '#pruebas', i: 'tendencia', titulo: 'Mis pruebas', desc: 'Marcas, récords, gráficas y cuándo serás apto', dato: `${f.aptas}/4 aptas`, s: 'fisico' })}
      ${fila({ href: '#simulacro-fisico', i: 'crono', titulo: 'Simulacro físico', desc: 'Las 4 pruebas seguidas, como el examen', dato: enCurso ? enCurso.fase === 'fin' ? 'Sin guardar' : 'A medias' : '', s: 'fisico' })}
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
  const pesos = (await S.medidas()).filter(m => m.peso);
  const ritmo = S.ritmoReal(pesos);
  const TXT_MED = { good: 'Dentro', warn: 'Cerca del límite', bad: 'Fuera', none: '—' };
  const falta = sal.ult && s.pesoObjetivo ? s.pesoObjetivo - sal.ult.peso : null, logrado = S.objetivoLogrado(pesos);
  main.innerHTML = `
    ${cabecera({ titulo: 'Salud', sub: 'Peso, medidas y dieta para llegar en forma al reconocimiento', s: 'salud',
      accion: pastilla({ id: 'peso', texto: 'Peso' }),
      panel: `<div class="panel">
        <div class="panel-cab"><strong>Tu peso</strong><span>${ritmo == null ? '' : `${ritmo > 0 && coma(ritmo) !== '0' ? '+' : ''}${coma(ritmo)} kg por semana`}</span></div>
        <div class="cajas4">
          <div class="caja"><span class="suave">Peso${sal.ult ? ` (${sal.ult.fecha === hoyISO() ? 'hoy' : fechaCorta(sal.ult.fecha)})` : ''}</span><b>${sal.ult ? coma(sal.ult.peso) + ' kg' : '—'}</b></div>
          <div class="caja"><span class="suave">Objetivo</span><b>${s.pesoObjetivo ? coma(s.pesoObjetivo) + ' kg' : '—'}</b>
            ${falta != null ? `<span class="estado-mini ${logrado ? 'good' : ''}">${logrado ? 'Conseguido' : `A ${coma(Math.abs(falta))} kg`}</span>` : ''}</div>
          <div class="caja"><span class="suave">Comido hoy</span><b>${sal.kcal}${sal.c ? ` / ${sal.c.objetivo}` : ''} kcal</b></div>
          <div class="caja"><span class="suave">Reconocimiento</span><b>${rango ? TXT_MED[med] : 'Faltan datos'}</b>
            ${rango && med !== 'none' ? `<span class="estado-mini ${med}">${med === 'good' ? 'Apto' : med === 'warn' ? 'Ojo' : 'No apto'}</span>` : ''}</div>
        </div></div>` })}
    ${!s.altura ? '<div class="aviso-caja">Pon tu altura y tus datos para ver el límite de peso del reconocimiento médico y tus calorías. <button class="btn chico" id="datos2">Poner mis datos</button></div>' : ''}
    <ul class="subs dos">
      ${fila({ href: '#peso', i: 'bascula', titulo: 'Peso y medidas', desc: 'Gráfica con previsión, límite médico, cintura y fotos', s: 'salud' })}
      ${fila({ href: '#dieta', i: 'cubiertos', titulo: 'Dieta', desc: 'Lo que comes cada día y sus calorías', dato: sal.c ? `${Math.max(0, sal.c.objetivo - sal.kcal)} kcal libres` : '', s: 'salud' })}
      ${fila({ i: 'usuario', titulo: 'Mis datos', desc: 'Altura, año de nacimiento, actividad y objetivo', id: 'datos', s: 'salud' })}
    </ul>`;
  const repintar = () => salud(main);
  main.querySelector('#peso').onclick = async () => { if (await apuntarPeso()) repintar(); };
  main.querySelectorAll('#datos, #datos2').forEach(b => b.onclick = async () => { if (await misDatos()) repintar(); });
}

// ===================== Agenda =====================
export async function agenda(main) {
  const a = estado.ajustes, hoy = hoyISO();
  const d = diasHasta(a.fechaExamen);
  const bloques = await db.todos('bloques');
  const deHoy = bloques.filter(b => b.fecha === hoy), ses = await sesionesDeHoy(), nHoy = deHoy.length + ses.length;
  const fin = sumarDias(hoy, 6);
  const semana = bloques.filter(b => b.fecha >= hoy && b.fecha <= fin);
  const horas = Math.round(semana.reduce((s, b) => s + (b.minutos || 0), 0) / 6) / 10;
  const conv = await todasConv();
  const abiertas = conv.filter(c => estadoDe(c) === 'abierta').length;
  const plazos = await proximosPlazos();
  const nuevas = sinVer().length;
  main.innerHTML = `
    ${cabecera({ titulo: 'Agenda', sub: mayus(fechaLarga(hoy)), s: 'agenda',
      accion: pastilla({ href: '#calendario', i: 'calendario', texto: 'Calendario' }),
      panel: `<div class="panel">
        ${d == null ? '<p style="margin:.1rem .2rem .2rem"><a href="#ajustes/datos">Pon la fecha del examen</a></p>'
          : d >= 0 ? `<p style="margin:0 .2rem">${d ? `<span class="grande">${d}</span> <span>día${d === 1 ? '' : 's'} para el examen</span>` : '<span class="grande">Hoy es el examen</span>'}</p><p class="panel-sub" style="margin-top:0">${mayus(fechaLarga(a.fechaExamen))} (${fechaCorta(a.fechaExamen)})</p>`
          : '<p style="margin:.1rem .2rem .2rem">La fecha del examen ya ha pasado</p>'}
        <div class="cajas4">
          <div class="caja"><span class="suave">Hoy</span><b>${cuantos(nHoy, 'tarea')}</b></div>
          <div class="caja"><span class="suave">Hechas hoy</span><b>${deHoy.filter(b => b.hecho).length + ses.filter(s => s.hecha).length}</b></div>
          <div class="caja"><span class="suave">Próximos 7 días</span><b>${String(horas).replace('.', ',')} h</b></div>
          <div class="caja"><span class="suave">Plazos abiertos</span><b>${abiertas}</b></div>
        </div></div>` })}
    <ul class="subs dos">
      ${fila({ href: '#calendario', i: 'calendario', titulo: 'Calendario', desc: 'Estudio y entrenos por días, avisos en el móvil', dato: nHoy ? `${nHoy} hoy` : '', s: 'agenda' })}
      ${fila({ href: '#asistente', i: 'chispa', titulo: 'Asistente de estudio', desc: 'Reparte los temas hasta el examen', s: 'agenda' })}
      ${fila({ href: '#convocatorias', i: 'megafono', titulo: 'Convocatorias', desc: 'Oposiciones de agente, bolsas de interinos y plazos', dato: abiertas ? `${abiertas} abierta${abiertas > 1 ? 's' : ''}` : '', s: 'conv' })}
      ${fila({ href: '#noticias', i: 'noticias', titulo: 'Noticias', desc: 'Tu oposición, plazos nuevos y leyes que cambian', dato: nuevas ? `${nuevas} nueva${nuevas > 1 ? 's' : ''}` : '', s: 'agenda' })}
    </ul>
    ${plazos.length ? `<p class="titulo-grupo">Próximos plazos de lo que sigues</p>
      <section class="tarjeta"><ul class="lista">${plazos.slice(0, 4).map(x => {
        const dd = diasHasta(x.fecha);
        return `<li><a href="#convocatorias/${esc(encodeURIComponent(x.c.id))}"><span class="sema ${dd <= 3 ? 'bad' : dd <= 10 ? 'warn' : 'good'}" role="img" aria-label="${dd <= 3 ? 'urgente' : dd <= 10 ? 'pronto' : 'con tiempo'}"></span>
          <span class="espacio"><strong>${esc(x.que.length > 70 ? x.que.slice(0, 68) + '…' : x.que)}</strong> · ${esc(x.c.organismo || x.c.titulo)}</span><span class="peq">${dd === 0 ? 'hoy' : dd === 1 ? 'mañana' : `en ${dd} días`}</span></a></li>`;
      }).join('')}</ul></section>` : ''}`;
}
