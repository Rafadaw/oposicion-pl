// Carnet A2 (moto): portada con los tres exámenes, temario del teórico, tests, circuito cerrado, circulación y papeles
import { esc, avisar, abrirDialogo, hoyISO, fechaCorta } from '../util.js';
import { db } from '../db.js';
import { cabecera, fila } from '../vista.js';
import { ico } from '../iconos.js';
import { markdownAHtml } from '../markdown.js';
import { lienzo, rejillaY, lineaH, polilinea, toque, marco, enlazarGraficas, diaMes } from '../graficas.js';
import { empezar, corregida, minutos } from './tests.js';
import { todas, estadoDe } from './convocatorias.js';
import { circuitoHtml } from '../a2-circuito.js';
import { BLOQUES, PAGINAS, EXAMENES, PAPELES, SIMULACRO, texto, banco, intentos, falladas, elegirPreguntas, guardarIntento, permitidos, aprobado, esSimulacro,
  mio, marcarBloque, marcarPapel, guardarExamen, valeHasta, enDias } from '../a2.js';

const cab = (titulo, sub, mas = {}) => cabecera({ titulo, sub, volver: '#a2', textoVolver: 'Volver a Carnet A2', s: 'estudiar', ...mas });
const revisado = md => md.match(/Revisado:\s*(\d{4}-\d{2}-\d{2})/)?.[1];
const nBloque = n => BLOQUES.find(b => b.n === n)?.nombre || '';
const nota = it => `${it.n - it.fallos}/${it.n}`;

// ======================= Portada =======================
export async function portada(main) {
  const [preguntas, hechos, yo] = await Promise.all([banco(), intentos(), mio()]);
  const aptos = EXAMENES.filter(e => yo.examenes[e.id].apto).length, sim = hechos.find(esSimulacro);
  const ultimo = aptos < 3 && EXAMENES.findLast(e => yo.examenes[e.id].apto);      // el plazo cuenta desde el último aprobado, mientras falte alguno
  const caja = e => {
    const x = yo.examenes[e.id], falta = x.fecha && !x.apto ? enDias(x.fecha) : '';
    return `<button type="button" class="caja" data-examen="${e.id}"><span class="suave">${e.corto}</span><b>${x.apto ? 'Aprobado' : x.fecha ? fechaCorta(x.fecha) : 'Pendiente'}</b>
      <span class="estado-mini ${x.apto ? 'good' : falta ? 'warn' : ''}">${x.apto ? (x.fecha && e === ultimo ? `Caduca ${fechaCorta(valeHasta(x.fecha))}` : 'Hecho') : falta || (x.fecha ? 'Apunta el resultado' : 'Sin fecha')}</span></button>`;
  };
  main.innerHTML = `
    ${cabecera({ titulo: 'Carnet A2 (moto)', sub: 'Solo lo que te falta si ya tienes otro permiso', volver: '#estudiar', textoVolver: 'Volver a Estudiar', s: 'estudiar',
      panel: `<div class="panel">
        <div class="panel-cab"><strong>${aptos === 3 ? 'Ya tienes el A2' : 'Tus tres exámenes'}</strong><span>${aptos} de 3</span></div>
        <div class="barra" role="progressbar" aria-label="Exámenes aprobados" aria-valuenow="${aptos}" aria-valuemin="0" aria-valuemax="3"><i style="width:${aptos / 3 * 100}%"></i></div>
        <p class="panel-sub">Van por orden. Toca uno para apuntar la fecha o el aprobado.</p>
        <div class="cajas4 holgadas">
          <a class="caja" href="#a2-tema/papeles"><span class="suave">Papeles</span><b>${yo.papeles.length} de ${PAPELES.length}</b><span class="estado-mini ${yo.papeles.length === PAPELES.length ? 'good' : ''}">${yo.papeles.length === PAPELES.length ? 'Completos' : 'Ver qué falta'}</span></a>
          ${EXAMENES.map(caja).join('')}
        </div></div>` })}
    <ul class="subs dos">
      ${fila({ href: '#a2-tema', i: 'libro', titulo: 'Temario del teórico', desc: 'Los 7 bloques del examen', dato: `${yo.leidos.length}/7`, s: 'estudiar' })}
      ${fila({ href: '#a2-test', i: 'test', titulo: 'Tests del A2', desc: `${preguntas.length} preguntas y simulacro`, dato: sim ? nota(sim) : '', s: 'tests' })}
      ${fila({ href: '#a2-pista', i: 'cono', titulo: 'Circuito cerrado', desc: 'Las 6 maniobras, dibujadas', s: 'estudiar' })}
      ${fila({ href: '#a2-tema/circulacion', i: 'via', titulo: 'Circulación', desc: 'Qué valoran y qué te suspende', s: 'estudiar' })}
      ${fila({ href: '#a2-tema/papeles', i: 'documento', titulo: 'Papeles y plazos', desc: 'Documentos, fechas y equipo', s: 'estudiar' })}
      ${fila({ href: '#imprimir/a2', i: 'descarga', titulo: 'Imprimir o PDF', desc: 'Todo lo del A2, en papel', s: 'estudiar' })}
    </ul>
    <p class="peq">El teórico común, el del coche, no lo repites. Los tests del A2 van aparte: no cambian tus estadísticas de la oposición.</p>`;
  main.querySelectorAll('[data-examen]').forEach(b => b.onclick = async () => {
    const e = EXAMENES.find(x => x.id === b.dataset.examen);
    const sig = EXAMENES[EXAMENES.indexOf(e) + 1];
    if (await editarExamen(e, yo.examenes[e.id], sig && !yo.examenes[sig.id].apto ? sig : null)) portada(main);
  });
}

function editarExamen(e, x, siguiente) {      // siguiente: el que toca aprobar después, si falta
  return abrirDialogo(e.nombre, `
    <label class="campo"><span>Fecha del examen</span><input type="date" id="fecha" value="${x.fecha || ''}"></label>
    <label class="fila" style="flex-wrap:nowrap"><input type="checkbox" id="apto" ${x.apto ? 'checked' : ''}> <span>Aprobado</span></label>
    <p class="peq" id="nota" aria-live="polite"></p>
    <div class="fila entre" style="margin-top:1rem"><button class="btn" data-cerrar>Cancelar</button><button class="btn principal" id="guardar">Guardar</button></div>`,
    (el, cerrar) => {
      const fecha = el.querySelector('#fecha'), apto = el.querySelector('#apto');
      const pista = () => {
        el.querySelector('#nota').textContent = apto.checked && fecha.value > hoyISO() ? 'Esa fecha aún no ha llegado.'
          : apto.checked && siguiente && fecha.value ? `Vale hasta el ${fechaCorta(valeHasta(fecha.value))}. Antes tienes que aprobar el ${siguiente.nombre.toLowerCase()}.` : '';
      };
      fecha.onchange = apto.onchange = pista;
      pista();
      el.querySelector('#guardar').onclick = async () => { await guardarExamen(e.id, { fecha: fecha.value, apto: apto.checked }); avisar('Guardado'); cerrar(true); };
    }, { clase: 'hoja' });
}

// ======================= Temario del teórico, circulación y papeles =======================
export async function tema(main, [clave = '']) {
  if (!clave) return temario(main);
  const b = BLOQUES.find(x => String(x.n) === clave), pag = PAGINAS[clave];
  if (!b && !pag) { location.replace('#a2'); return; }
  const [md, extra, yo] = await Promise.all([texto(clave), clave === 'papeles' ? quienLoPide() : '', mio()]);
  const sig = b && BLOQUES[b.n];
  main.innerHTML = `
    ${b ? cab(b.nombre, `Bloque ${b.n} de 7 del teórico`, { volver: '#a2-tema', textoVolver: 'Volver al temario del A2' }) : cab(pag.nombre, pag.sub)}
    ${clave === 'papeles' ? `<section class="tarjeta"><h2 style="margin-top:0">Lo que ya tienes</h2>
      ${PAPELES.map(p => `<label class="fila" style="margin:.55rem 0;flex-wrap:nowrap"><input type="checkbox" data-papel="${p.id}" ${yo.papeles.includes(p.id) ? 'checked' : ''}> <span>${p.texto}</span></label>`).join('')}</section>` : ''}
    <section class="tarjeta contenido-tema">${md ? markdownAHtml(md) : '<p>No se ha podido cargar. Comprueba la conexión.</p>'}
      ${revisado(md) ? `<p class="peq" style="margin-top:1rem">Resumen para estudiar, revisado el ${fechaCorta(revisado(md))}. Ante cualquier duda manda la norma publicada en el BOE.</p>` : ''}</section>
    ${extra}
    ${b ? `<section class="tarjeta">
      <label class="fila" style="flex-wrap:nowrap;margin-bottom:.8rem"><input type="checkbox" id="leido" ${yo.leidos.includes(b.n) ? 'checked' : ''}> <span>Ya me lo he estudiado</span></label>
      <div class="fila"><button class="btn principal" id="probar">Test de este bloque</button>${sig ? `<a class="btn" href="#a2-tema/${sig.n}">Siguiente: ${sig.nombre} ›</a>` : '<a class="btn" href="#a2-pista">Ir al circuito cerrado ›</a>'}</div>
    </section>` : ''}
    <p><a class="btn chico" href="#imprimir/a2/${clave}">${ico('documento')} Imprimir o PDF</a></p>`;
  main.querySelector('#leido')?.addEventListener('change', async e => { await marcarBloque(b.n, e.target.checked); avisar(e.target.checked ? 'Marcado como estudiado' : 'Marcado como pendiente'); });
  main.querySelector('#probar')?.addEventListener('click', () => lanzar(b.n));
  main.querySelectorAll('[data-papel]').forEach(c => c.onchange = () => marcarPapel(c.dataset.papel, c.checked));
}

async function temario(main) {
  const { leidos } = await mio();
  main.innerHTML = `
    ${cab('Temario del teórico', `${leidos.length} de 7 bloques estudiados`)}
    <ul class="subs">${BLOQUES.map(b => fila({ href: `#a2-tema/${b.n}`, i: b.i, titulo: `${b.n}. ${b.nombre}`, desc: b.desc, dato: leidos.includes(b.n) ? '✓ Estudiado' : '', s: 'estudiar' })).join('')}</ul>
    <p class="peq">Son los siete bloques que el Reglamento General de Conductores pide para este examen.</p>`;
}

// Convocatorias de la app que piden el A2, para no perder de vista en qué fecha hay que tenerlo
async function quienLoPide() {
  const lista = (await todas().catch(() => [])).filter(c => (c.requisitos || []).some(r => /\bA2\b/.test(r)));
  if (!lista.length) return '';
  return `<section class="tarjeta"><h2 style="margin-top:0">Convocatorias que lo piden</h2>
    <ul class="lista">${lista.map(c => {
      const f = c.fechas?.inscripcionHasta;
      return `<li><a href="#convocatorias/${encodeURIComponent(c.id)}"><span class="espacio"><strong>${esc(c.organismo)}</strong><br><span class="peq">${esc(c.titulo)}</span></span>
        <span class="peq" style="text-align:right">${f ? `Plazo ${f < hoyISO() ? 'cerrado el' : 'hasta'}<br>${fechaCorta(f)}` : estadoDe(c) === 'abierta' ? 'Plazo abierto' : 'Mira las bases'}</span></a></li>`;
    }).join('')}</ul>
    <p class="peq">Lo normal es que haya que tener el permiso el último día del plazo. Compruébalo en las bases de cada una.</p></section>`;
}

// ======================= Circuito cerrado =======================
export function pista(main) {
  main.innerHTML = `${cab('Circuito cerrado', 'Seis maniobras con la moto, sin tráfico')}
    ${circuitoHtml()}
    <p><a class="btn chico" href="#imprimir/a2/pista">${ico('documento')} Imprimir o PDF</a></p>`;
}

// ======================= Tests =======================
const NOMBRE = { simulacro: 'Simulacro del A2', falladas: 'Falladas del A2' };
async function lanzar(clase) {
  const donde = location.hash, preguntas = elegirPreguntas(clase, await banco(), await intentos());
  if (location.hash !== donde) return;      // mientras cargaba se ha ido a otra pantalla
  empezar({ preguntas, modo: NOMBRE[clase] || nBloque(clase), tiempo: clase === 'simulacro', limite: SIMULACRO.minutos * 60, aparte: aparte(clase) });
}
// Lo que cambia respecto a un test de la oposición
export const aparte = clase => ({
  clase, etiqueta: p => `Bloque ${p.bloque} · ${nBloque(p.bloque)}`, enBlanco: 'cuentan como fallo', volver: '#a2-test',
  guardar: async hecho => `#a2-resultado/${await guardarIntento(hecho, clase)}`,
});

// Fallos de los simulacros, con la raya de los que se permiten
function grafica(sims) {
  const tope = Math.max(5, ...sims.map(it => it.fallos)) + 1, l = lienzo({ n: sims.length, yMin: 0, yMax: tope, iz: 30, alto: 190 });
  const paso = l.Y(0) - l.Y(1) < 18 ? 5 : 1, medio = (l.x0 + l.x1) / 2, pie = l.alto - 8;
  const info = it => `${fechaCorta(it.fecha)}: ${it.fallos} ${it.fallos === 1 ? 'fallo' : 'fallos'}, ${aprobado(it) ? 'apto' : 'no apto'}`;
  return marco(l, 'Fallos en cada simulacro del A2', `
    ${rejillaY(l, Array.from({ length: Math.floor(tope / paso) + 1 }, (_, k) => k * paso), v => v)}
    ${lineaH(l, permitidos(SIMULACRO.n), 'g-aprob')}
    <text x="${l.x0}" y="${pie}">${diaMes(sims[0].fecha)}</text><text x="${l.x1}" y="${pie}" text-anchor="end">${diaMes(sims.at(-1).fecha)}</text>
    <line class="g-aprob" x1="${medio - 62}" x2="${medio - 40}" y1="${pie - 4}" y2="${pie - 4}"/><text class="tx-aprob" x="${medio - 34}" y="${pie}">máximo ${permitidos(SIMULACRO.n)} fallos</text>
    ${polilinea(sims.map((it, i) => [l.X(i), l.Y(it.fallos)]), 'g-linea')}
    ${sims.map((it, i) => `<circle class="g-punto" cx="${l.X(i).toFixed(1)}" cy="${l.Y(it.fallos).toFixed(1)}" r="4.5"/>`).join('')}${sims.map((it, i) => toque(l.X(i), l.Y(it.fallos), info(it))).join('')}`,
    `Último: ${info(sims.at(-1))}. Cuantos menos fallos, más abajo.`);
}

export async function test(main) {
  const [preguntas, hechos] = await Promise.all([banco(), intentos()]);
  const mal = falladas(preguntas, hechos).length, sims = hechos.filter(esSimulacro).slice(0, 20).reverse();
  main.innerHTML = `
    ${cab('Tests del A2', `${preguntas.length} preguntas de motos, con tres respuestas`, { s: 'tests' })}
    <section class="tarjeta destacada">
      <h2 style="margin-top:0">Como el examen</h2>
      <p>${SIMULACRO.n} preguntas en ${SIMULACRO.minutos} minutos. Apruebas con ${permitidos(SIMULACRO.n)} fallos como máximo.</p>
      <button class="btn principal ancho" id="simulacro">Empezar simulacro</button>
    </section>
    <ul class="subs dos">
      ${mal ? fila({ id: 'falladas', i: 'sincro', titulo: 'Repasar falladas', desc: 'Vuelven hasta que las aciertes', dato: mal, s: 'tests' }) : ''}
      ${BLOQUES.map(b => { const it = hechos.find(x => x.clase === b.n); return fila({ id: `bloque-${b.n}`, i: b.i, titulo: `${b.n}. ${b.nombre}`, desc: 'Sin límite de tiempo', dato: it ? nota(it) : '', s: 'tests' }); }).join('')}
    </ul>
    ${sims.length > 1 ? `<section class="tarjeta"><h2 style="margin-top:0">Fallos en los simulacros</h2><div class="grafica">${grafica(sims)}</div></section>` : ''}
    ${hechos.length ? `<section class="tarjeta"><h2 style="margin-top:0">Últimos tests</h2><ul class="lista">${hechos.slice(0, 8).map(it => `<li><a href="#a2-resultado/${it.id}">
      <span class="espacio">${esc(it.modo)}<br><span class="peq">${fechaCorta(it.fecha)}</span></span><strong>${nota(it)}</strong>${it.clase === 'falladas' ? '' : `<span class="sema ${aprobado(it) ? 'good' : 'bad'}" role="img" aria-label="${aprobado(it) ? 'Apto' : 'No apto'}"></span>`}</a></li>`).join('')}</ul></section>` : ''}
    <p class="peq">Las preguntas las ha escrito Claude a partir de las normas del BOE y del temario de este examen. No son las de la DGT.
      <strong>Por confirmar con la autoescuela</strong>: que sean ${SIMULACRO.n} preguntas y ${permitidos(SIMULACRO.n)} fallos, y si una en blanco cuenta como fallo. Aquí sí cuenta.</p>`;
  main.querySelector('#simulacro').onclick = () => lanzar('simulacro');
  main.querySelector('#falladas')?.addEventListener('click', () => lanzar('falladas'));
  BLOQUES.forEach(b => { main.querySelector(`#bloque-${b.n}`).onclick = () => lanzar(b.n); });
  enlazarGraficas(main);
}

let filtroR = {};      // qué preguntas se están repasando, y de qué test
export async function resultado(main, [id]) {
  const it = await db.uno('practicas', Number(id));
  if (it?.tipo !== 'a2') { location.replace('#a2-test'); return; }
  if (filtroR.id !== id) filtroR = { id, que: it.fallos ? 'falladas' : 'todas' };
  const porId = new Map((await banco()).map(p => [p.id, p])), bien = aprobado(it);
  const filas = it.respuestas.map((r, i) => ({ r, i, p: porId.get(r.pid) })).filter(x => x.p);
  const bloques = BLOQUES.map(b => ({ b, rs: it.respuestas.filter(r => r.bloque === b.n) })).filter(x => x.rs.length);
  const errores = it.fallos - it.blanco, repaso = it.clase === 'falladas';      // en un repaso no hay apto ni no apto
  main.innerHTML = `
    ${cab('Resultado', `${esc(it.modo)} · ${fechaCorta(it.fecha)} · ${minutos(it.duracion)}`, { volver: '#a2-test', textoVolver: 'Volver a los tests del A2', s: 'tests' })}
    <section class="tarjeta">
      <div class="fila" style="gap:1.5rem"><div><div class="peq">Aciertos</div><div class="cifra">${it.aciertos} <span class="peq">de ${it.n}</span></div></div>
        ${repaso ? '' : `<div class="fila"><span class="sema ${bien ? 'good' : 'bad'}" aria-hidden="true"></span><strong>${bien ? 'Apto' : 'No apto'}</strong></div>`}</div>
      <p>${it.fallos ? `${it.fallos} ${it.fallos === 1 ? 'fallo' : 'fallos'}${it.blanco ? ` (${errores} ${errores === 1 ? 'error' : 'errores'} y ${it.blanco} en blanco)` : ''}` : 'Sin fallos'}.${repaso ? '' : ` Se admiten ${permitidos(it.n)}.`}</p>
      <div class="fila">${it.fallos ? '<button class="btn principal" id="repasar">Repasar falladas</button>' : ''}<a class="btn" href="#a2-test">Otro test</a></div>
    </section>
    ${bloques.length > 1 ? `<section class="tarjeta"><h2 style="margin-top:0">Por bloques</h2><ul class="lista">${bloques.map(({ b, rs }) => `<li><a href="#a2-tema/${b.n}"><span class="espacio">${b.n}. ${b.nombre}</span><strong>${rs.filter(r => r.ok).length}/${rs.length}</strong></a></li>`).join('')}</ul></section>` : ''}
    <section class="tarjeta"><div class="fila entre"><h2 style="margin:0">Repasar</h2>
      <div class="chips">${[['falladas', 'Falladas'], ['todas', 'Todas']].map(([k, v]) => `<button class="chip" data-ver="${k}">${v}</button>`).join('')}</div></div><div id="lista"></div></section>`;
  const pintar = () => {
    const { que } = filtroR;
    main.querySelectorAll('[data-ver]').forEach(c => c.setAttribute('aria-pressed', c.dataset.ver === que));
    main.querySelector('#lista').innerHTML = filas.filter(x => que === 'todas' || !x.r.ok).map(({ r, i, p }) => corregida(p, r.elegida, `${i + 1} · Bloque ${p.bloque}${r.elegida == null ? ' · en blanco' : ''}`)).join('');
  };
  main.querySelectorAll('[data-ver]').forEach(c => c.onclick = () => { filtroR.que = c.dataset.ver; pintar(); });
  pintar();
  main.querySelector('#repasar')?.addEventListener('click', () => lanzar('falladas'));
}

// ======================= Para imprimir =======================
// que: un bloque (1 a 7), «pista», «circulacion» o «papeles». Con cualquier otra cosa, todo.
export async function hojaA2(main, que, instrucciones) {
  const partes = [...BLOQUES.map(b => ({ clave: String(b.n), rotulo: `Teórico · bloque ${b.n} de 7`, nombre: b.nombre })),
    { clave: 'pista', rotulo: 'Segundo examen', nombre: 'Circuito cerrado' },
    { clave: 'circulacion', rotulo: 'Tercer examen', nombre: 'Circulación' }, { clave: 'papeles', rotulo: 'Trámites', nombre: 'Papeles y plazos' }];
  const elegidas = partes.filter(p => p.clave === que), lista = elegidas.length ? elegidas : partes, una = lista.length === 1;
  const textos = await Promise.all(lista.map(p => p.clave === 'pista' ? '' : texto(p.clave)));
  if (!main.isConnected) return;
  const titulo = una ? `Carnet A2 - ${lista[0].nombre}` : 'Carnet A2 (moto)';
  document.title = `${titulo} - Oposición PL`;
  main.innerHTML = `
    <div class="no-imprimir">
      <p class="volver"><a href="${una ? (que === 'pista' ? '#a2-pista' : `#a2-tema/${que}`) : '#a2'}">‹ Volver</a></p>
      <section class="tarjeta"><h1 style="font-size:1.3rem;margin-top:0">${titulo}</h1>
        <p class="peq">${instrucciones}</p>
        <div class="fila"><button class="btn principal" id="imprimir">Guardar como PDF</button>${una ? '<a class="btn" href="#imprimir/a2">Todo lo del A2</a>' : ''}</div></section>
      <p class="peq">Vista previa:</p>
    </div>
    <div class="imp">
      ${una ? '' : `<section class="imp-portada"><h1>Carnet A2 (moto)</h1><p>Lo que hay que estudiar cuando ya se tiene otro permiso de conducir.</p>
        <p class="imp-gris">Impreso el ${fechaCorta(hoyISO())}</p><h2>Índice</h2><ul class="imp-indice">${lista.map(p => `<li><strong>${p.nombre}</strong> <span class="imp-gris">· ${p.rotulo}</span></li>`).join('')}</ul></section>`}
      ${lista.map((p, i) => `<article class="imp-tema ${una ? '' : 'salto'}">
        <p class="imp-gris">${p.rotulo}${revisado(textos[i]) ? ` · texto del ${fechaCorta(revisado(textos[i]))}` : ''}</p><h1>${p.nombre}</h1>
        ${p.clave === 'pista' ? circuitoHtml(true) : `<div class="contenido-tema">${markdownAHtml(textos[i])}</div>`}</article>`).join('')}
    </div>`;
  main.querySelector('#imprimir').onclick = () => window.print();
}
