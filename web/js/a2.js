// Carnet A2 (moto) para quien ya tiene otro permiso: bloques del teórico, preguntas, tests hechos, exámenes y papeles.
// Va aparte de la oposición: sus preguntas (contenido/a2-preguntas.json) no entran en el banco ni sus tests en las estadísticas.
// Los tests se guardan en «practicas» con tipo «a2». Lo demás, en «ajustes» con un registro por cosa («a2-bloque-3», «a2-papel-foto»,
// «a2-examen-teorico»): así, al sincronizar, se junta lo que marques en el PC y en el móvil. Todo entra en la copia de seguridad.
import { db } from './db.js';
import { barajar, hoyISO, aISO, diasHasta } from './util.js';
import { practicasDe } from './practicos.js';

// Los siete bloques del examen teórico específico (anexo V.B.2.2.2.º del Reglamento General de Conductores), en contenido/a2-N.md
export const BLOQUES = [
  { n: 1, i: 'balanza', nombre: 'Normas para motos', desc: 'Pasajero, carga, carriles y puntos' },
  { n: 2, i: 'escudo', nombre: 'Casco, guantes y ropa', desc: 'Qué es obligatorio y qué protege' },
  { n: 3, i: 'ojo', nombre: 'Ver y que te vean', desc: 'Dónde ponerte y ángulos muertos' },
  { n: 4, i: 'via', nombre: 'La vía y el tiempo', desc: 'Pintura, gravilla, lluvia y viento' },
  { n: 5, i: 'ajustes', nombre: 'Mecánica', desc: 'Mandos, ruedas, frenos y cadena' },
  { n: 6, i: 'moto', nombre: 'Técnica de conducción', desc: 'Frenar, curvas e ir despacio' },
  { n: 7, i: 'corazon', nombre: 'Seguridad vial', desc: 'Riesgos, distancias y accidentes' },
];
export const PAGINAS = {
  circulacion: { nombre: 'Circulación', sub: 'El último examen: con tráfico, 25 minutos o más' },
  papeles: { nombre: 'Papeles y plazos', sub: 'Qué te examinan, qué presentas y cuándo' },
};
export const texto = clave => fetch(`contenido/a2-${clave}.md`).then(r => r.ok ? r.text() : '').catch(() => '');

// ---------- Preguntas y tests ----------
export const SIMULACRO = { n: 20, minutos: 20, reparto: [4, 2, 2, 3, 3, 3, 3] };
// Fallos que se admiten: el 10 %, redondeando hacia arriba (anexo VI.B.3 del Reglamento). Una en blanco se cuenta como fallo.
export const permitidos = n => Math.ceil(n / 10);
export const aprobado = it => it.fallos <= permitidos(it.n);
export const esSimulacro = it => it.clase === 'simulacro';

let banco_ = null;
export async function banco() {
  banco_ ||= await fetch('contenido/a2-preguntas.json').then(r => r.ok ? r.json() : null).catch(() => null);
  return banco_ || [];
}
export const intentos = () => practicasDe('a2');      // del más nuevo al más antiguo

// Las falladas y en blanco vuelven hasta que las aciertas
export function falladas(preguntas, hechos) {
  const ultima = new Map();
  for (const it of [...hechos].reverse()) for (const r of it.respuestas) ultima.set(r.pid, r.ok);
  return preguntas.filter(p => ultima.get(p.id) === false);
}

// clase: «simulacro», «falladas» o el número de un bloque. Salen antes las que menos veces has visto.
export function elegirPreguntas(clase, preguntas, hechos) {
  const veces = new Map();
  hechos.forEach(it => it.respuestas.forEach(r => veces.set(r.pid, (veces.get(r.pid) || 0) + 1)));
  const vista = p => veces.get(p.id) || 0;
  const coger = (n, cuantas) => barajar(preguntas.filter(p => p.bloque === n)).sort((a, b) => vista(a) - vista(b)).slice(0, cuantas);
  return barajar(clase === 'simulacro' ? BLOQUES.flatMap((b, i) => coger(b.n, SIMULACRO.reparto[i]))
    : clase === 'falladas' ? falladas(preguntas, hechos) : coger(clase, SIMULACRO.n)).slice(0, SIMULACRO.n);
}

export function guardarIntento({ preguntas, respuestas, modo, duracion }, clase) {
  const detalle = preguntas.map((p, i) => ({ pid: p.id, bloque: p.bloque, elegida: respuestas[i], ok: respuestas[i] === p.correcta }));
  const aciertos = detalle.filter(r => r.ok).length, blanco = detalle.filter(r => r.elegida == null).length;
  return db.guardar('practicas', { tipo: 'a2', fecha: hoyISO(), modo, clase, duracion, n: preguntas.length, aciertos, blanco, fallos: preguntas.length - aciertos, respuestas: detalle });
}

// ---------- Exámenes, papeles y bloques estudiados ----------
export const EXAMENES = [
  { id: 'teorico', corto: 'Teórico', nombre: 'Examen teórico' },
  { id: 'circuito', corto: 'Circuito', nombre: 'Circuito cerrado' },
  { id: 'circulacion', corto: 'Circulación', nombre: 'Examen de circulación' },
];
export const PAPELES = [
  { id: 'autoescuela', texto: 'Autoescuela elegida' },
  { id: 'medico', texto: 'Reconocimiento médico (informe psicofísico)' },
  { id: 'foto', texto: 'Foto en color de 32 × 26 mm' },
  { id: 'dni', texto: 'DNI y permiso de conducir, original y copia' },
  { id: 'declaraciones', texto: 'Las dos declaraciones firmadas' },
  { id: 'tasa', texto: 'Tasa de Tráfico pagada' },
  { id: 'equipo', texto: 'Casco, guantes, chaqueta, pantalón y botas para los prácticos' },
];
// { leidos: [bloques], papeles: [ids], examenes: { teorico: { fecha, apto }, circuito…, circulacion… } }
export async function mio() {
  const hay = new Map((await db.todos('ajustes')).filter(o => o.clave.startsWith('a2-')).map(o => [o.clave.slice(3), o.valor]));
  return { leidos: BLOQUES.map(b => b.n).filter(n => hay.get(`bloque-${n}`)), papeles: PAPELES.map(p => p.id).filter(id => hay.get(`papel-${id}`)),
    examenes: Object.fromEntries(EXAMENES.map(e => [e.id, hay.get(`examen-${e.id}`) || {}])) };
}
const guardar = (clave, valor) => db.guardar('ajustes', { clave: `a2-${clave}`, valor });
export const marcarBloque = (n, si) => guardar(`bloque-${n}`, si);
export const marcarPapel = (id, si) => guardar(`papel-${id}`, si);
export async function guardarExamen(id, datos) {
  const { examenes } = await mio();
  await guardar(`examen-${id}`, datos);
  // Se aprueban por orden: si este está aprobado, los anteriores también
  if (datos.apto) for (const e of EXAMENES.slice(0, EXAMENES.findIndex(x => x.id === id))) if (!examenes[e.id].apto) await guardar(`examen-${e.id}`, { ...examenes[e.id], apto: true });
}
// Un aprobado vale dos años, que vuelven a empezar al aprobar el examen siguiente (art. 53.1 del Reglamento)
export function valeHasta(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return aISO(new Date(a + 2, m - 1, Math.min(d, new Date(a + 2, m, 0).getDate())));
}
export const enDias = iso => { const d = diasHasta(iso); return d === 0 ? 'hoy' : d === 1 ? 'mañana' : d > 1 ? `en ${d} días` : ''; };

// Lo que se ve en la fila de Estudiar
export async function resumen() {
  const lista = Object.values((await mio()).examenes), hechos = lista.filter(x => x.apto).length;
  const proximo = lista.find(x => !x.apto && x.fecha >= hoyISO());
  return hechos === EXAMENES.length ? 'Aprobado' : proximo ? enDias(proximo.fecha) : hechos ? `${hechos}/3` : '';
}
