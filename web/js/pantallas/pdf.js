// Exportar temas a PDF: elegir temas y vista preparada para imprimir / «Guardar como PDF»
import { esc, fechaCorta, hoyISO } from '../util.js';
import { GRUPOS } from '../temario.js';
import { temasConDatos, grupoDeTema } from '../datos.js';
import { markdownAHtml } from '../markdown.js';
import { hoja } from './cambios.js';
import { hojaA2 } from './a2.js';

const sel = new Set(), abiertos = new Set();      // temas elegidos y grupos desplegados
const opciones = { modo: 'completo', apuntes: false };

const plataforma = () => {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'pc';
};
const INSTRUCCIONES = {
  pc: 'Pulsa «Guardar como PDF». En la ventana que se abre, en <strong>Destino</strong> elige <strong>Guardar como PDF</strong> y pulsa <strong>Guardar</strong>.',
  android: 'Pulsa «Guardar como PDF». Arriba, en la impresora, elige <strong>Guardar como PDF</strong> y toca el botón <strong>PDF</strong> para descargarlo.',
  ios: 'Pulsa «Guardar como PDF». Se abre Imprimir: toca <strong>Compartir</strong> (o pellizca la vista previa hacia fuera y luego Compartir) y elige <strong>Guardar en Archivos</strong>.',
};

export const rutaImprimir = (temas, modo = opciones.modo, apuntes = opciones.apuntes) => `#imprimir/${temas.join('-')}/${modo}/${apuntes ? 'con-apuntes' : 'sin-apuntes'}`;

// ---------- Elegir temas ----------
export async function pantallaExportar(main, params, anterior) {
  const temas = await temasConDatos();
  if (params[0] === 'nuevo' && anterior !== 'exportar') sel.clear();
  const pintar = () => {
    const n = sel.size;
    const paginas = opciones.modo === 'repaso' ? Math.max(1, Math.round(n * 0.7)) : n * 5;
    main.innerHTML = `
      <p class="volver"><a href="#estudiar">‹ Estudiar</a></p>
      <h1>Exportar a PDF</h1>
      <p class="sub">Elige los temas y cómo los quieres. Después podrás guardarlos como PDF en este ${plataforma() === 'pc' ? 'ordenador' : 'móvil'}.</p>
      <section class="tarjeta">
        <h2 style="margin-top:0">Qué incluir</h2>
        <div class="chips" role="group" aria-label="Contenido">
          <button class="chip" data-modo="completo" aria-pressed="${opciones.modo === 'completo'}">Tema completo</button>
          <button class="chip" data-modo="repaso" aria-pressed="${opciones.modo === 'repaso'}">Ficha de repaso</button>
        </div>
        <p class="peq">${opciones.modo === 'repaso' ? 'Solo «Datos que suelen preguntar» de cada tema, seguidos: para repasar los últimos días.' : 'Todo el contenido del tema con sus fuentes. Cada tema empieza en una página nueva.'}</p>
        <label class="fila" style="margin:.4rem 0;flex-wrap:nowrap"><input type="checkbox" id="apuntes" ${opciones.apuntes ? 'checked' : ''}> <span>Añadir mis apuntes al final de cada tema</span></label>
      </section>
      <section class="tarjeta">
        <div class="fila entre"><h2 style="margin:0">Temas</h2>
          <span class="fila"><button class="btn chico" id="todos">Todos</button><button class="btn chico" id="ninguno">Ninguno</button></span></div>
        ${GRUPOS.map(g => {
          const del = temas.filter(t => t.n >= g.desde && t.n <= g.hasta);
          const todos = del.every(t => sel.has(t.n));
          return `<details data-g="${g.id}" ${abiertos.has(g.id) ? 'open' : ''} style="margin:.6rem 0">
            <summary style="cursor:pointer"><strong>${g.id}. ${esc(g.nombre)}</strong> <span class="peq">· ${del.filter(t => sel.has(t.n)).length}/${del.length}</span></summary>
            <label class="fila" style="margin:.4rem 0 .2rem;flex-wrap:nowrap"><input type="checkbox" data-grupo="${g.id}" ${todos ? 'checked' : ''}> <span>Todo el grupo</span></label>
            ${del.map(t => `<label class="fila" style="margin:.25rem 0 .25rem 1.2rem;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" data-t="${t.n}" ${sel.has(t.n) ? 'checked' : ''}> <span><strong>${t.n}</strong> ${esc(t.corto)}</span></label>`).join('')}
          </details>`;
        }).join('')}
      </section>
      <div class="fila entre">
        <span class="peq">${n ? `${n} tema${n > 1 ? 's' : ''} · unas ${paginas} página${paginas > 1 ? 's' : ''}` : 'Ningún tema elegido'}</span>
        <button class="btn principal" id="preparar" ${n ? '' : 'disabled'}>Preparar PDF</button>
      </div>`;
    main.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { opciones.modo = b.dataset.modo; pintar(); });
    main.querySelector('#apuntes').onchange = e => { opciones.apuntes = e.target.checked; };
    main.querySelectorAll('[data-g]').forEach(d => d.ontoggle = () => { d.open ? abiertos.add(d.dataset.g) : abiertos.delete(d.dataset.g); });
    main.querySelectorAll('[data-t]').forEach(c => c.onchange = () => { const k = Number(c.dataset.t); c.checked ? sel.add(k) : sel.delete(k); pintar(); });
    main.querySelectorAll('[data-grupo]').forEach(c => c.onchange = () => {
      const g = GRUPOS.find(x => x.id === c.dataset.grupo);
      for (let k = g.desde; k <= g.hasta; k++) c.checked ? sel.add(k) : sel.delete(k);
      pintar();
    });
    main.querySelector('#todos').onclick = () => { temas.forEach(t => sel.add(t.n)); pintar(); };
    main.querySelector('#ninguno').onclick = () => { sel.clear(); pintar(); };
    main.querySelector('#preparar').onclick = () => { location.hash = rutaImprimir([...sel].sort((a, b) => a - b)); };
  };
  pintar();
}

// ---------- Vista para imprimir ----------
function seccionRepaso(md) {
  const m = md.replace(/\r/g, '').match(/^## Datos que suelen preguntar\s*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m);
  return m ? m[1] : '';
}

export async function pantallaImprimir(main, [lista = '', modo = 'completo', ap = 'sin-apuntes']) {
  if (lista === 'cambios') return hoja(main);
  if (lista === 'a2') return hojaA2(main, modo, INSTRUCCIONES[plataforma()]);
  const nums = lista.split('-').map(Number).filter(n => n >= 1 && n <= 40);
  if (!nums.length) { location.replace('#exportar'); return; }
  const conApuntes = ap === 'con-apuntes';
  const repaso = modo === 'repaso';
  opciones.modo = repaso ? 'repaso' : 'completo';
  opciones.apuntes = conApuntes;
  const temas = (await temasConDatos()).filter(t => nums.includes(t.n));
  const textos = await Promise.all(temas.map(t => fetch(`contenido/tema-${String(t.n).padStart(2, '0')}.md`).then(r => r.ok ? r.text() : '').catch(() => '')));
  if (!main.isConnected) return;      // mientras cargaba se ha ido a otra pantalla: no cambia el título

  // Nombre que propone el navegador para el archivo
  const titulo = temas.length === 1 ? `Tema ${temas[0].n} - ${temas[0].corto}${repaso ? ' (repaso)' : ''}`
    : (() => {
      const g = GRUPOS.find(x => nums.length === x.hasta - x.desde + 1 && nums[0] === x.desde && nums.at(-1) === x.hasta);
      const base = nums.length === 40 ? 'Temario completo' : g ? `Grupo ${g.id} - ${g.nombre}` : `Temas ${nums.join(', ')}`;
      return `${repaso ? 'Ficha de repaso - ' : ''}${base}`;
    })();
  document.title = `${titulo.replace(/[\\/:*?"<>|]/g, '-')} - Oposición PL`;

  const volver = temas.length === 1 ? `#tema/${temas[0].n}` : '#exportar';
  const portada = temas.length > 1 ? `
    <section class="imp-portada">
      <p class="imp-gris">Oposición a agente de Policía Local de la Comunitat Valenciana</p>
      <h1>${esc(titulo)}</h1>
      <p>${repaso ? 'Ficha de repaso: «Datos que suelen preguntar» de cada tema.' : 'Contenido de estudio de cada tema.'}${conApuntes ? ' Con mis apuntes.' : ''}</p>
      <p class="imp-gris">Generado el ${fechaCorta(hoyISO())} · temario del Decreto 179/2021, anexo III</p>
      <h2>Índice</h2>
      <ol class="imp-indice">${temas.map(t => `<li value="${t.n}"><strong>${esc(t.corto)}</strong> <span class="imp-gris">· Grupo ${grupoDeTema(t.n).id}</span></li>`).join('')}</ol>
    </section>` : '';

  main.innerHTML = `
    <div class="no-imprimir">
      <p class="volver"><a href="${volver}">‹ Volver</a></p>
      <section class="tarjeta">
        <h1 style="font-size:1.3rem;margin-top:0">${esc(titulo)}</h1>
        <div class="chips" role="group" aria-label="Contenido" style="margin:.5rem 0">
          <a class="chip" href="${rutaImprimir(nums, 'completo', conApuntes)}" aria-pressed="${!repaso}" style="text-decoration:none">Completo</a>
          <a class="chip" href="${rutaImprimir(nums, 'repaso', conApuntes)}" aria-pressed="${repaso}" style="text-decoration:none">Ficha de repaso</a>
          <a class="chip" href="${rutaImprimir(nums, modo, !conApuntes)}" aria-pressed="${conApuntes}" style="text-decoration:none">Con mis apuntes</a>
        </div>
        <p class="peq">${INSTRUCCIONES[plataforma()]}</p>
        <div class="fila"><button class="btn principal" id="imprimir">Guardar como PDF</button>${temas.length === 1 ? '' : '<a class="btn" href="#exportar">Cambiar temas</a>'}</div>
      </section>
      <p class="peq">Vista previa:</p>
    </div>
    <div class="imp ${repaso ? 'imp-repaso' : ''}">
      ${portada}
      ${temas.map((t, i) => {
        const md = textos[i];
        const cuerpo = !md ? '<p><em>Este tema aún no tiene contenido.</em></p>'
          : repaso ? markdownAHtml(seccionRepaso(md) || '- (Sin apartado de datos)') : markdownAHtml(md);
        const g = grupoDeTema(t.n);
        const rev = md.match(/Revisado:\s*(\d{4}-\d{2}-\d{2})/);       // en el papel, para saber qué cambios lleva ya
        return `<article class="imp-tema ${!repaso && (i > 0 || portada) ? 'salto' : ''}">
          <p class="imp-gris">Tema ${t.n} · Grupo ${g.id} · ${esc(g.nombre)}${rev ? ` · texto del ${fechaCorta(rev[1])}` : ''}</p>
          <h1>${esc(t.corto)}</h1>
          ${repaso ? '' : `<p class="imp-titulo">${esc(t.titulo)}</p>`}
          <div class="contenido-tema">${cuerpo}</div>
          ${conApuntes ? `<section class="imp-apuntes"><h3>Mis apuntes</h3>${t.apuntes?.trim() ? `<p style="white-space:pre-wrap">${esc(t.apuntes)}</p>` : '<p class="imp-gris">Sin apuntes.</p>'}</section>` : ''}
        </article>`;
      }).join('')}
      <p class="imp-gris imp-pie">Resumen para estudiar, revisado con los textos consolidados del BOE y el DOGV. Ante cualquier duda manda la ley publicada.</p>
    </div>`;
  main.querySelector('#imprimir').onclick = () => window.print();
}
