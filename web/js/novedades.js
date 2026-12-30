// Novedades que encuentra el buscador automático (robot/novedades.py). GitHub lo ejecuta dos veces al día, y cuando se le pide con
// «Actualizar todo» (actualizar.js), y publica el resultado junto a la app, en contenido/novedades.json. Aquí se descarga, se guarda
// la última copia buena (para cuando no hay conexión) y se avisa a las pantallas con el evento «novedades». Solo se descarga: no sale
// ningún dato del aparato.
import { estado, hoyISO, sumarDias } from './util.js';
import { revisadoEn } from './cambios.js';

// La app del PC (localhost) no lleva las novedades: las toma de la web publicada
const DE_AQUI = 'contenido/novedades.json';
export const EN_PC = ['localhost', '127.0.0.1'].includes(location.hostname);
const ORIGENES = EN_PC ? ['https://rafadaw.github.io/oposicion-pl/' + DE_AQUI, DE_AQUI] : [DE_AQUI];
export const PAGINA_ROBOT = 'https://github.com/Rafadaw/oposicion-pl/actions/workflows/novedades.yml';
const CADA = 10 * 60e3;       // no se vuelve a mirar antes de 10 minutos
const ESPERA = 10e3;          // si la conexión no responde en 10 segundos, se deja para luego

let datos, mirado = 0, enMarcha = null;

// Los datos vienen de fuera: solo se usa lo que tiene la forma esperada
const https = u => /^https:\/\//i.test(u || '');
const fecha = f => /^\d{4}-\d{2}-\d{2}$/.test(f || '');
function revisar(d) {
  if (!d || typeof d.actualizado !== 'string' || !Array.isArray(d.noticias) || !Array.isArray(d.convocatorias)) return null;
  const noticia = n => n && n.id && n.titulo && fecha(n.fecha) && https(n.enlace);
  return {
    ...d, noticias: d.noticias.filter(noticia), leyes: (d.leyes || []).filter(n => noticia(n) && Array.isArray(n.temas)), fuentes: Array.isArray(d.fuentes) ? d.fuentes : [],
    convocatorias: d.convocatorias.filter(c => c && c.id && c.organismo && c.titulo && c.fechas)
      .map(c => ({ ...c, enlace: https(c.enlace) ? c.enlace : null, hitos: (c.hitos || []).filter(h => fecha(h.fecha) && https(h.enlace)) })),
    documentos: (d.miOposicion?.documentos || []).filter(x => x.titulo && https(x.enlace)),
  };
}

// Lo último que se sabe, al momento (null si nunca se ha descargado). Si hace rato que no se mira, lo refresca por detrás
export function novedades() {
  if (datos === undefined) {
    try { datos = revisar(JSON.parse(localStorage.getItem('novedades'))); } catch { datos = null; }
  }
  if (Date.now() - mirado > CADA) comprobar();
  return datos;
}

// Descarga lo último: true si ha llegado algo nuevo, false si todo sigue igual, null si no se ha podido
export function comprobar() {
  return enMarcha ??= (async () => {
    mirado = Date.now();
    if (datos === undefined) novedades();
    for (const url of ORIGENES) {
      const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), ESPERA);
      try {
        const r = await fetch(url, { cache: 'no-cache', signal: corte.signal });
        const texto = r.ok ? await r.text() : '';
        const d = revisar(JSON.parse(texto));
        if (!d) continue;
        if (datos && d.actualizado <= datos.actualizado) return false;
        datos = d;
        try { localStorage.setItem('novedades', texto); } catch { /* sin sitio: se volverá a descargar la próxima vez */ }
        window.dispatchEvent(new Event('novedades'));
        return true;
      } catch { /* sin conexión, o ha llegado otra cosa: se prueba el siguiente */ } finally { clearTimeout(reloj); }
    }
    return null;
  })().finally(() => { enMarcha = null; });
}

// ---------- Cuáles son para ti y cuáles no has visto ----------
// Las listas, tribunales y exámenes de otros pueblos solo interesan si sigues esa convocatoria
export function paraMi() {
  const seguidas = new Set(estado.ajustes.seguidas || []);
  return (novedades()?.noticias || []).filter(n => !n.solo || seguidas.has(n.conv));
}
// La marca de «ya vistas» es de cada aparato. La primera vez cuentan como nuevas las de la última semana
const vistasHasta = () => localStorage.getItem('noticiasVistas') || `${sumarDias(hoyISO(), -7)}T00:00:00Z`;
export function sinVer() { const h = vistasHasta(); return paraMi().filter(n => n.visto > h); }
export function marcarVistas() { if (datos) localStorage.setItem('noticiasVistas', datos.actualizado); }

// Leyes que han cambiado después de revisar los temas que las citan (la pantalla tiene que haber esperado a registro())
export const leyesSinRecoger = () => (novedades()?.leyes || []).map(x => ({ ...x, temas: x.temas.filter(n => x.fecha > revisadoEn(n)) })).filter(x => x.temas.length);
export const leyesDelTema = n => leyesSinRecoger().filter(x => x.temas.includes(n));

// «hoy a las 8:41», «ayer a las 16:39» o «el 27/12/2026»
export function cuando(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return 'nunca';
  const dia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hora = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (dia === hoyISO()) return `hoy a las ${hora}`;
  if (dia === sumarDias(hoyISO(), -1)) return `ayer a las ${hora}`;
  return `el ${dia.split('-').reverse().join('/')}`;
}
export const diasParado = () => datos ? Math.floor((Date.now() - new Date(datos.actualizado)) / 86400e3) : 0;
