// Consultas de negocio sobre los datos guardados
import { db } from './db.js';
import { TEMAS, GRUPOS } from './temario.js';
import { PRUEBAS, mejorDe } from './pruebas.js';

export const ESTADOS_TEMA = [
  { id: 'sin', nombre: 'Sin empezar' },
  { id: 'primera', nombre: 'Primera vuelta' },
  { id: 'repasado', nombre: 'Repasado' },
  { id: 'dominado', nombre: 'Dominado' },
];
export const nombreEstado = id => (ESTADOS_TEMA.find(e => e.id === id) || ESTADOS_TEMA[0]).nombre;

// Temas oficiales + lo que el usuario ha guardado de cada uno (estado, apuntes, enlaces)
export async function temasConDatos() {
  const guardados = new Map((await db.todos('temas')).map(t => [t.n, t]));
  const intentos = await db.todos('intentos');
  const stats = statsPorTema(intentos);
  return TEMAS.map(t => ({
    ...t, estado: 'sin', apuntes: '', enlaces: [],
    ...(guardados.get(t.n) || {}),
    stats: stats.get(t.n) || { aciertos: 0, total: 0 },
  }));
}

export async function guardarTema(t) {
  const { n, estado, apuntes, enlaces } = t;
  await db.guardar('temas', { n, estado, apuntes, enlaces });
}

export const grupoDeTema = n => GRUPOS.find(g => n >= g.desde && n <= g.hasta);

// Número de preguntas esperado en el examen por grupo (reparto proporcional de 50 preguntas)
export const preguntasEsperadas = g => ((g.hasta - g.desde + 1) / 40 * 50);

function statsPorTema(intentos) {
  const m = new Map();
  for (const it of intentos) for (const r of [...(it.respuestas || []), ...(it.respuestasReserva || [])]) {
    const s = m.get(r.tema) || { aciertos: 0, total: 0 };
    s.total++; if (r.ok) s.aciertos++;
    m.set(r.tema, s);
  }
  return m;
}

export async function marcasDe(idPrueba) {
  const todas = await db.todos('marcas');
  return todas.filter(m => m.prueba === idPrueba).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
}

export async function resumenPruebas() {
  const todas = await db.todos('marcas');
  return PRUEBAS.map(p => {
    const ms = todas.filter(m => m.prueba === p.id).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
    return { prueba: p, marcas: ms, ultima: ms.at(-1) || null, mejor: mejorDe(p, ms.map(m => m.valor)) };
  });
}

export async function preguntas() { return db.todos('preguntas'); }
