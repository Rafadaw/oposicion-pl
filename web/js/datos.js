// Consultas de negocio sobre los datos guardados
import { db } from './db.js';
import { TEMAS, GRUPOS } from './temario.js';
import { PRUEBAS, mejorDe } from './pruebas.js';
import { fallosPorTema } from './analisis.js';
import { cuposPorGrupo } from './preguntas.js';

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
  const fallos = fallosPorTema(await db.todos('intentos'));      // como en Evolución: sin contar los repasos
  return TEMAS.map(t => ({
    ...t, estado: 'sin', apuntes: '', enlaces: [],
    ...(guardados.get(t.n) || {}),
    stats: stats(fallos.get(t.n)),
  }));
}
const stats = s => s ? { aciertos: s.n - s.mal - s.blanco, total: s.n } : { aciertos: 0, total: 0 };

export const grupoDeTema = n => GRUPOS.find(g => n >= g.desde && n <= g.hasta);

// Preguntas de cada grupo en el examen: las 50, repartidas como en el simulacro
export const preguntasEsperadas = g => cuposPorGrupo(50).find(c => c.g === g).n;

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
