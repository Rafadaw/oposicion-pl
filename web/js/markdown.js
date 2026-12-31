// Conversor mínimo de Markdown a HTML para el contenido de los temas (ver contenido/FORMATO.md).
// Escapa todo el HTML de entrada: solo genera las etiquetas que conoce.
import { esc } from './util.js';

function enLinea(t) {
  return esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, txt, url) => `<a href="${url}" target="_blank" rel="noopener">${txt}</a>`);
}

const PUNTO = /^(\s*)(-|\d+\.)\s+(.*)$/;      // punto de una lista: sangría, guion o número, y texto
const lista = ({ tag, puntos }) => `<${tag}>${puntos.map(p => `<li>${enLinea(p.txt)}${p.dentro.map(lista).join('')}</li>`).join('')}</${tag}>`;

export function markdownAHtml(md) {
  const lineas = md.replace(/<!--[\s\S]*?-->/g, '').replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0;
  const parrafo = [];
  const cerrarParrafo = () => { if (parrafo.length) { out.push(`<p>${enLinea(parrafo.join(' '))}</p>`); parrafo.length = 0; } };

  while (i < lineas.length) {
    const l = lineas[i];
    if (!l.trim()) { cerrarParrafo(); i++; continue; }
    let m;
    if ((m = l.match(/^(#{2,3})\s+(.*)$/))) {
      cerrarParrafo();
      const n = m[1].length;
      out.push(`<h${n + 1}>${enLinea(m[2])}</h${n + 1}>`);   // ## → h3, ### → h4 (el h1/h2 los pone la página)
      i++; continue;
    }
    if (/^>\s?/.test(l)) {
      cerrarParrafo();
      const txt = [];
      while (i < lineas.length && /^>\s?/.test(lineas[i])) txt.push(lineas[i++].replace(/^>\s?/, ''));
      out.push(`<div class="aviso-caja">${enLinea(txt.join(' '))}</div>`);
      continue;
    }
    if (/^\|.*\|\s*$/.test(l) && /^\|\s*:?-{3,}/.test(lineas[i + 1] || '')) {
      cerrarParrafo();
      const celdas = s => s.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const cab = celdas(l);
      i += 2;
      const filas = [];
      while (i < lineas.length && /^\|.*\|\s*$/.test(lineas[i])) filas.push(celdas(lineas[i++]));
      out.push(`<div style="overflow-x:auto"><table class="tabla"><thead><tr>${cab.map(c => `<th>${enLinea(c)}</th>`).join('')}</tr></thead><tbody>${filas.map(f => `<tr>${f.map(c => `<td>${enLinea(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (PUNTO.test(l)) {
      cerrarParrafo();
      const listas = [], abiertas = [];      // abiertas: la lista de cada nivel, de fuera adentro
      while (i < lineas.length && (m = lineas[i].match(PUNTO))) {
        const sangria = m[1].length, tag = m[2] === '-' ? 'ul' : 'ol';
        let txt = m[3];
        i++;
        while (i < lineas.length && /^\s{2,}\S/.test(lineas[i]) && !PUNTO.test(lineas[i])) txt += ' ' + lineas[i++].trim();      // la línea sigue abajo, sangrada
        while (abiertas.length && sangria < abiertas.at(-1).sangria) abiertas.pop();
        const actual = abiertas.at(-1), dentro = actual && sangria >= actual.sangria + 2;
        if (!actual || dentro || actual.tag !== tag) {      // más sangrado, va dentro del punto anterior; de números a guiones, es otra lista
          const sitio = dentro ? actual.puntos.at(-1).dentro : actual ? actual.sitio : listas;
          if (actual && !dentro) abiertas.pop();
          abiertas.push({ tag, sangria, puntos: [], sitio });
          sitio.push(abiertas.at(-1));
        }
        abiertas.at(-1).puntos.push({ txt, dentro: [] });
      }
      out.push(...listas.map(lista));
      continue;
    }
    parrafo.push(l.trim());
    i++;
  }
  cerrarParrafo();
  return out.join('\n');
}
