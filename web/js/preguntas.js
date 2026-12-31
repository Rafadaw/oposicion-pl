// Banco de preguntas: lectura de CSV/JSON, duplicados y corrección con la penalización del examen
import { db, leerBorrados } from './db.js';
import { GRUPOS } from './temario.js';
import { barajar } from './util.js';

export const ORIGENES = { ia: 'Generadas con IA', importada: 'Importadas' };
export const SEG_POR_PREGUNTA = 72;   // 60 minutos / 50 preguntas
export const PENALIZACION = 1 / 3;    // cada error resta un tercio de acierto (4 opciones)
export const CABECERA = ['tema', 'enunciado', 'a', 'b', 'c', 'd', 'correcta', 'explicacion', 'fuente'];

export const normalizar = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();

// ¿Están en el texto todas las palabras buscadas? Da igual el orden y las tildes
export const coincide = (texto, buscado) => { const t = normalizar(texto); return normalizar(buscado).split(' ').every(p => t.includes(p)); };

// Lector de CSV que respeta comillas. Detecta ';' o ',' por la cabecera.
export function leerCSV(texto) {
  texto = texto.replace(/^﻿/, '');
  const primera = texto.split(/\r?\n/, 1)[0];
  const sep = (primera.match(/;/g) || []).length >= (primera.match(/,/g) || []).length ? ';' : ',';
  const filas = []; let fila = [], campo = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else comillas = false; }
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo); filas.push(fila); fila = []; campo = '';
    } else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  return filas.filter(f => f.some(x => x.trim()));
}

const LETRAS = { a: 0, b: 1, c: 2, d: 3, '1': 0, '2': 1, '3': 2, '4': 3 };

// Convierte filas (objetos con las columnas de CABECERA) en preguntas válidas, con informe de errores
export function validar(filas) {
  const ok = [], errores = [];
  filas.forEach((f, i) => {
    const linea = f._linea || i + 1;
    const tema = Number(String(f.tema ?? '').replace(/\D/g, ''));
    const opciones = ['a', 'b', 'c', 'd'].map(k => String(f[k] ?? '').trim());
    const correcta = LETRAS[String(f.correcta ?? '').trim().toLowerCase().replace(/[).]/g, '')];
    const enunciado = String(f.enunciado ?? '').trim();
    let fallo = '';
    if (!(tema >= 1 && tema <= 40)) fallo = 'el tema debe ser un número del 1 al 40';
    else if (!enunciado) fallo = 'falta el enunciado';
    else if (opciones.some(o => !o)) fallo = 'faltan opciones (a, b, c y d)';
    else if (correcta == null) fallo = 'la correcta debe ser a, b, c o d';
    if (fallo) { errores.push(`Línea ${linea}: ${fallo}`); return; }
    ok.push({ tema, enunciado, opciones, correcta, explicacion: String(f.explicacion ?? '').trim(), fuente: String(f.fuente ?? '').trim() });
  });
  return { ok, errores };
}

export function filasDesdeTexto(nombre, texto) {
  if (/\.json$/i.test(nombre) || /^\s*[[{]/.test(texto)) {
    let datos = JSON.parse(texto);
    if (!Array.isArray(datos)) datos = datos.preguntas || [];
    return datos.map((p, i) => Array.isArray(p.opciones)
      ? { tema: p.tema, enunciado: p.enunciado, a: p.opciones[0], b: p.opciones[1], c: p.opciones[2], d: p.opciones[3], correcta: typeof p.correcta === 'number' ? 'abcd'[p.correcta] : p.correcta, explicacion: p.explicacion, fuente: p.fuente, _linea: i + 1 }
      : { ...p, _linea: i + 1 });
  }
  const filas = leerCSV(texto);
  if (!filas.length) return [];
  const cab = filas[0].map(c => normalizar(c).replace(/ /g, ''));
  const tieneCab = cab.includes('enunciado');
  const columnas = tieneCab ? cab : CABECERA;
  return filas.slice(tieneCab ? 1 : 0).map((f, i) => {
    const o = { _linea: i + (tieneCab ? 2 : 1) };
    columnas.forEach((c, j) => { o[c] = f[j]; });
    return o;
  });
}

// Guarda las preguntas nuevas saltando las repetidas (mismo enunciado)
export async function importar(preguntasValidas, origen) {
  const existentes = new Set((await db.todos('preguntas')).map(p => normalizar(p.enunciado)));
  const nuevas = [], repetidas = [];
  for (const p of preguntasValidas) {
    const k = normalizar(p.enunciado);
    if (existentes.has(k)) { repetidas.push(p); continue; }
    existentes.add(k);
    nuevas.push({ ...p, origen, revisada: origen !== 'ia', creada: new Date().toISOString().slice(0, 10) });
  }
  if (nuevas.length) await db.guardarVarios('preguntas', nuevas);
  return { nuevas: nuevas.length, repetidas: repetidas.length };
}

export function aCSV(preguntas) {
  const q = v => /[;"\n\r]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v;
  return '﻿' + [CABECERA.join(';'), ...preguntas.map(p =>
    [p.tema, p.enunciado, ...p.opciones, 'abcd'[p.correcta], p.explicacion || '', p.fuente || ''].map(q).join(';'))].join('\r\n');
}

// Reparto de N preguntas entre los 7 grupos en proporción a su número de temas (método del mayor resto)
export function cuposPorGrupo(total) {
  const cupos = GRUPOS.map(g => ({ g, cupo: (g.hasta - g.desde + 1) / 40 * total }));
  cupos.forEach(c => { c.n = Math.floor(c.cupo); c.resto = c.cupo - c.n; });
  const falta = total - cupos.reduce((s, c) => s + c.n, 0);
  [...cupos].sort((a, b) => b.resto - a.resto).slice(0, falta).forEach(c => c.n++);
  return cupos;
}
export const RESERVA = 10;   // preguntas de reserva del examen (bases BOP 204/2026)

// Simulacro oficial: 50 preguntas + 10 de reserva, todas repartidas por grupos
export function elegirSimulacro(banco) {
  const principales = [], reserva = [];
  const c50 = cuposPorGrupo(50), c10 = cuposPorGrupo(RESERVA);
  c50.forEach((c, i) => {
    const del = barajar(banco.filter(p => p.tema >= c.g.desde && p.tema <= c.g.hasta));
    principales.push(...del.slice(0, c.n));
    reserva.push(...del.slice(c.n, c.n + c10[i].n));
  });
  return { principales: barajar(principales), reserva: barajar(reserva), faltan: c50.map((c, i) => ({ g: c.g, necesita: c.n + c10[i].n, hay: banco.filter(p => p.tema >= c.g.desde && p.tema <= c.g.hasta).length })).filter(x => x.hay < x.necesita) };
}

// Elige preguntas para un test a medida
export function elegir(banco, { temas, numero }) {
  const pool = temas?.length ? banco.filter(p => temas.includes(p.tema)) : banco;
  return barajar(pool).slice(0, numero);
}

export function corregir(preguntas, respuestas) {
  let aciertos = 0, errores = 0, blanco = 0;
  const detalle = preguntas.map((p, i) => {
    const r = respuestas[i];
    const ok = r === p.correcta;
    if (r == null) blanco++; else if (ok) aciertos++; else errores++;
    return { pid: p.id, tema: p.tema, elegida: r ?? null, correcta: p.correcta, ok: r != null && ok, blanco: r == null };
  });
  const neta = aciertos - errores * PENALIZACION;
  const nota50 = Math.max(0, neta / preguntas.length * 50);
  return { aciertos, errores, blanco, neta, nota50, respuestas: detalle };
}

export const INSTRUCCIONES_IA = `Genera preguntas tipo test para la oposición a agente de Policía Local de la Comunitat Valenciana (temario del Decreto 179/2021).
Tema: [NÚMERO Y TÍTULO DEL TEMA]
Basándote en: [PEGA AQUÍ TUS APUNTES O EL TEXTO DE LA LEY]

Condiciones:
- 20 preguntas, cada una con 4 opciones (a, b, c, d) y una sola correcta.
- Distractores verosímiles; nada de «todas las anteriores».
- Indica el artículo o la norma en que se basa cada pregunta.

Devuélvelo como CSV separado por punto y coma, en UTF-8, con esta cabecera exacta:
tema;enunciado;a;b;c;d;correcta;explicacion;fuente
(en «tema» solo el número; en «correcta» la letra; entrecomilla los textos que lleven punto y coma).`;

// ---------- Preguntas que trae la app (contenido/preguntas.json, generadas con IA a partir de los temas) ----------
// Cada una lleva un _uid y una clave fijos («app:<id>»): así no se duplican al sincronizar PC y móvil, y si la borras no vuelve.
// Si se corrige en una versión nueva de la app, se actualiza salvo que ya la hayas revisado o editado tú.
const huella = p => [p.tema, p.enunciado, ...p.opciones, p.correcta, p.explicacion, p.fuente].join('|');
export async function cargarPreguntasApp() {
  const lista = await fetch('contenido/preguntas.json').then(r => r.ok ? r.json() : []).catch(() => []);
  if (!lista.length) return 0;
  let hash = 7;
  for (const p of lista) for (const c of huella(p)) hash = (hash * 31 + c.charCodeAt(0)) % 2147483647;
  const firma = `${lista.length}-${hash}`;
  if (localStorage.getItem('preguntasApp') === firma) return 0;   // nada nuevo desde la última vez
  const todas = await db.todos('preguntas');
  const porUid = new Map(todas.map(p => [p._uid, p]));
  const borrados = await leerBorrados();
  const enunciados = new Set(todas.filter(p => !String(p._uid).startsWith('app:')).map(p => normalizar(p.enunciado)));
  const guardar = [];
  for (const q of lista) {
    const uid = 'app:' + q.id, h = huella(q), ya = porUid.get(uid);
    if (borrados[uid]) continue;
    const datos = { tema: q.tema, enunciado: q.enunciado, opciones: q.opciones, correcta: q.correcta, explicacion: q.explicacion || '', fuente: q.fuente || '' };
    if (!ya) {
      if (enunciados.has(normalizar(q.enunciado))) continue;   // ya la tenías importada por tu cuenta
      // clave fija (la misma en todos los aparatos, para que los tests sincronizados apunten a la misma pregunta)
      guardar.push({ ...datos, id: 5e14 + q.n, _uid: uid, origen: 'ia', revisada: false, app: q.id, appHuella: h, creada: new Date().toISOString().slice(0, 10) });
    } else if (ya.appHuella !== h && !ya.revisada) guardar.push({ ...ya, ...datos, appHuella: h });
  }
  if (guardar.length) await db.guardarVarios('preguntas', guardar);
  localStorage.setItem('preguntasApp', firma);
  return guardar.length;
}
// Al borrar todo o restaurar una copia de otra versión faltan preguntas de la app, aunque ya se hubieran cargado
export function reponerPreguntasApp() {
  localStorage.removeItem('preguntasApp');
  return cargarPreguntasApp().catch(() => 0);      // si falla, se cargan la próxima vez que se abra
}
