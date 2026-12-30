// Registro de cambios de los temas (contenido/cambios.json): qué ha cambiado en cada versión, para corregir los que estén impresos.
// Cómo se apunta un cambio: contenido/FORMATO.md. Antes de publicar, robot/cambios.py comprueba que no falta ninguno.
import { estado, cambiarAjustes } from './util.js';

let datos = null;
export async function registro() {
  if (!datos) {
    try { datos = await fetch('contenido/cambios.json').then(r => r.ok ? r.json() : null); } catch { /* sin conexión ni copia: se vuelve a intentar en la próxima pantalla */ }
  }
  return datos || { versiones: [] };
}

// Lo de abajo cuenta con que la pantalla haya esperado antes a registro()
const versiones = () => datos?.versiones || [];
export const cambios = n => versiones().flatMap(v => v.temas.map(c => ({ ...c, version: v.version, fecha: v.fecha }))).filter(c => !n || c.tema === n);
// Última vez que se revisó un tema, cambiara o no: lo que el BOE publicó hasta ese día ya está mirado
export const revisadoEn = n => versiones().find(v => v.temas.some(c => c.tema === n) || v.iguales?.temas.includes(n))?.fecha || '';

// «Ya lo he corregido»: se guarda con los ajustes, así que pasa del PC al móvil
export const corregido = c => (estado.ajustes.corregidos || []).includes(c.id);
export const porCorregir = n => cambios(n).filter(c => !corregido(c));
export function marcarCorregido(id, si) {
  const ids = new Set(estado.ajustes.corregidos || []);
  si ? ids.add(id) : ids.delete(id);
  return cambiarAjustes({ corregidos: [...ids] });
}

// El texto como se ve en el papel: sin negritas, guiones de lista, barras de tabla ni direcciones de enlaces
const sinFormato = t => t.split('\n').map(l => l.replace(/^\s*(?:[->]|\d+\.|#{2,3})\s+/, '').replace(/^\||\|\s*$/g, '').replace(/\s*\|\s*/g, ' · ')
  .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1').replace(/\*\*?/g, '').trim()).filter(Boolean).join('\n');

// Qué se quita y qué se pone, y lo que sigue igual delante y detrás
export function comparar(antes, ahora) {
  const palabras = t => sinFormato(t).split(/ |(?=\n)/);
  const a = palabras(antes), b = palabras(ahora), corto = Math.min(a.length, b.length);
  let i = 0, j = 0;
  while (i < corto && a[i] === b[i]) i++;
  while (j < corto - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  const trozo = (x, desde, hasta) => x.slice(desde, hasta).join(' ').trim();
  return { delante: trozo(a, 0, i), quita: trozo(a, i, a.length - j), pone: trozo(b, i, b.length - j), detras: trozo(a, a.length - j) };
}
