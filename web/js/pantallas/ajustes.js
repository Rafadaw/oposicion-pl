// Ajustes y primer arranque
import { borrarFotos } from '../salud.js';
import { olvidarTodo as olvidarAudios } from '../escuchar.js';
import { db, exportarTodo, importarTodo, AJUSTES_DEFECTO, ALMACENES } from '../db.js';
import * as sincro from '../sincro.js';
import { esc, estado, cambiarAjustes, avisar, confirmar, descargar, elegirArchivo, hoyISO, aISO, fechaCorta, cuantos, cargarAjustes, aplicarApariencia, fondoDe, colorDe, contrasteDe } from '../util.js';
import { PRUEBAS, formatearMarca, parsearMarca, marcaValida } from '../pruebas.js';
import { ico } from '../iconos.js';
import { fila, cabecera } from '../vista.js';
import { reponerPreguntasApp } from '../preguntas.js';
import { actualizarTodo, versionInstalada } from '../actualizar.js';
import { misDatos } from './salud.js';
import * as S from '../salud.js';

// Lo que se escribe en una casilla de números, dentro de lo que se admite. Si no se entiende, se queda lo que había
function numeroDe(e, min, max, antes) {
  const n = e.value.trim() === '' ? NaN : Math.round(Number(e.value));
  return e.value = isNaN(n) ? antes : Math.min(max, Math.max(min, n));
}

const TAMANOS = [[90, 'Pequeño'], [100, 'Normal'], [115, 'Grande'], [130, 'Muy grande']];
// Fondos: [id, nombre, fondo de la muestra, colores de muestra]
const PASTEL = ['#E9E5FC', '#FCE4D8', '#D9F1E5', '#FFF0CC'];
const FONDOS = [
  ['auto', 'Automático', 'linear-gradient(135deg, #FAF7F2 50%, #1D2233 50%)', PASTEL],
  ['crema', 'Crema', '#FAF7F2', PASTEL],
  ['noche', 'Noche pastel', '#1D2233', PASTEL],
  ['oscuro', 'Oscuro', '#15171C', ['#2E3243', '#3A2E2A', '#25352E', '#3A3420']],
  ['clasico', 'Azul noche', '#F4F6F9', ['#0C447C', '#0C447C', '#DCD9F4', '#F4DED4']],
];
const COLORES = [['lavanda', 'Lavanda', '#6A5FD8'], ['menta', 'Menta', '#2C9A6A'], ['melocoton', 'Melocotón', '#D46A3C'], ['cielo', 'Cielo', '#3A86D6'], ['rosa', 'Rosa', '#D2517E']];
export const nombreApariencia = a => `${(FONDOS.find(f => f[0] === fondoDe(a)) || FONDOS[0])[1]} · ${(COLORES.find(c => c[0] === colorDe(a)) || COLORES[0])[1]}`;

const sinUnidad = (p, v) => formatearMarca(p, v).replace(/ (s|m)$/, '');

function bloqueApariencia(a) {
  const i = TAMANOS.findIndex(t => t[0] === a.tamano);
  const fondo = fondoDe(a), color = colorDe(a), contraste = !!contrasteDe(a);
  const interruptor = (id, on, titulo, txt) => `<button type="button" class="interruptor" role="switch" id="${id}" aria-checked="${on}">
    <span class="txt"><strong>${titulo}</strong><span>${txt}</span></span><span class="pista-sw" aria-hidden="true"></span></button>`;
  return `
    <h3 style="margin-top:0">Fondo</h3>
    <div class="fondos" role="group" aria-label="Fondo">${FONDOS.map(([k, v, bg, cs]) => `<button type="button" data-fondo="${k}" aria-pressed="${fondo === k}">
      <span class="muestra" style="background:${bg}">${cs.map(c => `<i style="background:${c}"></i>`).join('')}</span><span>${v}</span></button>`).join('')}</div>
    <p class="peq">Noche pastel: fondo oscuro con las secciones en colores claros. Automático: crema de día y noche pastel cuando el aparato está en modo oscuro. Azul noche: el diseño de la versión anterior.</p>
    ${contraste ? '<p class="peq"><strong>Con el alto contraste puesto, el fondo es siempre blanco.</strong></p>' : ''}
    <h3>Color de acento</h3>
    <div class="colores" role="group" aria-label="Color de acento">${COLORES.map(([k, v, c]) => `<button type="button" data-color="${k}" aria-pressed="${color === k}"><i style="background:${c}"></i>${v}</button>`).join('')}</div>
    <p class="peq">Es el color de Inicio y de los botones generales. Cada apartado conserva el suyo: Estudiar lavanda, Tests cielo, Físico melocotón, Salud menta y Agenda amarillo.</p>
    <h3>Letra</h3>
    <div class="chips" role="group" aria-label="Letra">
      <button type="button" class="chip letra-redonda" data-letra="redonda" aria-pressed="${a.letra !== 'clasica'}">Redondeada</button>
      <button type="button" class="chip letra-clasica" data-letra="clasica" aria-pressed="${a.letra === 'clasica'}">Clásica</button></div>
    <h3>Tamaño del texto</h3>
    <div class="fila">
      <button class="btn" id="menos" aria-label="Reducir tamaño" ${i <= 0 ? 'disabled' : ''}>A−</button>
      <strong style="min-width:9rem;text-align:center" aria-live="polite">${TAMANOS[i]?.[1] || 'Normal'} · ${a.tamano} %</strong>
      <button class="btn" id="mas" aria-label="Aumentar tamaño" ${i >= TAMANOS.length - 1 ? 'disabled' : ''}>A+</button>
    </div>
    <p class="peq">También respeta el tamaño de letra del sistema y el zoom del navegador (Ctrl + / Ctrl −).</p>
    ${interruptor('contraste', contraste, 'Alto contraste', 'Negro sobre blanco, para leer con mucha luz')}
    ${interruptor('anim', !!a.reducirAnimaciones, 'Reducir animaciones', 'Quita los movimientos de la pantalla')}
    <p class="titulo-grupo">Vista previa</p>
    <div class="mosaico" style="margin:0 0 .7rem" aria-hidden="true">
      <div class="tesela s-estudiar" style="min-height:5.4rem"><span class="badge">${ico('libro')}</span><span class="tesela-enlace"><strong>Estudiar</strong><span>3 de 40 dominados</span></span></div>
      <div class="tesela s-fisico" style="min-height:5.4rem"><span class="badge">${ico('pesa')}</span><span class="tesela-enlace"><strong>Físico</strong><span>3 de 4 aptas</span></span></div>
      <div class="tesela s-salud" style="min-height:5.4rem"><span class="badge">${ico('corazon')}</span><span class="tesela-enlace"><strong>Salud</strong><span>81,2 kg</span></span></div>
    </div>
    <div class="fila"><span class="sema good" aria-hidden="true"></span><strong>60 m</strong> · 9,6 s <span class="espacio"></span><button class="btn principal chico" tabindex="-1" aria-hidden="true">Botón</button></div>`;
}

function enlazarApariencia(cont, repintar) {
  const a = estado.ajustes;
  const i = TAMANOS.findIndex(t => t[0] === a.tamano);
  const cambiar = async c => { await cambiarAjustes(c); repintar(); };
  cont.querySelector('#menos').onclick = () => cambiar({ tamano: TAMANOS[Math.max(0, i - 1)][0] });
  cont.querySelector('#mas').onclick = () => cambiar({ tamano: TAMANOS[Math.min(TAMANOS.length - 1, i + 1)][0] });
  cont.querySelectorAll('[data-fondo]').forEach(b => b.onclick = () => cambiar({ fondo: b.dataset.fondo }));
  cont.querySelectorAll('[data-color]').forEach(b => b.onclick = () => cambiar({ color: b.dataset.color }));
  cont.querySelectorAll('[data-letra]').forEach(b => b.onclick = () => cambiar({ letra: b.dataset.letra }));
  cont.querySelector('#contraste').onclick = () => cambiar({ contraste: !contrasteDe(a) });
  cont.querySelector('#anim').onclick = () => cambiar({ reducirAnimaciones: !a.reducirAnimaciones });
}

// ======================= Primer arranque =======================
export async function bienvenida(main) {
  const a = estado.ajustes;
  main.innerHTML = `
    <h1>Bienvenido</h1>
    <p class="sub">Tres datos para empezar. Todo se guarda solo en este dispositivo y se puede cambiar luego en Ajustes.</p>
    <section class="tarjeta">
      <h2 style="margin-top:0">1. Marcas mínimas</h2>
      <p>Las marcas de las pruebas físicas cambian según el sexo:</p>
      <div class="chips" role="group" aria-label="Marcas de">
        <button class="chip" data-sexo="H" aria-pressed="${a.sexo === 'H'}">Hombres</button>
        <button class="chip" data-sexo="M" aria-pressed="${a.sexo === 'M'}">Mujeres</button></div>
      <p class="peq" id="resumen-min"></p>
    </section>
    <section class="tarjeta">
      <h2 style="margin-top:0">2. Fecha del examen</h2>
      <label class="campo"><span>Fecha aproximada (la cambiarás cuando se publique)</span><input type="date" id="fecha" value="${a.fechaExamen}" min="${hoyISO()}"></label>
      <label class="campo"><span>Horas de estudio a la semana</span><input type="number" id="horas" min="1" max="60" value="${a.horasSemana}"></label>
      <label class="campo"><span>Tu nombre (opcional, para saludarte en Inicio)</span><input id="nombre" maxlength="30" autocomplete="given-name" value="${esc(a.nombre || '')}"></label>
    </section>
    <section class="tarjeta">
      <h2 style="margin-top:0">3. Cómo quieres verla</h2>
      <div id="apariencia"></div>
    </section>
    <button class="btn principal ancho" id="empezar">Empezar</button>
    <p class="peq" style="text-align:center;margin-top:1rem">¿Ya la usabas en otro dispositivo? <button class="btn-txt" id="restaurar">Restaurar una copia</button></p>`;

  const pintarMin = () => {
    main.querySelector('#resumen-min').textContent = PRUEBAS.map(p => `${p.corto}: ${formatearMarca(p, p.minima[estado.ajustes.sexo])}`).join(' · ');
    main.querySelectorAll('[data-sexo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sexo === estado.ajustes.sexo));
  };
  const pintarAp = () => { const c = main.querySelector('#apariencia'); c.innerHTML = bloqueApariencia(estado.ajustes); enlazarApariencia(c, pintarAp); };
  pintarMin(); pintarAp();
  main.querySelectorAll('[data-sexo]').forEach(b => b.onclick = async () => { await cambiarAjustes({ sexo: b.dataset.sexo }); pintarMin(); });
  main.querySelector('#empezar').onclick = async () => {
    await cambiarAjustes({ fechaExamen: main.querySelector('#fecha').value, horasSemana: numeroDe(main.querySelector('#horas'), 1, 60, 10), nombre: main.querySelector('#nombre').value.trim(), configurado: true });
    location.replace('#hoy');      // «atrás» ya no vuelve a la bienvenida
  };
  main.querySelector('#restaurar').onclick = restaurar;
}

// ======================= Ajustes =======================
const APARTADOS = {
  datos: 'Mis datos', apariencia: 'Apariencia', pruebas: 'Pruebas físicas',
  sincro: 'Sincronizar PC y móvil', copia: 'Copia de seguridad', version: 'Versión de la app',
};
let apartado = '';   // se conserva al repintar desde dentro (pantalla(main) sin parámetros)

export async function pantalla(main, params) {
  if (params) apartado = APARTADOS[params[0]] ? params[0] : '';
  if (!apartado) return portada(main);
  const a = estado.ajustes;
  const n = { marcas: (await db.todos('marcas')).length, preguntas: (await db.todos('preguntas')).length, intentos: (await db.todos('intentos')).length, bloques: (await db.todos('bloques')).length };
  main.innerHTML = `
    ${cabecera({ titulo: APARTADOS[apartado], volver: '#ajustes', textoVolver: 'Volver a Ajustes', s: 'ajustes' })}
    <section class="tarjeta" data-sub="datos">
      <h2 style="margin-top:0">Tú, el examen y el estudio</h2>
      <label class="campo"><span>Tu nombre (opcional, para saludarte en Inicio)</span><input id="nombre" data-solo maxlength="30" autocomplete="given-name" value="${esc(a.nombre || '')}"></label>
      <span class="peq">Marcas mínimas de</span>
      <div class="chips" role="group" aria-label="Marcas de" style="margin:.3rem 0">
        <button class="chip" data-sexo="H" aria-pressed="${a.sexo === 'H'}">Hombres</button>
        <button class="chip" data-sexo="M" aria-pressed="${a.sexo === 'M'}">Mujeres</button></div>
      <div class="fila">
        <label class="campo" style="flex:1 1 12rem"><span>Fecha del examen</span><input type="date" id="fecha" data-solo value="${a.fechaExamen}"></label>
        <label class="campo" style="flex:1 1 9rem"><span>Horas de estudio a la semana</span><input type="number" id="horas" data-solo min="1" max="60" value="${a.horasSemana}"></label>
      </div>
    </section>
    <section class="tarjeta" data-sub="datos">
      <div class="fila entre"><h2 style="margin:0">Datos de salud</h2><button class="btn chico" id="cambiar-salud">Cambiar</button></div>
      ${datosSaludHTML()}
      <p class="peq">Con la altura se calcula el peso que admite el reconocimiento médico, y con el resto, las calorías de la dieta. Para corregir o borrar una pesada: <a href="#peso">Peso y medidas</a> → Historial → Editar.</p>
    </section>
    <section class="tarjeta" data-sub="pruebas">
      <h2 style="margin-top:0">Semáforo y marcas mínimas</h2>
      <label class="campo"><span>Semáforo ámbar si pasas la mínima por menos de</span>
        <div class="fila"><input type="number" id="margen" data-solo min="0" max="30" value="${a.margenSemaforo}" style="max-width:6rem"> %</div></label>
      <details><summary style="cursor:pointer">Marcas mínimas (por si cambian en una convocatoria)</summary>
        <table class="tabla" style="margin-top:.5rem"><thead><tr><th>Prueba</th><th>Hombres</th><th>Mujeres</th></tr></thead><tbody>
        ${PRUEBAS.map(p => { const m = (a.minimas && a.minimas[p.id]) || p.minima; return `<tr><td>${esc(p.corto)}</td>
          <td><input data-min="${p.id}" data-s="H" aria-label="${esc(p.corto)}, hombres" value="${esc(sinUnidad(p, m.H))}" inputmode="decimal"></td>
          <td><input data-min="${p.id}" data-s="M" aria-label="${esc(p.corto)}, mujeres" value="${esc(sinUnidad(p, m.M))}" inputmode="decimal"></td></tr>`; }).join('')}
        </tbody></table>
        <div class="fila" style="margin-top:.5rem"><button class="btn" id="guardar-min">Guardar mínimas</button><button class="btn-txt" id="oficiales">Volver a las oficiales</button></div>
        <p class="peq">Oficiales: Decreto 179/2021, anexo V, verificadas con las bases de València (BOP núm. 204, 23/10/2026).</p>
      </details>
    </section>
    <section class="tarjeta" data-sub="apariencia">
      <div id="apariencia"></div>
    </section>
    <section class="tarjeta" id="sincro" data-sub="sincro"></section>
    <section class="tarjeta" data-sub="copia">
      <h2 style="margin-top:0">Copia de seguridad</h2>
      <p>${n.marcas} marcas · ${n.preguntas} preguntas · ${n.intentos} tests · ${n.bloques} bloques de calendario.</p>
      <p class="peq">${a.ultimaCopia ? `Última copia: ${a.ultimaCopia}.` : 'Aún no has hecho ninguna copia.'} Restaurar una copia sustituye todo lo de este aparato; para tener los mismos datos en el PC y el móvil usa «Sincronizar PC y móvil».</p>
      <div class="fila"><button class="btn principal" id="exportar">Hacer copia</button><button class="btn" id="restaurar">Restaurar copia</button></div>
    </section>
    <section class="tarjeta" data-sub="copia">
      <h2 style="margin-top:0">Zona de peligro</h2>
      <button class="btn peligro" id="borrar-todo">Borrar todos los datos</button>
    </section>
    <section class="tarjeta" data-sub="version">
      <h2 style="margin-top:0">Versión de la app</h2>
      <p id="version-txt">Comprobando…</p>
      <div class="fila"><button class="btn principal" id="actualizar">Actualizar todo</button></div>
      <p class="peq">Con internet, la app se actualiza sola al abrirla; tus datos no se tocan. Las marcas se revisaron el 14/12/2026; los temas, cada vez que cambia una ley. Las convocatorias y las <a href="#noticias">noticias</a> se buscan solas dos veces al día. Con «Actualizar todo» se hace en el momento.</p>
      <p><a href="#cambios">Qué ha cambiado en cada versión</a></p>
    </section>`;

  main.querySelectorAll('[data-sub]').forEach(x => x.classList.toggle('oculto', x.dataset.sub !== apartado));
  main.querySelector('#cambiar-salud').onclick = async () => { if (await misDatos()) pantalla(main); };
  pintarSincro(main.querySelector('#sincro'));
  pintarVersion(main);
  const pintarAp = () => { const c = main.querySelector('#apariencia'); c.innerHTML = bloqueApariencia(estado.ajustes); enlazarApariencia(c, pintarAp); };
  pintarAp();
  main.querySelectorAll('[data-sexo]').forEach(b => b.onclick = async () => { await cambiarAjustes({ sexo: b.dataset.sexo }); avisar('Guardado'); pantalla(main); });
  main.querySelector('#fecha').onchange = async e => { await cambiarAjustes({ fechaExamen: e.target.value }); avisar('Fecha guardada'); };
  main.querySelector('#nombre').onchange = async e => { await cambiarAjustes({ nombre: e.target.value.trim() }); avisar(e.target.value.trim() ? 'Nombre guardado' : 'Nombre quitado'); };
  main.querySelector('#horas').onchange = async e => { await cambiarAjustes({ horasSemana: numeroDe(e.target, 1, 60, estado.ajustes.horasSemana) }); avisar('Guardado'); };
  main.querySelector('#margen').onchange = async e => { await cambiarAjustes({ margenSemaforo: numeroDe(e.target, 0, 30, estado.ajustes.margenSemaforo) }); avisar('Guardado'); };
  main.querySelector('#guardar-min').onclick = async () => {
    const minimas = {};
    for (const p of PRUEBAS) {
      const v = s => parsearMarca(p, main.querySelector(`[data-min="${p.id}"][data-s="${s}"]`).value);
      const H = v('H'), M = v('M');
      const mal = !marcaValida(p, H) ? 'H' : !marcaValida(p, M) ? 'M' : '';
      if (mal) { avisar(`Revisa la marca de ${p.corto}${p.formato === 'min' ? ': escríbela con minutos y segundos, por ejemplo 3:50' : ''}`); main.querySelector(`[data-min="${p.id}"][data-s="${mal}"]`).focus(); return; }
      minimas[p.id] = { H, M };
    }
    await cambiarAjustes({ minimas }); avisar('Marcas mínimas guardadas');
    PRUEBAS.forEach(p => ['H', 'M'].forEach(s => { const e = main.querySelector(`[data-min="${p.id}"][data-s="${s}"]`); e.value = e.defaultValue = sinUnidad(p, minimas[p.id][s]); }));      // «3:50» queda como 3'50'', y ya guardado
  };
  main.querySelector('#oficiales').onclick = async () => { await cambiarAjustes({ minimas: null }); avisar('Marcas oficiales restauradas'); pantalla(main); };
  main.querySelector('#exportar').onclick = async () => {
    const datos = await exportarTodo();
    descargar(`oposicion-pl-copia-${hoyISO()}.json`, JSON.stringify(datos, null, 1));
    await cambiarAjustes({ ultimaCopia: fechaCorta(hoyISO()) });
    avisar('Copia descargada'); pantalla(main);
  };
  main.querySelector('#restaurar').onclick = restaurar;
  main.querySelector('#borrar-todo').onclick = async () => {
    if (!(await confirmar('Se borrarán todas las marcas, apuntes, preguntas, tests, entrenos, pesos, dieta, fotos y el calendario de este dispositivo. No se puede deshacer. Haz antes una copia si la necesitas. Si sincronizabas con una carpeta, este aparato deja de hacerlo (el archivo de la carpeta no se toca).', 'Borrar todo'))) return;
    for (const s of ALMACENES) await db.vaciar(s);
    olvidarAMedias();
    await reponerPreguntasApp();
    await sincro.olvidarTodo();
    await borrarFotos().catch(() => {});
    await olvidarAudios().catch(() => {});
    estado.ajustes = { ...AJUSTES_DEFECTO };
    aplicarApariencia();
    location.replace('#bienvenida');
  };
}

function datosSaludHTML() {
  const s = S.datosSalud();
  const act = S.ACTIVIDAD.find(x => x.id === s.actividad);
  const filas = [['Altura', s.altura ? `${s.altura} cm` : ''], ['Año de nacimiento', s.nacimiento || ''], ['Actividad', act ? act.nombre : ''],
    ['Peso objetivo', s.pesoObjetivo ? `${String(s.pesoObjetivo).replace('.', ',')} kg` : ''], ['Complexión atlética', s.atletico ? 'Sí' : 'No'],
    ['Calorías al día', s.kcalManual ? `${s.kcalManual} kcal (puestas a mano)` : 'Las calcula la app']];
  return `<table class="tabla" style="margin-top:.5rem"><tbody>${filas.map(([k, v]) => `<tr><th>${k}</th><td>${v ? esc(String(v)) : '<span class="peq">Sin poner</span>'}</td></tr>`).join('')}</tbody></table>`;
}

async function portada(main) {
  const a = estado.ajustes;
  main.innerHTML = `
    ${cabecera({ titulo: 'Ajustes', sub: 'Todo se guarda solo en tus aparatos. No hay cuentas ni contraseñas.', s: 'ajustes' })}
    <ul class="subs dos">
      ${fila({ href: '#ajustes/datos', i: 'usuario', titulo: 'Mis datos', desc: 'Tu nombre, fecha del examen, sexo, altura, peso objetivo…', s: 'ajustes' })}
      ${fila({ href: '#ajustes/apariencia', i: 'paleta', titulo: 'Apariencia', desc: 'Fondo claro u oscuro, colores, letra y tamaño', dato: esc(nombreApariencia(a)), s: 'ajustes' })}
      ${fila({ href: '#ajustes/pruebas', i: 'pesa', titulo: 'Pruebas físicas', desc: 'Semáforo y marcas mínimas', s: 'ajustes' })}
      ${fila({ href: '#ajustes/sincro', i: 'sincro', titulo: 'Sincronizar PC y móvil', desc: 'Los mismos datos en los dos aparatos', s: 'ajustes' })}
      ${fila({ href: '#ajustes/copia', i: 'escudo', titulo: 'Copia de seguridad', desc: 'Guardar o restaurar todos tus datos', dato: a.ultimaCopia || '', s: 'ajustes' })}
      ${fila({ href: '#ajustes/version', i: 'info', titulo: 'Versión de la app', desc: 'Ver la versión y buscar actualización', s: 'ajustes' })}
    </ul>`;
}

// Lo que hubiera a medias: sesión guiada, simulacro, supuesto o test
const olvidarAMedias = () => ['sesionGuiada', 'simulacroFisico', 'practicaEnCurso', 'testEnCurso'].forEach(k => localStorage.removeItem(k));

// Lo que se perdería al restaurar una copia de cuando la app aún no lo tenía
const NOMBRES = { marcas: 'marcas', temas: 'apuntes de los temas', bloques: 'calendario', intentos: 'tests', entrenos: 'entrenos', practicas: 'supuestos hechos', casos: 'supuestos importados',
  medidas: 'pesos y medidas', comidas: 'comidas', alimentos: 'alimentos propios', convocatorias: 'convocatorias propias' };
async function noTrae(datos) {
  const sal = [];
  for (const [n, nombre] of Object.entries(NOMBRES)) if (!Array.isArray(datos[n]) && (await db.todos(n)).length) sal.push(nombre);
  return sal;
}

async function restaurar() {
  const f = await elegirArchivo('.json,application/json');
  if (!f) return;
  let datos;
  try { datos = JSON.parse(await f.text()); } catch { avisar('El archivo no es una copia válida'); return; }
  if (datos?.app !== 'oposicion-pl') { avisar('El archivo no es una copia de esta app'); return; }
  // En un aparato nuevo (desde la bienvenida) la copia se junta luego con lo del otro; en uno que ya se sincronizaba, manda la copia
  const manda = estado.ajustes.configurado && !!(await sincro.carpeta() || await sincro.ultimaSincro());
  const falta = await noTrae(datos), n = k => datos[k]?.length || 0;
  if (!(await confirmar(`Copia del ${cuando(datos.fecha) || '¿?'}: ${cuantos(n('marcas'), 'marca')}, ${cuantos(n('preguntas'), 'pregunta')}, ${cuantos(n('intentos'), 'test')}. Sustituirá TODO lo que hay ahora en este dispositivo.${
    falta.length ? ` Es antigua y no trae ${falta.join(', ').replace(/, ([^,]*)$/, ' ni $1')}: lo que tengas de eso se borrará.` : ''}${
    manda ? ' Como este aparato se sincroniza con otro, la próxima vez también cambiará allí.' : ''}`, 'Restaurar'))) return;
  try {
    await importarTodo(datos, { manda });
    olvidarAMedias();
    await reponerPreguntasApp();
    await cargarAjustes();
    if (!estado.ajustes.configurado) await cambiarAjustes({ configurado: true });
    aplicarApariencia();
    avisar('Copia restaurada');
    location.replace('#hoy');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } catch (e) { console.warn('Restaurar:', e); avisar('No se ha podido restaurar: la copia está dañada. No ha cambiado nada'); }
}

// ---------- Sincronizar PC y móvil ----------
const cuando = iso => { const d = new Date(iso || NaN); return isNaN(d) ? '' : `${fechaCorta(aISO(d))} a las ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

const recibidos = n => n === 1 ? '1 cambio recibido' : `${n} cambios recibidos`;

async function pintarSincro(el) {
  if (!el) return;
  const ult = await sincro.ultimaSincro();
  const h = sincro.hayCarpetas() ? await sincro.carpeta() : null;
  const permiso = h ? await sincro.permisoCarpeta() : null;
  el.innerHTML = `
    <h2 style="margin-top:0">Sincronizar PC y móvil</h2>
    <p class="peq">Sin servidor: los datos viajan en archivos dentro de una carpeta de tu nube (Google Drive, OneDrive…). Al juntar, vale el último cambio de cada cosa y lo borrado sigue borrado; lo que no hayas tocado en un aparato no cambia lo del otro. La forma de la pantalla (tamaño, colores) es de cada aparato.</p>
    ${sincro.hayCarpetas() ? `
      <h3>En este ordenador: automática</h3>
      ${h ? `<p>Carpeta: <strong>${esc(h.name)}</strong>${permiso === 'granted' ? ' · se sincroniza al abrir la app, al cambiar algo y al salir.' : ''}</p>
        ${permiso !== 'granted' ? `<div class="aviso-caja">${permiso === 'denied' ? 'El navegador no deja usar la carpeta. Pulsa «Cambiar carpeta» y elígela otra vez.' : 'El navegador pide permiso de nuevo para usar la carpeta. Pulsa «Sincronizar ahora».'}</div>` : ''}
        <div class="fila"><button class="btn principal" id="s-ahora">Sincronizar ahora</button><button class="btn" id="s-elegir">Cambiar carpeta</button><button class="btn-txt" id="s-olvidar">Dejar de sincronizar</button></div>`
      : `<p>Elige una carpeta que tu nube sincronice en este PC, por ejemplo <em>Google Drive\\Oposicion</em> u <em>OneDrive\\Oposicion</em>. La app guardará ahí <strong>oposicion-pl-sincro.json</strong> y leerá lo que dejes desde el móvil.</p>
        <button class="btn principal" id="s-elegir">Elegir carpeta</button>`}
      <details style="margin-top:.6rem"><summary style="cursor:pointer">Hacerlo a mano (como en el móvil)</summary>${manual()}</details>`
    : `<h3>En este aparato: con dos botones</h3>${manual()}`}
    <p class="peq" id="s-estado">${ult ? `Última sincronización: ${cuando(ult.fecha)}${ult.traidos ? ` · ${recibidos(ult.traidos)}` : ' · sin cambios nuevos'}.` : 'Aún no has sincronizado.'}${ult?.enviado ? ` Último envío: ${cuando(ult.enviado)}.` : ''}</p>`;

  const est = el.querySelector('#s-estado');
  const hecho = r => {
    avisar(r.traidos ? `Sincronizado: ${recibidos(r.traidos)}` : 'Sincronizado: no había cambios nuevos');
    if (r.traidos) window.dispatchEvent(new HashChangeEvent('hashchange')); else pintarSincro(el);
  };
  const fallo = e => { if (e?.name !== 'AbortError') { est.textContent = 'No se ha podido sincronizar: ' + (e?.message || e); avisar('No se ha podido sincronizar'); } };
  el.querySelector('#s-elegir')?.addEventListener('click', async () => {
    try { const r = await sincro.elegirCarpeta(); if (r.estado === 'ok') hecho(r); else pintarSincro(el); } catch (e) { fallo(e); }
  });
  el.querySelector('#s-ahora')?.addEventListener('click', async () => {
    est.textContent = 'Sincronizando…';
    try { const r = await sincro.sincronizarCarpeta({ pedirPermiso: true }); if (r.estado === 'ok') hecho(r); else await pintarSincro(el); } catch (e) { fallo(e); }
  });
  el.querySelector('#s-olvidar')?.addEventListener('click', async () => {
    if (!await confirmar('Este ordenador dejará de sincronizar. No se borra nada, ni aquí ni en la carpeta.', 'Dejar de sincronizar')) return;
    await sincro.olvidarCarpeta(); pintarSincro(el);
  });
  el.querySelector('#s-traer')?.addEventListener('click', async () => {
    const f = await elegirArchivo('.json,application/json');
    if (!f) return;
    est.textContent = 'Juntando…';
    try { const r = await sincro.traerArchivo(f); hecho(r); } catch (e) { fallo(e); }
  });
  el.querySelector('#s-enviar')?.addEventListener('click', async () => {
    try {
      const r = await sincro.enviarArchivo();
      if (r) avisar(r.compartido ? 'Elige tu nube y guárdalo en la carpeta de la oposición' : `Descargado ${r.nombre}: muévelo a la carpeta de la oposición`);
      pintarSincro(el);
    } catch (e) { fallo(e); }
  });
}

const manual = () => `
  <ol class="peq" style="padding-left:1.2rem">
    <li><strong>Traer:</strong> abre el archivo <em>oposicion-pl-sincro.json</em> de la carpeta (en el selector, entra en Drive o OneDrive). Lo de ese archivo se junta con lo de aquí.</li>
    <li><strong>Enviar:</strong> crea un archivo con lo de aquí; guárdalo en la misma carpeta (Compartir → Drive/OneDrive). El PC lo recoge la próxima vez que se abra.</li>
  </ol>
  <p class="peq">Haz «Traer» al empezar a usar este aparato y «Enviar» al terminar.</p>
  <div class="fila"><button class="btn principal" id="s-traer">Traer</button><button class="btn" id="s-enviar">Enviar</button></div>`;

// ---------- Versión y «Actualizar todo» ----------
async function pintarVersion(main) {
  main.querySelector('#actualizar').onclick = actualizarTodo;
  const inst = await versionInstalada().catch(() => null);
  main.querySelector('#version-txt').innerHTML = inst ? `Tienes la <strong>${esc(inst.txt)}</strong>.` : 'Versión sin instalar en este aparato (se instala al abrirla desde internet).';
}
