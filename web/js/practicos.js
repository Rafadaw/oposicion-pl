// Supuestos prácticos (cuarto ejercicio) y traducción de valenciano (quinto ejercicio): carga, importación y corrección.
// Formato descrito en contenido/PRACTICOS.md.
import { db } from './db.js';
import { leerCSV, normalizar } from './preguntas.js';

export const EXAMEN = {
  supuesto: { minutos: 60, max: 50, minimo: 25, nombre: 'Supuesto práctico' },
  valenciano: { minutos: 30, max: 4, nombre: 'Valenciano' },
};

const cache = {};
async function deArchivo(tipo) {
  if (!cache[tipo]) {
    cache[tipo] = fetch(`contenido/${tipo === 'supuesto' ? 'supuestos' : 'valenciano'}.json`)
      .then(r => r.ok ? r.json() : []).catch(() => []);
  }
  return (await cache[tipo]).map(c => ({ ...c, tipo, origen: 'app' }));
}

// Todos los ejercicios de un tipo: los que trae la app y los importados
export async function ejercicios(tipo) {
  const propios = (await db.todos('casos')).filter(c => c.tipo === tipo);
  return [...await deArchivo(tipo), ...propios];
}
export async function ejercicio(tipo, id) { return (await ejercicios(tipo)).find(c => c.id === id); }

export async function practicasDe(tipo) {
  return (await db.todos('practicas')).filter(p => p.tipo === tipo).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
}

// ---------- Validación ----------
const txt = v => String(v ?? '').trim();
const lista = (v, sep = '|') => Array.isArray(v) ? v.map(txt).filter(Boolean) : txt(v).split(sep).map(txt).filter(Boolean);

function validarSupuesto(c, n) {
  const caso = txt(c.caso), titulo = txt(c.titulo) || `Supuesto ${n}`;
  const preguntas = (Array.isArray(c.preguntas) ? c.preguntas : []).map(p => ({
    texto: txt(p.texto ?? p.pregunta), puntos: Number(String(p.puntos ?? '').replace(',', '.')) || 0,
    pauta: lista(p.pauta), respuesta: txt(p.respuesta),
  })).filter(p => p.texto);
  if (!caso) return `«${titulo}»: falta el caso`;
  if (!preguntas.length) return `«${titulo}»: no tiene preguntas`;
  // Si los puntos no suman 50, se reparten en proporción (o a partes iguales si no hay), de medio en medio punto
  const suma = preguntas.reduce((s, p) => s + p.puntos, 0);
  if (suma !== 50) {
    const partes = preguntas.map((p, i) => { const x = (suma > 0 ? p.puntos / suma : 1 / preguntas.length) * 100; return { i, n: Math.floor(x), resto: x % 1 }; });
    const faltan = 100 - partes.reduce((s, x) => s + x.n, 0);
    [...partes].sort((a, b) => b.resto - a.resto).slice(0, faltan).forEach(x => x.n++);
    partes.forEach(x => { preguntas[x.i].puntos = x.n / 2; });
  }
  const temas = lista(c.temas, /[|,\s]+/).map(Number).filter(t => t >= 1 && t <= 40);
  return { tipo: 'supuesto', titulo, caso, temas, preguntas };
}

function validarValenciano(c, n) {
  const titulo = txt(c.titulo) || `Ejercicio ${n}`;
  const parte = p => p && txt(p.texto) ? {
    texto: txt(p.texto), solucion: txt(p.solucion),
    claves: (Array.isArray(p.claves) ? p.claves : lista(p.claves).map(x => x.split('='))).map(k => [txt(k[0]), txt(k[1])]).filter(k => k[0] && k[1]),
  } : null;
  const valCas = parte(c.valCas), casVal = parte(c.casVal);
  if (!valCas && !casVal) return `«${titulo}»: faltan los textos`;
  if (!valCas?.solucion && !casVal?.solucion) return `«${titulo}»: faltan las traducciones de referencia`;
  return { tipo: 'valenciano', titulo, valCas, casVal };
}

// Lee un archivo JSON o CSV y devuelve { ok: [ejercicios], errores: [textos] }
export function leerArchivo(tipo, nombre, texto) {
  let crudos;
  if (/\.json$/i.test(nombre) || /^\s*[[{]/.test(texto)) {
    crudos = JSON.parse(texto);
    if (!Array.isArray(crudos)) crudos = crudos.supuestos || crudos.ejercicios || crudos.valenciano || [crudos];
  } else {
    const filas = leerCSV(texto);
    const cab = (filas.shift() || []).map(c => normalizar(c).replace(/ /g, '_'));
    const obj = f => Object.fromEntries(cab.map((c, i) => [c, f[i]]));
    if (tipo === 'supuesto') {
      const porId = new Map();
      for (const f of filas.map(obj)) {
        const id = txt(f.caso_id) || txt(f.titulo);
        if (!porId.has(id)) porId.set(id, { titulo: f.titulo, temas: f.temas, caso: f.caso, preguntas: [] });
        porId.get(id).preguntas.push({ texto: f.pregunta, puntos: f.puntos, pauta: f.pauta, respuesta: f.respuesta });
      }
      crudos = [...porId.values()];
    } else {
      crudos = filas.map(obj).map(f => ({
        titulo: f.titulo,
        valCas: { texto: f.texto_val, solucion: f.solucion_cas, claves: f.claves_val },
        casVal: { texto: f.texto_cas, solucion: f.solucion_val, claves: f.claves_cas },
      }));
    }
  }
  const ok = [], errores = [];
  crudos.forEach((c, i) => {
    const r = (tipo === 'supuesto' ? validarSupuesto : validarValenciano)(c || {}, i + 1);
    typeof r === 'string' ? errores.push(r) : ok.push(r);
  });
  return { ok, errores };
}

export async function importarEjercicios(lista) {
  const existentes = new Set((await db.todos('casos')).map(c => c.tipo + normalizar(c.titulo)));
  let nuevas = 0, repetidas = 0;
  const base = Date.now();
  for (const [i, c] of lista.entries()) {
    if (existentes.has(c.tipo + normalizar(c.titulo))) { repetidas++; continue; }
    await db.guardar('casos', { ...c, id: `imp-${base}-${i}`, origen: 'importado', importado: new Date().toISOString().slice(0, 10) });
    nuevas++;
  }
  return { nuevas, repetidas };
}

export const INSTRUCCIONES = {
  supuesto: `Escribe un supuesto práctico para la oposición a agente de Policía Local de la Comunitat Valenciana (cuarto ejercicio: preguntas sobre un caso, 1 hora, de 0 a 50 puntos).
Tema o situación: [POR EJEMPLO: ACCIDENTE CON CONDUCTOR EBRIO, TEMAS 32 A 34]
Basándote en: [PEGA AQUÍ TUS APUNTES O EL TEXTO DE LA LEY]

Condiciones:
- Un caso realista de 2 a 4 párrafos, con personas y lugares ficticios.
- Entre 4 y 6 preguntas; los puntos suman 50.
- Para cada pregunta: de 3 a 6 ideas que el corrector buscará (pauta) y una respuesta modelo que cite norma y artículo. No inventes artículos.

Devuélvelo solo como JSON (UTF-8) con esta forma:
[{"titulo": "...", "temas": [32, 33], "caso": "...", "preguntas": [{"texto": "...", "puntos": 10, "pauta": ["...", "..."], "respuesta": "..."}]}]`,
  valenciano: `Escribe ejercicios de traducción para el ejercicio de valenciano de la oposición a agente de Policía Local de València (traducir un texto del valenciano al castellano y otro del castellano al valenciano en 30 minutos).
Número de ejercicios: [POR EJEMPLO: 5]

Condiciones:
- Valenciano normativo de la AVL, registro administrativo.
- Cada texto de 80 a 130 palabras, sobre temas municipales o de la policía local (ordenanzas, tráfico, avisos, notas de prensa).
- Para cada texto, una traducción de referencia y de 4 a 8 palabras o giros difíciles con su traducción.

Devuélvelo solo como JSON (UTF-8) con esta forma:
[{"titulo": "...", "valCas": {"texto": "text en valencià", "solucion": "traducción", "claves": [["vorera", "acera"]]}, "casVal": {"texto": "texto en castellano", "solucion": "traducció", "claves": [["acera", "vorera"]]}}]`,
};
