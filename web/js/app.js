// Arranque y navegación por #rutas
import { cargarAjustes, aplicarApariencia, estado, diasHasta } from './util.js';
import * as hoy from './pantallas/hoy.js';
import * as fisico from './pantallas/fisico.js';
import * as teoria from './pantallas/teoria.js';
import * as calendario from './pantallas/calendario.js';
import * as tests from './pantallas/tests.js';
import * as ajustes from './pantallas/ajustes.js';
import * as entreno from './pantallas/entreno.js';
import * as asistente from './pantallas/asistente.js';
import * as estadisticas from './pantallas/estadisticas.js';
import * as importar from './pantallas/importar.js';
import * as historial from './pantallas/historial.js';
import * as pdf from './pantallas/pdf.js';
import * as simfisico from './pantallas/simfisico.js';
import * as practicos from './pantallas/practicos.js';
import * as salud from './pantallas/salud.js';
import * as convocatorias from './pantallas/convocatorias.js';
import * as portadas from './pantallas/portadas.js';
import { ico } from './iconos.js';
import { arrancarAutomatica } from './sincro.js';
import { cargarPreguntasApp } from './preguntas.js';

// nombre de la ruta: [pantalla, apartado al que pertenece (barra de abajo y enlace «‹ volver»)]
const RUTAS = {
  hoy: [hoy.pantalla, 'hoy'],
  // Estudiar
  estudiar: [portadas.estudiar, 'estudiar'],
  teoria: [teoria.temario, 'estudiar'],
  tema: [teoria.temario, 'estudiar'],
  banco: [tests.banco, 'estudiar'],
  test: [tests.preparar, 'estudiar'],
  examen: [tests.examen, 'estudiar'],
  resultado: [tests.resultado, 'estudiar'],
  estadisticas: [estadisticas.pantalla, 'estudiar'],
  supuestos: [practicos.listaSupuestos, 'estudiar'],
  valenciano: [practicos.listaValenciano, 'estudiar'],
  practica: [practicos.hacer, 'estudiar'],
  'practica-ver': [practicos.ver, 'estudiar'],
  exportar: [pdf.pantallaExportar, 'estudiar'],
  imprimir: [pdf.pantallaImprimir, 'estudiar'],
  // Físico
  fisico: [portadas.fisico, 'fisico'],
  pruebas: [fisico.pruebas, 'fisico'],
  prueba: [fisico.detalle, 'fisico'],
  plan: [entreno.pantallaPlan, 'fisico'],
  personalizar: [entreno.pantallaPersonalizar, 'fisico'],
  historial: [historial.pantalla, 'fisico'],
  'simulacro-fisico': [simfisico.pantalla, 'fisico'],
  importar: [importar.pantalla, 'fisico'],
  sesion: [entreno.pantallaSesion, 'fisico'],
  ejercicios: [entreno.pantallaEjercicios, 'fisico'],
  guiada: [entreno.pantallaGuiada, 'fisico'],
  // Salud
  salud: [portadas.salud, 'salud'],
  peso: [salud.pantalla, 'salud'],
  dieta: [salud.dieta, 'salud'],
  // Agenda
  agenda: [portadas.agenda, 'agenda'],
  calendario: [calendario.pantalla, 'agenda'],
  asistente: [asistente.pantalla, 'agenda'],
  convocatorias: [convocatorias.pantalla, 'agenda'],
  ajustes: [ajustes.pantalla, 'ajustes'],
  bienvenida: [ajustes.bienvenida, ''],
};
const PORTADAS = { estudiar: 'Estudiar', fisico: 'Físico', salud: 'Salud', agenda: 'Agenda' };
const SIN_VOLVER = ['bienvenida', 'examen', 'guiada', 'imprimir', 'hoy', 'ajustes'];
// Color de cada pantalla: el de su apartado, salvo los tests (azul cielo) y las convocatorias (rosa). Inicio lleva el color de acento.
const TONO = { test: 'tests', banco: 'tests', examen: 'tests', resultado: 'tests', estadisticas: 'tests', convocatorias: 'conv' };


const main = document.getElementById('contenido');
let rutaAnterior = '';

async function navegar() {
  const [nombre, ...params] = (location.hash.slice(1) || 'hoy').split('/').map(decodeURIComponent);
  if (!estado.ajustes.configurado && nombre !== 'bienvenida') { location.replace('#bienvenida'); return; }
  if (tests.hayExamenEnCurso() && nombre !== 'examen' && rutaAnterior === 'examen' && !tests.salirPermitido()) {
    history.replaceState(null, '', '#examen');
    return;
  }
  const [fn, seccion] = RUTAS[nombre] || RUTAS.hoy;
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('activo', a.dataset.nav === seccion));
  document.querySelector('.nav').classList.toggle('oculto', ['bienvenida', 'examen', 'guiada', 'imprimir'].includes(nombre));
  document.title = 'Oposición PL';
  const tono = TONO[nombre] || seccion;
  main.className = tono && tono !== 'hoy' ? 's-' + tono : '';
  main.innerHTML = '';
  try {
    await fn(main, params);
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="aviso-caja mal">Algo ha fallado al abrir esta pantalla: ${e.message}</div>`;
  }
  // Dentro de un apartado, un enlace para volver a su portada (si la pantalla no trae ya el suyo o su cabecera con botón de volver)
  const primero = main.firstElementChild;
  const traeVolver = primero && primero.tagName === 'P' && /^‹/.test(primero.textContent.trim());
  if (traeVolver) primero.classList.add('volver');
  else if (PORTADAS[seccion] && nombre !== seccion && !SIN_VOLVER.includes(nombre) && !(primero && primero.classList.contains('cabecera'))) {
    main.insertAdjacentHTML('afterbegin', `<p class="volver"><a href="#${seccion}">‹ ${PORTADAS[seccion]}</a></p>`);
  }
  if (nombre !== rutaAnterior) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
  rutaAnterior = nombre;
  pieNav();
}

function pieNav() {
  const d = diasHasta(estado.ajustes.fechaExamen);
  const pie = document.getElementById('nav-pie');
  pie.textContent = d == null ? 'Sin fecha de examen' : d >= 0 ? `Faltan ${d} días` : 'Examen pasado';
  if (estado.ajustes.ultimaCopia) pie.innerHTML += `<br>Última copia: ${estado.ajustes.ultimaCopia}`;
}

// Atajo de teclado en el PC para volver a Hoy
document.addEventListener('keydown', e => {
  if (e.altKey && e.key === 'h') location.hash = '#hoy';
});

// Iconos de la barra de apartados
document.querySelectorAll('.nav a[data-ico]').forEach(a => a.insertAdjacentHTML('afterbegin', ico(a.dataset.ico)));

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarApariencia);
// Teoría cambia entre lista+detalle (PC) y pantallas separadas (móvil): repintar al cruzar el ancho
matchMedia('(min-width: 1100px)').addEventListener('change', () => { if (!tests.hayExamenEnCurso()) navegar(); });
window.addEventListener('hashchange', navegar);

(async () => {
  await cargarAjustes();
  aplicarApariencia();
  // Preguntas que trae la app: se añaden al banco (sin bloquear el arranque)
  await cargarPreguntasApp().catch(e => console.warn('Preguntas de la app:', e));
  await navegar();
  // PC con carpeta elegida: sincroniza solo. Si llegan cambios, repinta (salvo en pantallas donde se está escribiendo)
  if (estado.ajustes.configurado) arrancarAutomatica(r => {
    const ruta = location.hash.slice(1).split('/')[0];
    if (r.traidos && !['practica', 'guiada', 'examen', 'simulacro-fisico', 'bienvenida'].includes(ruta)) { cargarAjustes().then(navegar); }
  });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Sin modo sin conexión:', e));
  }
})();
