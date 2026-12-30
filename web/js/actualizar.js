// «Actualizar todo»: lo que la app hace sola a sus horas, pero al momento: noticias y convocatorias (con una búsqueda nueva en los
// boletines), versión de la app y carpeta del PC. La búsqueda la hace GitHub (robot/novedades.py). En el PC se la pide servidor.py,
// con la sesión de GitHub que haya en ese ordenador; desde la web publicada haría falta guardar una clave en la app, así que se
// abre la página de GitHub para lanzarla allí. Su registro es público: con él se sabe si hay una en marcha y cómo ha acabado.
import { abrirDialogo, avisar, cargarAjustes, esc } from './util.js';
import { ico } from './iconos.js';
import * as sincro from './sincro.js';
import { novedades, comprobar, paraMi, cuando, EN_PC, PAGINA_ROBOT } from './novedades.js';

const REGISTRO = 'https://api.github.com/repos/Rafadaw/oposicion-pl/actions/workflows/novedades.yml/runs?per_page=1';
const RECIENTE = 10 * 60e3;      // con una búsqueda de hace menos de 10 minutos no se pide otra
const LIMITE = 15 * 60e3;        // si en 15 minutos no ha acabado, se deja de esperar

const TITULOS = { noticias: 'Noticias y convocatorias', app: 'La app', carpeta: 'Datos del PC y el móvil' };
const MARCAS = { bien: ['good', 'hecho'], aviso: ['warn', 'atención'], mal: ['bad', 'no se ha podido'], va: ['va', 'en marcha'] };
const BUSCANDO = 'Buscando en los boletines y las webs oficiales. Suele tardar un par de minutos: puedes cerrar esto y seguir, te aviso al acabar.';

const filas = {};                // lo último que se ha dicho de cada cosa: { marca, texto, extra }
let espera = null;               // la espera de una búsqueda: sigue aunque se cierre la ventana
let nueva = null;                // versión de la app que se puede poner
let hayCambios = false;          // ha llegado algo: al cerrar la ventana se repinta lo de debajo

const ventana = () => { const d = document.getElementById('dialogo'); return d.open ? d.querySelector('.actualizar') : null; };
function pintar(cual) {
  const li = ventana()?.querySelector(`[data-fila="${cual}"]`), f = filas[cual];
  if (!li || !f) return;
  const [clase, etiqueta] = MARCAS[f.marca];
  li.hidden = false;
  li.innerHTML = `<div class="item"><span class="sema ${clase}" role="img" aria-label="${etiqueta}">${f.marca === 'va' ? ico('sincro') : ''}</span>
    <span class="espacio"><strong>${TITULOS[cual]}</strong><span class="peq">${esc(f.texto)}</span></span></div>${f.extra ? `<div class="extra">${f.extra}</div>` : ''}`;
}
function pon(cual, marca, texto, extra = '') { filas[cual] = { marca, texto, extra }; pintar(cual); }

export async function actualizarTodo() {
  const donde = location.hash;
  const cerrada = abrirDialogo('Actualizar todo', `<ul class="lista actualizar" aria-live="polite">${Object.keys(TITULOS).map(k => `<li data-fila="${k}" hidden></li>`).join('')}</ul>
    <div class="fila entre" style="margin-top:1rem"><button type="button" class="btn" data-cerrar>Cerrar</button><button type="button" class="btn principal oculto" id="ver-nuevas">Ver noticias</button></div>`,
    (el, cerrar) => {
      el.querySelector('#ver-nuevas').onclick = () => { cerrar(); location.hash = '#noticias'; };
      el.querySelector('.actualizar').onclick = e => {
        const que = e.target.closest('[data-act]')?.dataset.act;
        if (que === 'version') ponerVersion();
        if (que === 'github') lanzadaFuera();
      };
    }, { clase: 'hoja' });
  verCarpeta(); verVersion(); verNoticias();
  await cerrada;
  if (hayCambios && location.hash === donde) window.dispatchEvent(new HashChangeEvent('hashchange'));
  hayCambios = false;
}

// ---------- Noticias y convocatorias ----------
let previa = null;      // la última búsqueda del registro antes de pedir otra

// La última búsqueda que hay en el registro de GitHub; null si no contesta (sin cuenta deja mirarlo 60 veces por hora)
const ultima = () => fetch(REGISTRO, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => d?.workflow_runs?.[0] || null).catch(() => null);

const hace = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60e3); return m < 1 ? 'hace un momento' : m === 1 ? 'hace un minuto' : `hace ${m} minutos`; };
// Cuántas noticias han llegado después de la búsqueda que ya tenías (la primera descarga no cuenta)
function llegadas(base) {
  const n = base ? paraMi().filter(x => x.visto > base).length : 0;
  if (n) ventana()?.parentElement.querySelector('#ver-nuevas').classList.remove('oculto');
  return n === 1 ? 'una noticia nueva' : n ? `${n} noticias nuevas` : '';
}

async function verNoticias() {
  if (espera) return pintar('noticias');      // ya se estaba esperando una
  const base = novedades()?.actualizado || '';
  pon('noticias', 'va', 'Descargando lo último…');
  const r = await comprobar(), d = novedades();
  if (r === null) return pon('noticias', 'mal', `No se ha podido conectar: prueba más tarde.${d ? ` Última búsqueda: ${cuando(d.actualizado)}.` : ''}`);
  if (r) hayCambios = true;
  const nuevas = llegadas(base);
  if (Date.now() - new Date(d.actualizado) < RECIENTE) return pon('noticias', 'bien', `Al día: se ha buscado ${hace(d.actualizado)}${nuevas ? ` y hay ${nuevas}` : ''}.`);
  previa = await ultima();
  if (previa && previa.status !== 'completed') return esperar(true);      // la programada, o una pedida desde otro aparato
  const fallo = EN_PC ? await pedir() : '';
  if (fallo === null) return esperar(true);
  pon('noticias', 'bien', `${nuevas ? `Hay ${nuevas}. ` : ''}Última búsqueda: ${cuando(d.actualizado)}.${fallo ? ` No se ha podido pedir otra: ${fallo}.` : ''}`, enGitHub());
}

const enGitHub = () => `<p class="peq">Para buscar otra vez ahora mismo, ábrelo en GitHub, entra con tu cuenta, pulsa «Run workflow» y, en lo que se despliega, el botón verde «Run workflow». Después vuelve aquí.</p>
  <a class="btn" href="${PAGINA_ROBOT}" target="_blank" rel="noopener" data-act="github">Buscar ahora en GitHub ↗</a>`;

// En el PC la lanza el programa que abre la app. Devuelve null si ha ido bien o por qué no se ha podido
const pedir = () => fetch('buscar-novedades', { method: 'POST', headers: { 'X-Oposicion-PL': '1' } })
  .then(r => r.ok ? r.json() : { fallo: 'cierra la app del PC y vuelve a abrirla con su acceso directo' })
  .then(r => r.ok ? null : r.fallo || 'GitHub no ha contestado')
  .catch(() => 'el programa que abre la app en el PC está cerrado');

function lanzadaFuera() {
  if (espera) return;
  esperar(false);
  pon('noticias', 'va', 'Cuando la lances en GitHub, vuelve aquí: lo demás va solo.', enGitHub());
}

// Un rato, o menos si vuelves a la app (p. ej. desde GitHub)
const pausa = ms => new Promise(ok => {
  const fin = () => { clearTimeout(reloj); document.removeEventListener('visibilitychange', alVolver); ok(); };
  const alVolver = () => { if (!document.hidden) fin(); };
  const reloj = setTimeout(fin, ms);
  document.addEventListener('visibilitychange', alVolver);
});

// Espera a que llegue el resultado. lanzada: se sabe que está en marcha (si no, primero tiene que aparecer en el registro)
function esperar(lanzada) {
  const base = novedades()?.actualizado || '', inicio = Date.now(), antes = previa;
  const enMarcha = () => { lanzada = true; pon('noticias', 'va', BUSCANDO); document.documentElement.toggleAttribute('data-buscando', true); };
  if (lanzada) enMarcha();
  espera = (async () => {
    let vueltas = 0;
    while (Date.now() - inicio < LIMITE) {
      await pausa(Date.now() - inicio < 3 * 60e3 ? 10e3 : 30e3);
      if (document.hidden) continue;      // con la app en segundo plano no se pregunta: se mira en cuanto vuelves
      await comprobar();
      if ((novedades()?.actualizado || '') > base) {
        const nuevas = llegadas(base);
        return acabar('bien', `Búsqueda terminada: ${nuevas || 'no hay nada nuevo'}.`);
      }
      const u = antes && await ultima();
      if (!u || (u.id === antes.id && antes.status === 'completed')) continue;      // aún no sale en el registro
      if (!lanzada) enMarcha();
      if (u.status !== 'completed') continue;
      if (u.conclusion !== 'success') return acabar('mal', `La búsqueda no ha acabado bien en GitHub: prueba otra vez dentro de un rato. Última búsqueda buena: ${cuando(base)}.`);
      if (++vueltas > 12) break;      // ha acabado, pero lo encontrado no llega
    }
    if (lanzada) acabar('aviso', 'GitHub va con retraso y la búsqueda aún no ha terminado. Cuando acabe, llegará sola.');
    else pon('noticias', 'bien', `Última búsqueda: ${cuando(base)}.`, enGitHub());
  })().finally(() => { espera = null; document.documentElement.toggleAttribute('data-buscando', false); });
}

function acabar(marca, texto) {
  pon('noticias', marca, texto);
  if (ventana()) hayCambios = true; else decir(texto);
}
// Con la ventana cerrada se avisa abajo, sin quitar un «Deshacer» ni molestar en un examen o un entreno
async function decir(texto) {
  while (document.querySelector('#aviso.ver button')) await pausa(1000);
  if (!/^#(examen|a2-test|practica|guiada|simulacro-fisico)\b/.test(location.hash)) avisar(texto.replace(/\.$/, ''));
}

// ---------- Versión: la instalada es el nombre de la caché del service worker (p. ej. «v6-2026-12-15») ----------
const leerVersion = v => { const m = /^v(\d+)-(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? { n: Number(m[1]), txt: `Versión ${m[1]} · ${m[4]}/${m[3]}/${m[2]}` } : null; };
export async function versionInstalada() {
  if (!('caches' in window)) return null;
  return leerVersion((await caches.keys()).filter(k => /^v\d+-/.test(k)).sort((a, b) => leerVersion(b).n - leerVersion(a).n)[0]);
}
async function versionPublicada() {
  const txt = await fetch('sw.js', { cache: 'no-store' }).then(r => r.ok ? r.text() : '');
  return leerVersion(/const VERSION = '([^']+)'/.exec(txt)?.[1]);
}
async function verVersion() {
  pon('app', 'va', 'Mirando si hay una versión nueva…');
  const [inst, pub] = await Promise.all([versionInstalada().catch(() => null), versionPublicada().catch(() => null)]);
  if (!pub) return pon('app', 'mal', `No se ha podido comprobar.${inst ? ` Tienes la versión ${inst.n}.` : ''}`);
  if (!inst || pub.n <= inst.n) return pon('app', 'bien', `Tienes la última versión, la ${pub.n}.`);
  nueva = pub;
  pon('app', 'aviso', `Hay una versión nueva, la ${pub.n}.`, '<button type="button" class="btn" data-act="version">Ponerla ahora</button>');
}
async function ponerVersion() {
  pon('app', 'va', `Poniendo la versión ${nueva.n}…`);
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.update();
      // el service worker nuevo se activa solo; se recarga cuando toma el control (o a los 4 s como mucho)
      await new Promise(ok => { navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }); setTimeout(ok, 4000); });
    }
    location.reload();
  } catch { pon('app', 'mal', 'No se ha podido poner. Prueba otra vez cuando tengas conexión.'); }
}

// ---------- Carpeta de la nube (solo en el PC, y si está elegida) ----------
async function verCarpeta() {
  const h = sincro.hayCarpetas() ? await sincro.carpeta() : null;
  if (!h) return;
  pon('carpeta', 'va', 'Juntando los cambios…');
  try {
    const r = await sincro.sincronizarCarpeta({ pedirPermiso: true });
    if (r.estado !== 'ok') return pon('carpeta', 'aviso', `Falta tu permiso para usar la carpeta «${h.name}»: vuelve a pulsar «Actualizar» y acéptalo.`);
    if (r.traidos) { await cargarAjustes(); hayCambios = true; }
    pon('carpeta', 'bien', `Sincronizado con la carpeta «${h.name}»: ${r.traidos === 1 ? '1 cambio recibido' : r.traidos ? `${r.traidos} cambios recibidos` : 'sin cambios nuevos'}.`);
  } catch (e) { pon('carpeta', 'mal', `No se ha podido sincronizar: ${e.message}`); }
}
