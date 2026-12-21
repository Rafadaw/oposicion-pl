// Utilidades compartidas: escape de HTML, fechas, avisos y diálogos.
import { leerAjustes, guardarAjustes } from './db.js';
import { pruebaPorId } from './pruebas.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- Estado global de ajustes ----
export const estado = { ajustes: null };
export async function cargarAjustes() { estado.ajustes = await leerAjustes(); return estado.ajustes; }
export async function cambiarAjustes(cambios) {
  estado.ajustes = { ...estado.ajustes, ...cambios };
  await guardarAjustes(estado.ajustes);
  aplicarApariencia();
}
export function minimaDe(idPrueba) {
  const a = estado.ajustes, p = pruebaPorId(idPrueba);
  const m = (a.minimas && a.minimas[idPrueba]) || p.minima;
  return m[a.sexo] ?? p.minima[a.sexo];
}
// Apariencia (es de cada aparato): fondo, color de acento, letra, tamaño y alto contraste.
// Quien venía de la versión 10 conserva algo parecido a lo que eligió (modo claro/oscuro y combinación de colores).
const DE_TEMA = { menta: 'menta', violeta: 'lavanda', atardecer: 'melocoton', bosque: 'menta', sobrio: 'cielo' };
export const fondoDe = a => a.fondo || { oscuro: 'oscuro', claro: 'crema' }[a.modo] || 'auto';
export const colorDe = a => a.color || DE_TEMA[a.tema] || 'lavanda';
export const contrasteDe = a => a.contraste ?? a.modo === 'contraste';
// «Automático»: crema de día y noche pastel cuando el aparato está en modo oscuro. Con alto contraste, siempre blanco.
export function fondoAplicado(a = estado.ajustes) {
  const f = fondoDe(a);
  if (contrasteDe(a)) return 'crema';
  return f === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'noche' : 'crema') : f;
}
export function aplicarApariencia() {
  const a = estado.ajustes, html = document.documentElement;
  const fondo = fondoAplicado(a), contraste = contrasteDe(a);
  html.style.fontSize = a.tamano + '%';
  html.dataset.fondo = fondo;
  html.dataset.color = colorDe(a);
  html.dataset.letra = a.letra === 'clasica' ? 'clasica' : 'redonda';
  html.toggleAttribute('data-contraste', !!contraste);
  html.classList.toggle('sin-animaciones', !!a.reducirAnimaciones);
  const barra = contraste ? '#FFFFFF' : { crema: '#FAF7F2', noche: '#1D2233', oscuro: '#15171C', clasico: '#0C447C' }[fondo];
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', barra);
}

// ---- Fechas (siempre en hora local, formato AAAA-MM-DD) ----
export const hoyISO = () => aISO(new Date());
export function aISO(d) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export const deISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const sumarDias = (iso, n) => { const d = deISO(iso); d.setDate(d.getDate() + n); return aISO(d); };
export function diasHasta(iso) {
  if (!iso) return null;
  return Math.round((deISO(iso) - deISO(hoyISO())) / 86400000);
}
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const nombreMes = m => MESES[m];
export function fechaLarga(iso) { const d = deISO(iso); return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`; }
export function fechaCorta(iso) { const d = deISO(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; }
export const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---- Aviso breve con opción de deshacer ----
let temporizador = null;
export function avisar(texto, deshacer) {
  const el = document.getElementById('aviso');
  el.innerHTML = esc(texto) + (deshacer ? ' <button type="button">Deshacer</button>' : '');
  el.classList.add('ver');
  if (deshacer) el.querySelector('button').onclick = () => { el.classList.remove('ver'); deshacer(); };
  clearTimeout(temporizador);
  temporizador = setTimeout(() => el.classList.remove('ver'), deshacer ? 6000 : 3000);
}

// ---- Diálogo modal ----
// abrirDialogo(titulo, htmlCuerpo, alMontar(el, cerrar), { clase }) -> devuelve promesa que se resuelve al cerrar
// clase: 'hoja' = sube desde abajo en el móvil; 's-fisico', 's-salud'… = color del apartado
export function abrirDialogo(titulo, cuerpo, alMontar, { clase = '' } = {}) {
  const dlg = document.getElementById('dialogo');
  // Sin clase propia, el diálogo toma el color de la sección en la que se abre
  const seccion = (document.querySelector('main')?.className.match(/\bs-[a-z]+/) || [''])[0];
  dlg.className = /\bs-[a-z]+/.test(clase) ? clase : `${clase} ${seccion}`.trim();
  dlg.innerHTML = `<div class="dlg"><div class="dlg-cab"><h2>${esc(titulo)}</h2>
    <button class="btn-txt" type="button" data-cerrar aria-label="Cerrar">✕</button></div>${cuerpo}</div>`;
  return new Promise(ok => {
    const cerrar = valor => { dlg.close(); ok(valor); };
    dlg.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = () => cerrar(null));
    // Si el diálogo ya se ha vuelto a abrir con otro contenido, el aviso de cierre es del anterior: se ignora
    dlg.onclose = () => { if (!dlg.open) ok(null); };
    dlg.showModal();
    alMontar?.(dlg, cerrar);
  });
}

export async function confirmar(texto, boton = 'Borrar') {
  return abrirDialogo('¿Seguro?', `<p>${esc(texto)}</p>
    <div class="fila entre" style="margin-top:1rem"><button class="btn" data-cerrar>Cancelar</button>
    <button class="btn principal" id="dlg-si">${esc(boton)}</button></div>`,
    (el, cerrar) => { el.querySelector('#dlg-si').onclick = () => cerrar(true); });
}

export function barajar(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function descargar(nombre, contenido, tipo = 'application/json') {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function elegirArchivo(accept) {
  return new Promise(ok => {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept });
    i.onchange = () => ok(i.files[0] || null);
    i.click();
  });
}
