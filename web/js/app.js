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
import { arrancarAutomatica } from './sincro.js';
import { cargarPreguntasApp } from './preguntas.js';

const RUTAS = {
  hoy: [hoy.pantalla, 'hoy'],
  fisico: [fisico.lista, 'fisico'],
  prueba: [fisico.detalle, 'fisico'],
  plan: [entreno.pantallaPlan, 'fisico'],
  personalizar: [entreno.pantallaPersonalizar, 'fisico'],
  historial: [historial.pantalla, 'fisico'],
  'simulacro-fisico': [simfisico.pantalla, 'fisico'],
  exportar: [pdf.pantallaExportar, 'teoria'],
  imprimir: [pdf.pantallaImprimir, 'teoria'],
  importar: [importar.pantalla, 'fisico'],
  sesion: [entreno.pantallaSesion, 'fisico'],
  ejercicios: [entreno.pantallaEjercicios, 'fisico'],
  guiada: [entreno.pantallaGuiada, 'fisico'],
  teoria: [teoria.temario, 'teoria'],
  tema: [teoria.temario, 'teoria'],
  calendario: [calendario.pantalla, 'calendario'],
  asistente: [asistente.pantalla, 'calendario'],
  convocatorias: [convocatorias.pantalla, 'calendario'],
  banco: [tests.banco, 'teoria'],
  test: [tests.preparar, 'teoria'],
  examen: [tests.examen, 'teoria'],
  resultado: [tests.resultado, 'teoria'],
  estadisticas: [estadisticas.pantalla, 'teoria'],
  supuestos: [practicos.listaSupuestos, 'teoria'],
  valenciano: [practicos.listaValenciano, 'teoria'],
  practica: [practicos.hacer, 'teoria'],
  'practica-ver': [practicos.ver, 'teoria'],
  salud: [salud.pantalla, 'salud'],
  dieta: [salud.dieta, 'salud'],
  ajustes: [ajustes.pantalla, 'ajustes'],
  bienvenida: [ajustes.bienvenida, ''],
};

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
  main.innerHTML = '';
  try {
    await fn(main, params);
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="aviso-caja mal">Algo ha fallado al abrir esta pantalla: ${e.message}</div>`;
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
