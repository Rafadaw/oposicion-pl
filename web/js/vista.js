// Piezas de pantalla que comparten los apartados: cabecera, filas de subsección, número con − y +, y fecha en un toque
import { esc, hoyISO, sumarDias } from './util.js';
import { ico } from './iconos.js';

// Cabecera: botón redondo para volver, título y subtítulo, una acción (pastilla de color) y, debajo, el panel del apartado
export function cabecera({ titulo, sub = '', volver = '#hoy', textoVolver = 'Volver a Inicio', accion = '', panel = '', s = '' }) {
  return `<header class="cabecera${s ? ' s-' + s : ''}${panel ? '' : ' simple'}">
    <div class="cab-sup">
      ${volver ? `<a class="btn-redondo" href="${volver}" aria-label="${esc(textoVolver)}">${ico('izquierda')}</a>` : ''}
      <div class="cab-titulo"><h1>${titulo}</h1>${sub ? `<p class="suave">${sub}</p>` : ''}</div>
      ${accion}
    </div>${panel}
  </header>`;
}

// Botón con forma de pastilla del color del apartado (la acción principal de la cabecera)
export const pastilla = ({ id = '', href = '', i = 'mas', texto }) => href
  ? `<a class="btn-pastilla" href="${href}">${ico(i)}${texto}</a>`
  : `<button type="button" class="btn-pastilla" id="${id}">${ico(i)}${texto}</button>`;

// Una fila de subsección: icono de color, nombre, una línea de qué hay dentro y, si hay, un dato
export const fila = ({ href, i, titulo, desc = '', dato = '', s = '', id = '' }) => {
  const dentro = `<span class="ic">${ico(i)}</span><span class="txt"><strong>${titulo}</strong>${desc ? `<span>${desc}</span>` : ''}</span>${dato ? `<span class="dato">${dato}</span>` : ''}${ico('derecha', 'flecha')}`;
  return `<li class="${s ? 's-' + s : ''}">${href ? `<a href="${href}">${dentro}</a>` : `<button type="button" id="${id}">${dentro}</button>`}</li>`;
};

// Número grande con − y +; también se puede tocar el número para escribirlo
export const paso = ({ id, texto = '', unidad = '', etiqueta }) => `
  <div class="paso">
    <button type="button" class="mas-menos" data-paso="-1" aria-label="Menos" aria-controls="${id}">−</button>
    <label class="valor"><span class="sr">${esc(etiqueta)}</span><input id="${id}" inputmode="decimal" autocomplete="off" value="${esc(texto)}"><span aria-hidden="true">${esc(unidad)}</span></label>
    <button type="button" class="mas-menos" data-paso="1" aria-label="Más" aria-controls="${id}">+</button>
  </div>`;

// leer/escribir pasan del texto al número y al revés; salto, min y max pueden ser funciones (p. ej. según la prueba elegida)
export function enlazarPaso(cont, { leer, escribir, salto, min, max, inicial, alCambiar }) {
  const val = x => typeof x === 'function' ? x() : x;
  const inp = cont.querySelector('.paso input');
  cont.querySelectorAll('.paso [data-paso]').forEach(b => b.onclick = () => {
    const s = val(salto);
    let v = leer(inp.value);
    if (v == null || isNaN(v)) v = val(inicial) ?? val(min);
    else v = Number((v + Number(b.dataset.paso) * s).toFixed(4));
    inp.value = escribir(Math.min(val(max), Math.max(val(min), v)));
    alCambiar?.();
  });
  inp.addEventListener('input', () => alCambiar?.());
  inp.addEventListener('focus', () => inp.select());
  return inp;
}

// Fecha en un toque: Hoy, Ayer u otra del calendario
export function fechaRapida(fecha = hoyISO()) {
  const hoy = hoyISO(), ayer = sumarDias(hoy, -1);
  return `<div class="fila fecha-rapida">
    <div class="segmento" role="group" aria-label="Fecha"><button type="button" data-fecha="${hoy}" aria-pressed="${fecha === hoy}">Hoy</button><button type="button" data-fecha="${ayer}" aria-pressed="${fecha === ayer}">Ayer</button></div>
    <input type="date" class="fecha-chica" value="${fecha}" max="${hoy}" aria-label="Otra fecha">
  </div>`;
}
// Devuelve una función que lee la fecha elegida. En el PC se puede teclear una que aún no ha llegado: quien la guarda lo mira (SIN_LLEGAR)
export const SIN_LLEGAR = 'Esa fecha aún no ha llegado.';
export function enlazarFecha(cont, alCambiar) {
  const inp = cont.querySelector('.fecha-rapida input');
  const marcar = () => cont.querySelectorAll('.fecha-rapida [data-fecha]').forEach(b => b.setAttribute('aria-pressed', b.dataset.fecha === inp.value));
  cont.querySelectorAll('.fecha-rapida [data-fecha]').forEach(b => b.onclick = () => { inp.value = b.dataset.fecha; marcar(); alCambiar?.(); });
  inp.onchange = () => { marcar(); alCambiar?.(); };
  return () => inp.value || hoyISO();
}

// Grupo de botones de los que solo uno está pulsado (Entreno / Test…)
export const segmento = (nombre, opciones, actual, etiqueta) =>
  `<div class="segmento" role="group" aria-label="${esc(etiqueta)}">${opciones.map(([k, t]) => `<button type="button" data-${nombre}="${k}" aria-pressed="${k === actual}">${t}</button>`).join('')}</div>`;
