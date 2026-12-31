// Gráficas en SVG hechas a mano (sin librerías, funcionan sin conexión).
// Cada punto lleva data-info: al tocarlo, su dato aparece en la línea .g-info de debajo de la gráfica.
import { esc, deISO, sumarDias, hoyISO } from './util.js';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const diaMes = iso => { const d = deISO(iso); return `${d.getDate()} ${MESES[d.getMonth()]}`; };
export const diaMesLargo = iso => { const d = deISO(iso); return `${d.getDate()} de ${MESES_LARGOS[d.getMonth()]}`; };
export const dias = (desde, hasta) => Math.round((deISO(hasta) - deISO(desde)) / 864e5);
export const coma = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d + 0).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: d });

// Recta de regresión y = a + b·x (null si no hay al menos 2 puntos distintos)
export function regresion(xs, ys) {
  const n = xs.length;
  if (n < 2) return null;
  const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (!den) return null;
  const b = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den;
  return { a: my - b * mx, b };
}

// Tendencia de una serie con fecha: cuánto cambia al día. Pide al menos 3 datos que ocupen 7 días o más.
// fechaPara(v): cuándo llegaría a v siguiendo la tendencia (null si va en la otra dirección, ya está o la fecha ya ha pasado)
export function tendenciaFechas(serie, { ventana = 56 } = {}) {
  if (!serie.length) return null;
  const fin = serie.at(-1).fecha, desde = sumarDias(fin, -ventana);
  const p = serie.filter(x => x.fecha >= desde);
  if (p.length < 3 || dias(p[0].fecha, fin) < 7) return null;
  const ref = p[0].fecha;
  const r = regresion(p.map(x => dias(ref, x.fecha)), p.map(x => x.valor));
  if (!r) return null;
  const valorEn = iso => r.a + r.b * dias(ref, iso);
  const fechaPara = v => {
    if (!r.b) return null;
    const x = (v - r.a) / r.b;
    const f = x > dias(ref, fin) ? sumarDias(ref, Math.ceil(x)) : '';
    return f >= hoyISO() ? f : null;
  };
  return { porDia: r.b, porSemana: r.b * 7, valorEn, fechaPara, desde: p[0].fecha, hasta: fin };
}

// Ancho del dibujo parecido al de la pantalla, para que las letras salgan a su tamaño (en el móvil y en el PC)
const anchoAuto = () => Math.round(Math.min(960, Math.max(300, (document.getElementById('contenido')?.clientWidth || 640) - 56)));

// Zona de dibujo: X por fecha (o por posición) e Y por valor. invertir: el valor menor va arriba (tiempos: más arriba = mejor)
export function lienzo({ ancho = anchoAuto(), alto = 240, iz = 46, de = 16, ar = 16, ab = 28, desde, hasta, n, yMin, yMax, invertir = false }) {
  const anchoUtil = ancho - iz - de, altoUtil = alto - ar - ab;
  const total = desde ? Math.max(1, dias(desde, hasta)) : Math.max(1, n - 1);
  const X = v => iz + (desde ? dias(desde, v) : (n > 1 ? v : total / 2)) / total * anchoUtil;
  const Y = v => invertir ? ar + (v - yMin) / (yMax - yMin) * altoUtil : ar + (yMax - v) / (yMax - yMin) * altoUtil;
  return { X, Y, ancho, alto, iz, de, ar, ab, x0: iz, x1: ancho - de, y0: ar, y1: alto - ab };
}

// Margen arriba y abajo para que nada quede pegado al borde
export function rango(valores, { minimo = 0, pad = 0.12 } = {}) {
  let lo = Math.min(...valores), hi = Math.max(...valores);
  const m = Math.max((hi - lo) * pad, minimo);
  return [lo - m, hi + m];
}

// Valores redondos para las rayas del eje vertical (unas 4)
export function marcasEje(yMin, yMax, n = 4) {
  const bruto = (yMax - yMin) / n;
  const salto = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 15, 20, 30, 60, 120].find(x => x >= bruto) || bruto;
  const lista = [];
  for (let v = Math.ceil(yMin / salto) * salto; v <= yMax + 1e-9; v += salto) lista.push(Number(v.toFixed(4)));
  return lista;
}

// Rayas horizontales con su valor a la izquierda
export const rejillaY = (l, valores, etiqueta) => valores.map(v => `<line class="g-rejilla" x1="${l.x0}" x2="${l.x1}" y1="${l.Y(v).toFixed(1)}" y2="${l.Y(v).toFixed(1)}"/>
  <text x="${l.x0 - 7}" y="${(l.Y(v) + 4).toFixed(1)}" text-anchor="end">${esc(etiqueta(v))}</text>`).join('');

// Fechas abajo: 3 o 4 repartidas
export function ejeFechas(l, desde, hasta) {
  const total = dias(desde, hasta);
  const marcas = total < 3 ? [desde, hasta].filter((x, i, a) => a.indexOf(x) === i) : [0, 1 / 3, 2 / 3, 1].map(f => sumarDias(desde, Math.round(total * f)));
  return marcas.map((f, i) => `<text x="${l.X(f).toFixed(1)}" y="${l.alto - 8}" text-anchor="${i === 0 ? 'start' : i === marcas.length - 1 ? 'end' : 'middle'}">${diaMes(f)}</text>`).join('');
}

// Línea horizontal con su nombre encima (a la derecha o, con izquierda, a la izquierda)
export const lineaH = (l, v, clase, texto, claseTexto, izquierda = false) => `<line class="${clase}" x1="${l.x0}" x2="${l.x1}" y1="${l.Y(v).toFixed(1)}" y2="${l.Y(v).toFixed(1)}"/>
  ${texto ? `<text class="${claseTexto}" x="${izquierda ? l.x0 + 6 : l.x1}" y="${(l.Y(v) - 6).toFixed(1)}" text-anchor="${izquierda ? 'start' : 'end'}">${esc(texto)}</text>` : ''}`;

export const polilinea = (puntos, clase) => puntos.length > 1 ? `<polyline class="${clase}" points="${puntos.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}"/>` : '';

// Zona transparente más grande que el punto, para poder tocarlo con el dedo
export const toque = (x, y, info) => `<circle class="g-toque" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12" data-info="${esc(info)}"/>`;

// Envoltorio: svg + línea del dato tocado
export const marco = (l, etiqueta, contenido, infoInicial = '') => `<svg viewBox="0 0 ${l.ancho} ${l.alto}" role="img" aria-label="${esc(etiqueta)}">${contenido}</svg>
  <p class="g-info" aria-live="polite">${esc(infoInicial)}</p>`;

// Al tocar un punto se escribe su dato debajo y se marca
export function enlazarGraficas(cont) {
  cont.querySelectorAll('.grafica').forEach(g => {
    const info = g.querySelector('.g-info');
    if (!info) return;
    g.addEventListener('click', e => {
      const t = e.target.closest('[data-info]');
      if (!t) return;
      info.textContent = t.dataset.info;
      g.querySelectorAll('.g-sel').forEach(x => x.classList.remove('g-sel'));
      t.classList.add('g-sel');
    });
  });
}

// Línea pequeña para las teselas de Inicio (solo la forma)
export function miniLinea(valores) {
  if (valores.length < 2) return '';
  const lo = Math.min(...valores), hi = Math.max(...valores), r = hi - lo || 1;
  const pts = valores.map((v, i) => `${(i / (valores.length - 1) * 100).toFixed(1)},${(2 + (hi - v) / r * 12).toFixed(1)}`).join(' ');
  return `<svg class="mini-linea" viewBox="0 0 100 16" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" vector-effect="non-scaling-stroke"/></svg>`;
}
