// Análisis de lo que ya está guardado: fallos de los tests por origen y por tema, preguntas por repasar,
// qué pasa cuando dudas y el resumen de la semana. No guarda nada nuevo.
import { db } from './db.js';
import { hoyISO, sumarDias, deISO } from './util.js';
import { pruebaPorId } from './pruebas.js';

// Los repasos (de falladas o de «Mis fallos») no cuentan en las medias ni en las gráficas: solo tienen preguntas ya falladas
export const esRepaso = it => /^Repaso/.test(it.modo || '');
const respuestasDe = it => [...(it.respuestas || []), ...(it.respuestasReserva || [])];
const cronologico = (a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id;

export async function datosTests() {
  const [intentos, preguntas] = await Promise.all([db.todos('intentos'), db.todos('preguntas')]);
  return { intentos: intentos.sort(cronologico), banco: new Map(preguntas.map(p => [p.id, p])) };
}

// Por cada test, las preguntas de cada origen (ia / importada): cuántas, falladas y en blanco.
// Un origen entra en un test si tiene al menos 3 preguntas en él.
export function fallosPorTest(intentos, banco, minimo = 3) {
  return intentos.filter(it => !esRepaso(it)).map(it => {
    const por = {};
    for (const r of respuestasDe(it)) {
      const o = banco.get(r.pid)?.origen;
      if (!o) continue;
      const s = por[o] ||= { n: 0, mal: 0, blanco: 0 };
      s.n++;
      if (r.blanco) s.blanco++; else if (!r.ok) s.mal++;
    }
    for (const o of Object.keys(por)) if (por[o].n < minimo) delete por[o];
    return { it, por };
  }).filter(x => Object.keys(x.por).length);
}

// Por tema: respondidas, falladas y en blanco (sin los repasos)
export function fallosPorTema(intentos) {
  const m = new Map();
  for (const it of intentos) if (!esRepaso(it)) for (const r of respuestasDe(it)) {
    const s = m.get(r.tema) || { n: 0, mal: 0, blanco: 0 };
    s.n++;
    if (r.blanco) s.blanco++; else if (!r.ok) s.mal++;
    m.set(r.tema, s);
  }
  return m;
}
// Color del mapa de temas: menos del 15 % sin acertar, del 15 al 30 %, más del 30 % (con menos de 3 respondidas, sin datos)
export function nivelTema(s) {
  if (!s || s.n < 3) return 'sin';
  const p = (s.mal + s.blanco) / s.n;
  return p < 0.15 ? 'bien' : p <= 0.30 ? 'regular' : 'mal';
}

// «Mis fallos por repasar»: una pregunta entra al fallarla o dejarla en blanco y sale al acertarla dos veces seguidas.
// Primero las que más veces has fallado y, a igualdad, las que llevan más tiempo esperando.
export function colaFallos(intentos, banco) {
  const est = new Map();
  for (const it of intentos) for (const r of respuestasDe(it)) {
    if (!banco.has(r.pid)) continue;
    const s = est.get(r.pid) || { pid: r.pid, pendiente: false, seguidas: 0, fallos: 0, desde: it.fecha };
    if (r.ok) {
      if (s.pendiente && ++s.seguidas >= 2) { s.pendiente = false; s.seguidas = 0; }
    } else {
      if (!s.pendiente) s.desde = it.fecha;
      s.pendiente = true; s.seguidas = 0; s.fallos++;
    }
    est.set(r.pid, s);
  }
  return [...est.values()].filter(s => s.pendiente).sort((a, b) => b.fallos - a.fallos || a.desde.localeCompare(b.desde));
}

// Preguntas marcadas como dudosas: de las que contestaste, cuántas acertaste. Con la penalización de −1/3,
// contestar compensa si aciertas más del 25 % (4p − 1 > 0, con p = acierto).
export function aciertoEnDudas(intentos) {
  let n = 0, ok = 0, blanco = 0;
  for (const it of intentos) for (const i of it.dudas || []) {
    const r = it.respuestas?.[i];
    if (!r) continue;
    if (r.blanco) { blanco++; continue; }
    n++; if (r.ok) ok++;
  }
  return { n, ok, blanco, p: n ? ok / n : null };
}

// Resumen de la semana (de lunes a hoy): días seguidos con algo hecho, tests, kilos y marcas (y cuántas son récord)
export async function resumenSemana() {
  const hoy = hoyISO(), lunes = sumarDias(hoy, -((deISO(hoy).getDay() + 6) % 7));
  const [intentos, entrenos, marcas, bloques, practicas, medidas] = await Promise.all(
    ['intentos', 'entrenos', 'marcas', 'bloques', 'practicas', 'medidas'].map(n => db.todos(n)));
  const activos = new Set([...intentos, ...entrenos, ...marcas, ...practicas, ...bloques.filter(b => b.hecho), ...medidas].map(x => x.fecha).filter(Boolean));
  let racha = 0;
  for (let d = activos.has(hoy) ? hoy : sumarDias(hoy, -1); activos.has(d); d = sumarDias(d, -1)) racha++;
  const semana = marcas.filter(m => m.fecha >= lunes);
  const records = semana.filter(m => {
    const p = pruebaPorId(m.prueba);
    if (!p) return false;
    const antes = marcas.filter(x => x.prueba === m.prueba && (x.fecha < m.fecha || (x.fecha === m.fecha && x.id < m.id)));
    return antes.length && antes.every(x => p.tipo === 'tiempo' ? m.valor < x.valor : m.valor > x.valor);
  }).length;
  const pesos = medidas.filter(m => m.peso).sort(cronologico);
  const antes = pesos.filter(m => m.fecha < lunes).at(-1), ahora = pesos.filter(m => m.fecha >= lunes).at(-1);
  return {
    lunes, racha, hoyActivo: activos.has(hoy),
    tests: intentos.filter(x => x.fecha >= lunes).length,
    marcas: semana.length, records,
    kilos: antes && ahora ? ahora.peso - antes.peso : null, pesadas: pesos.filter(m => m.fecha >= lunes).length,
  };
}
