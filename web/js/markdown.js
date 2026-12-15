// Conversor mínimo de Markdown a HTML para el contenido de los temas (ver contenido/FORMATO.md).
// Escapa todo el HTML de entrada: solo genera las etiquetas que conoce.
import { esc } from './util.js';

function enLinea(t) {
  return esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, txt, url) => `<a href="${url}" target="_blank" rel="noopener">${txt}</a>`);
}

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
    if (/^\s*(-|\d+\.)\s+/.test(l)) {
      cerrarParrafo();
      const ordenada = /^\s*\d+\./.test(l);
      const items = [];
      while (i < lineas.length && /^\s*(-|\d+\.)\s+/.test(lineas[i])) {
        const sub = /^\s{2,}/.test(lineas[i]);
        const txt = lineas[i].replace(/^\s*(-|\d+\.)\s+/, '');
        i++;
        // continuación de la línea (sangrada, sin marcador)
        let cont = txt;
        while (i < lineas.length && /^\s{2,}\S/.test(lineas[i]) && !/^\s*(-|\d+\.)\s+/.test(lineas[i])) cont += ' ' + lineas[i++].trim();
        if (sub && items.length) (items.at(-1).hijos ||= []).push(cont);
        else items.push({ txt: cont });
      }
      const tag = ordenada ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map(it => `<li>${enLinea(it.txt)}${it.hijos ? `<ul>${it.hijos.map(h => `<li>${enLinea(h)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</${tag}>`);
      continue;
    }
    parrafo.push(l.trim());
    i++;
  }
  cerrarParrafo();
  return out.join('\n');
}
