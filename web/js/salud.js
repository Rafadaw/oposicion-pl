// Salud y dieta: cálculos (peso ideal del reconocimiento médico, gasto calórico, objetivo diario),
// tabla de alimentos y fotos de progreso (estas se quedan en el aparato).
import { db } from './db.js';
import { dbLocal } from './sincro.js';
import { estado, deISO, hoyISO, sumarDias } from './util.js';

export const ACTIVIDAD = [
  { id: 'baja', nombre: 'Poca', txt: 'Trabajo sentado y entrenas 1-2 días', f: 1.375 },
  { id: 'media', nombre: 'Moderada', txt: 'Entrenas 3-5 días a la semana', f: 1.55 },
  { id: 'alta', nombre: 'Alta', txt: 'Entrenas 6-7 días o trabajo físico', f: 1.725 },
];
export const RITMOS = [
  { kg: 0.25, nombre: 'Suave', txt: '¼ kg a la semana' },
  { kg: 0.5, nombre: 'Normal', txt: '½ kg a la semana' },
  { kg: 0.75, nombre: 'Rápido', txt: '¾ kg a la semana (cuesta rendir en los entrenos)' },
];
export const MOMENTOS = [
  ['desayuno', 'Desayuno'], ['almuerzo', 'Almuerzo'], ['comida', 'Comida'],
  ['merienda', 'Merienda'], ['cena', 'Cena'], ['otros', 'Picoteo y bebidas'],
];

export const datosSalud = () => ({ ritmo: 0.5, actividad: 'media', atletico: false, ...(estado.ajustes.salud || {}) });

// ---------- Reconocimiento médico ----------
// Decreto 179/2021, anexo II.A.1 (agente, turno libre): excluye «obesidad o delgadez superior al 25 % del peso ideal»,
// PI = 0,75 × (talla en cm − 150) + 50. Con complexión atlética se acepta hasta un 40 % de exceso.
export function pesoIdeal(altura) { return altura ? 0.75 * (altura - 150) + 50 : null; }
export function rangoMedico(altura, atletico) {
  const pi = pesoIdeal(altura);
  if (!pi) return null;
  return { pi, min: pi * 0.75, max: pi * 1.25, maxAtletico: pi * 1.4, maxAplicable: pi * (atletico ? 1.4 : 1.25) };
}
// bien / justo (a menos de 2 kg del límite) / mal
export function estadoMedico(peso, rango) {
  if (peso == null || !rango) return 'none';
  if (peso < rango.min || peso > rango.maxAplicable) return 'bad';
  if (peso < rango.min + 2 || peso > rango.maxAplicable - 2) return 'warn';
  return 'good';
}

export const imc = (peso, altura) => peso && altura ? peso / (altura / 100) ** 2 : null;
export function textoImc(v) {
  if (v == null) return '';
  return v < 18.5 ? 'bajo peso' : v < 25 ? 'peso normal' : v < 30 ? 'sobrepeso' : 'obesidad';
}

// ---------- Gasto y objetivo de calorías ----------
// Metabolismo basal de Mifflin-St Jeor y factor de actividad. El déficit sale del ritmo elegido
// (7.700 kcal ≈ 1 kg de grasa) y nunca baja del metabolismo basal ni de 1.500 (hombres) / 1.200 (mujeres).
export function calculo(peso) {
  const s = datosSalud(), sexo = estado.ajustes.sexo;
  if (!peso || !s.altura || !s.nacimiento) return null;
  const edad = new Date().getFullYear() - s.nacimiento;
  const tmb = 10 * peso + 6.25 * s.altura - 5 * edad + (sexo === 'H' ? 5 : -161);
  const gasto = tmb * (ACTIVIDAD.find(a => a.id === s.actividad) || ACTIVIDAD[1]).f;
  const bajar = s.pesoObjetivo && s.pesoObjetivo < peso - 0.2;
  const deficit = bajar ? s.ritmo * 7700 / 7 : 0;
  const suelo = Math.max(tmb, sexo === 'H' ? 1500 : 1200);
  let objetivo = Math.max(gasto - deficit, suelo);
  const recortado = bajar && gasto - deficit < suelo;
  if (s.kcalManual) objetivo = s.kcalManual;
  const redondo = v => Math.round(v / 10) * 10;
  // Proteína: 1,8 g por kg (ayuda a perder grasa sin perder músculo); grasa: 25 % de las calorías; el resto, hidratos.
  const prot = Math.round(1.8 * Math.min(peso, s.pesoObjetivo && s.pesoObjetivo < peso ? (peso + s.pesoObjetivo) / 2 : peso));
  const grasa = Math.round(objetivo * 0.25 / 9);
  const hc = Math.max(0, Math.round((objetivo - prot * 4 - grasa * 9) / 4));
  return { edad, tmb: redondo(tmb), gasto: redondo(gasto), objetivo: redondo(objetivo), deficit: Math.round(gasto - objetivo), recortado, manual: !!s.kcalManual, prot, grasa, hc, bajar };
}

// ---------- Medidas ----------
export async function medidas() {
  return (await db.todos('medidas')).sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.id - b.id);
}
export async function ultimoPeso() {
  return (await medidas()).filter(m => m.peso).at(-1) || null;
}
// Media de los 7 días anteriores a cada pesada (suaviza los cambios de agua del día a día)
export function mediaMovil(lista) {
  return lista.map(m => {
    const desde = sumarDias(m.fecha, -6);
    const ventana = lista.filter(x => x.fecha >= desde && x.fecha <= m.fecha);
    return { fecha: m.fecha, valor: ventana.reduce((s, x) => s + x.peso, 0) / ventana.length };
  });
}
// Ritmo en kg/semana por regresión lineal de las pesadas de las últimas 4 semanas (negativo = bajando)
export function ritmoReal(lista) {
  const desde = sumarDias(hoyISO(), -28);
  const p = lista.filter(m => m.fecha >= desde);
  if (p.length < 3) return null;
  const xs = p.map(m => deISO(m.fecha).getTime() / 864e5), ys = p.map(m => m.peso);
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length;
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (den === 0 || xs.at(-1) - xs[0] < 7) return null;
  return xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den * 7;
}

// ---------- Alimentos ----------
let tabla = null;
export async function alimentosApp() {
  if (!tabla) tabla = await fetch('contenido/alimentos.json').then(r => r.json()).catch(() => []);
  return tabla;
}
// Los propios llevan ref «m:<uid>» para reconocerlos igual en el PC y en el móvil
export async function todosAlimentos() {
  const propios = (await db.todos('alimentos')).map(a => ({ ...a, ref: 'm:' + a._uid, propio: true, g: 'Mis alimentos' }));
  return [...propios, ...(await alimentosApp()).map(a => ({ ...a, ref: a.id }))];
}
export const normalizar = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function buscar(lista, texto) {
  const palabras = normalizar(texto).split(/\s+/).filter(Boolean);
  if (!palabras.length) return lista;
  // Primero los que tienen todas las palabras en el nombre, luego los que empiezan antes por la primera, luego los más cortos
  const nota = a => {
    const n = normalizar(a.n), i = n.indexOf(palabras[0]);
    return (palabras.every(p => n.includes(p)) ? 0 : 1000) + (i < 0 ? 500 : i) + n.length / 100;
  };
  return lista.filter(a => { const n = normalizar(a.n + ' ' + a.g); return palabras.every(p => n.includes(p)); })
    .sort((a, b) => nota(a) - nota(b));
}
// Valores de una cantidad en gramos de un alimento (los datos van por 100 g)
export function nutrientes(al, gramos) {
  const f = gramos / 100, r1 = v => Math.round((v || 0) * f * 10) / 10;
  return { kcal: Math.round((al.kcal || 0) * f), p: r1(al.p), h: r1(al.h), gr: r1(al.gr) };
}
export async function comidasDe(fecha) {
  return (await db.todos('comidas')).filter(c => c.fecha === fecha).sort((a, b) => a.id - b.id);
}
export function totales(lista) {
  const t = { kcal: 0, p: 0, h: 0, gr: 0 };
  lista.forEach(c => { t.kcal += c.kcal || 0; t.p += c.p || 0; t.h += c.h || 0; t.gr += c.gr || 0; });
  return t;
}
// Alimentos usados últimamente (para tenerlos a mano), del más reciente al más antiguo
export async function recientes(n = 12) {
  const vistos = new Map();
  (await db.todos('comidas')).sort((a, b) => b.id - a.id).forEach(c => { if (c.ref && !vistos.has(c.ref)) vistos.set(c.ref, c); });
  return [...vistos.values()].slice(0, n);
}

// ---------- Fotos (solo en este aparato) ----------
async function tx(modo, fn) {
  const d = await dbLocal();
  return new Promise((ok, mal) => {
    const r = fn(d.transaction('fotos', modo).objectStore('fotos'));
    r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
  });
}
export const fotos = async () => (await tx('readonly', s => s.getAll())).sort((a, b) => a.fecha < b.fecha ? 1 : -1);
export const guardarFoto = f => tx('readwrite', s => s.put(f));
export const borrarFoto = id => tx('readwrite', s => s.delete(id));
export const borrarFotos = () => tx('readwrite', s => s.clear());
// Reduce la foto a 1080 px de lado como mucho para no llenar el móvil
export async function reducirFoto(archivo) {
  const img = await createImageBitmap(archivo);
  const k = Math.min(1, 1080 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
}
