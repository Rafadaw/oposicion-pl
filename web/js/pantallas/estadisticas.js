// Evolución de los tests: preguntas falladas por test (IA e importadas), mapa de los 40 temas, fallos por repasar,
// qué pasa cuando dudas, nota de cada test y acierto por grupo. Al final, un resumen del físico.
import { db } from '../db.js';
import { esc, fechaCorta, hoyISO, sumarDias, cuantos } from '../util.js';
import { GRUPOS, TEMAS } from '../temario.js';
import { preguntasEsperadas } from '../datos.js';
import { ico } from '../iconos.js';
import { cabecera } from '../vista.js';
import { datosTests, esRepaso, fallosPorTest, fallosPorTema, nivelTema, colaFallos, aciertoEnDudas } from '../analisis.js';
import { lienzo, rejillaY, lineaH, polilinea, toque, marco, enlazarGraficas, diaMes } from '../graficas.js';

const pct = (a, n) => n ? Math.round(a / n * 100) : null;
const coma = (v, d = 1) => v.toFixed(d).replace('.', ',');
const media = xs => xs.reduce((s, v) => s + v, 0) / xs.length;
const ORIGEN = { ia: { nombre: 'IA', linea: 'g-ia', punto: 'g-ia-p', tono: 't-lav', las: 'las de IA' }, importada: { nombre: 'Importadas', linea: 'g-imp', punto: 'g-imp-p', tono: 't-man', las: 'las importadas' } };

// Fallos de cada test en %, una línea por origen de las preguntas. Se ven los 30 últimos tests.
function graficaFallos(serie, antes) {      // antes: cuántos tests hay delante de los que se ven
  const n = serie.length;
  const valores = serie.flatMap(x => Object.values(x.por).map(s => s.mal / s.n * 100));
  const yMax = Math.min(100, Math.max(40, Math.ceil((Math.max(...valores) + 5) / 10) * 10));
  const l = lienzo({ n, yMin: 0, yMax, iz: 42, alto: 220 });
  const capa = o => {
    const pts = serie.map((x, i) => x.por[o] ? { i, x, s: x.por[o] } : null).filter(Boolean);
    const info = ({ i, x, s }) => `Test ${antes + i + 1} · ${fechaCorta(x.it.fecha)} · ${x.it.modo} — ${ORIGEN[o].nombre}: ${s.mal} de ${s.n} falladas (${pct(s.mal, s.n)} %)${s.blanco ? `, ${s.blanco} en blanco` : ''}`;
    return {
      dibujo: polilinea(pts.map(p => [l.X(p.i), l.Y(p.s.mal / p.s.n * 100)]), ORIGEN[o].linea)
        + pts.map(p => `<circle class="${ORIGEN[o].punto}" cx="${l.X(p.i).toFixed(1)}" cy="${l.Y(p.s.mal / p.s.n * 100).toFixed(1)}" r="4.5"/>`).join(''),
      toques: pts.map(p => toque(l.X(p.i), l.Y(p.s.mal / p.s.n * 100), info(p))).join(''),
      ultimo: pts.length ? info(pts.at(-1)) : '',
    };
  };
  const ia = capa('ia'), imp = capa('importada');
  return marco(l, 'Porcentaje de preguntas falladas en cada test, separando las de IA y las importadas', `
    ${rejillaY(l, Array.from({ length: Math.floor(yMax / (yMax <= 50 ? 10 : 20)) + 1 }, (_, k) => k * (yMax <= 50 ? 10 : 20)), v => `${v} %`)}
    <text x="${l.x0}" y="${l.alto - 8}">${diaMes(serie[0].it.fecha)}</text>
    ${n > 1 ? `<text x="${l.x1}" y="${l.alto - 8}" text-anchor="end">${diaMes(serie.at(-1).it.fecha)}</text>` : ''}
    ${ia.dibujo}${imp.dibujo}${ia.toques}${imp.toques}`,
    `${imp.ultimo || ia.ultimo}. Toca un punto para ver ese test.`);
}

// Frase que compara IA con importadas y los primeros tests con los últimos
function fraseFallos(serie) {
  const total = o => serie.reduce((t, x) => x.por[o] ? { n: t.n + x.por[o].n, mal: t.mal + x.por[o].mal } : t, { n: 0, mal: 0 });
  const ia = total('ia'), imp = total('importada');
  const partes = [];
  if (ia.n && imp.n) {
    const d = pct(imp.mal, imp.n) - pct(ia.mal, ia.n);
    partes.push(Math.abs(d) < 3 ? 'Fallas más o menos lo mismo en las preguntas de IA que en las importadas.'
      : d > 0 ? `En las importadas fallas ${d} puntos más que en las de IA.` : `En las de IA fallas ${-d} puntos más que en las importadas.`);
  }
  for (const o of ['ia', 'importada']) {
    const xs = serie.filter(x => x.por[o]).map(x => x.por[o].mal / x.por[o].n);
    if (xs.length < 6) continue;
    const k = Math.min(5, Math.floor(xs.length / 2));
    const antes = Math.round(media(xs.slice(0, k)) * 100), ahora = Math.round(media(xs.slice(-k)) * 100);
    partes.push(ahora <= antes - 3 ? `Con ${ORIGEN[o].las} vas mejorando: de un ${antes} % de fallos en tus primeros tests a un ${ahora} % en los últimos.`
      : ahora >= antes + 3 ? `Con ${ORIGEN[o].las} fallas más que al principio (${antes} % → ${ahora} %): repasa los temas en rojo.`
      : `Con ${ORIGEN[o].las} estás estable, alrededor del ${ahora} % de fallos.`);
  }
  if (!imp.n) partes.push('Cuando importes preguntas (de academias o exámenes), saldrán en otra línea para comparar.');
  return partes.join(' ');
}

function graficaNotas(intentos) {
  const l = lienzo({ n: intentos.length, yMin: 0, yMax: 50, iz: 34, alto: 220 });
  const info = it => `${fechaCorta(it.fecha)} · ${it.modo}: ${coma(it.nota50, 2)} / 50`;
  return marco(l, 'Evolución de la nota de los tests', `
    ${rejillaY(l, [0, 10, 20, 30, 40, 50], v => v)}
    ${lineaH(l, 25, 'g-aprob', 'Aprobado (25)', 'tx-aprob', true)}
    <text x="${l.x0}" y="${l.alto - 8}">${diaMes(intentos[0].fecha)}</text>
    ${intentos.length > 1 ? `<text x="${l.x1}" y="${l.alto - 8}" text-anchor="end">${diaMes(intentos.at(-1).fecha)}</text>` : ''}
    ${polilinea(intentos.map((it, i) => [l.X(i), l.Y(it.nota50)]), 'g-linea')}
    ${intentos.map((it, i) => it.modo === 'Simulacro oficial'
      ? `<circle class="g-meta" cx="${l.X(i).toFixed(1)}" cy="${l.Y(it.nota50).toFixed(1)}" r="6"/>`
      : `<circle class="g-punto" cx="${l.X(i).toFixed(1)}" cy="${l.Y(it.nota50).toFixed(1)}" r="4"/>`).join('')}
    ${intentos.map((it, i) => toque(l.X(i), l.Y(it.nota50), info(it))).join('')}`,
    `Último: ${info(intentos.at(-1))}.`);
}

export async function pantalla(main) {
  const { intentos, banco } = await datosTests();
  const validos = intentos.filter(it => !esRepaso(it));
  const entrenos = await db.todos('entrenos');
  const marcas = await db.todos('marcas');
  const resp = validos.flatMap(it => [...(it.respuestas || []), ...(it.respuestasReserva || [])]);
  const ok = resp.filter(r => r.ok).length, blanco = resp.filter(r => r.blanco).length, mal = resp.length - ok - blanco;
  const simulacros = validos.filter(it => it.modo === 'Simulacro oficial');
  const ult5 = validos.slice(-5);
  const media5 = ult5.length ? media(ult5.map(it => it.nota50)) : null;
  const serie = fallosPorTest(intentos, banco);
  const vista = serie.slice(-30);
  const porTema = fallosPorTema(intentos);
  const cola = colaFallos(intentos, banco);
  const dudas = aciertoEnDudas(intentos);
  const totalOrigen = o => serie.reduce((t, x) => x.por[o] ? { n: t.n + x.por[o].n, mal: t.mal + x.por[o].mal } : t, { n: 0, mal: 0 });
  const porGrupo = GRUPOS.map(g => {
    let o = 0, n = 0;
    for (let t = g.desde; t <= g.hasta; t++) { const s = porTema.get(t); if (s) { o += s.n - s.mal - s.blanco; n += s.n; } }
    return { g, ok: o, n, p: pct(o, n) };
  });
  const flojos = TEMAS.filter(t => nivelTema(porTema.get(t.n)) === 'mal').map(t => ({ t, s: porTema.get(t.n) }))
    .sort((a, b) => (b.s.mal + b.s.blanco) / b.s.n - (a.s.mal + a.s.blanco) / a.s.n).slice(0, 5);
  const sinPracticar = TEMAS.filter(t => !porTema.has(t.n));
  const hace28 = sumarDias(hoyISO(), -28);
  const repasos = intentos.length - validos.length;

  main.innerHTML = `
    ${cabecera({ titulo: 'Evolución de los tests', sub: `${validos.length} test${validos.length === 1 ? '' : 's'}${repasos ? ` y ${repasos} repaso${repasos === 1 ? '' : 's'}` : ''} · ${cuantos(resp.length, 'pregunta respondida', 'preguntas respondidas')}`, volver: '#estudiar', textoVolver: 'Volver a Estudiar', s: 'tests' })}
    ${!intentos.length ? '<div class="tarjeta vacio">Aún no has hecho ningún test. <a href="#test">Hacer uno</a></div>' : `
    <div class="datos3">
      <div class="dato"><span class="suave">Media 5 últimos</span><b>${media5 != null ? coma(media5) + ' / 50' : '—'}</b></div>
      <div class="dato"><span class="suave">% acierto · fallo · blanco</span><b>${resp.length ? `${pct(ok, resp.length)} · ${pct(mal, resp.length)} · ${pct(blanco, resp.length)}` : '—'}</b></div>
      <div class="dato"><span class="suave">Mejor simulacro</span><b>${simulacros.length ? coma(Math.max(...simulacros.map(s => s.nota50)), 2) : '—'}</b></div>
    </div>
    <section class="tarjeta">
      <h2 style="margin-top:0">Preguntas falladas por test</h2>
      ${vista.length ? `<div class="fila" style="gap:.4rem;margin-bottom:.4rem">${['ia', 'importada'].filter(o => totalOrigen(o).n).map(o => {
          const t = totalOrigen(o);
          return `<span class="chip-serie ${ORIGEN[o].tono}"><i></i>${ORIGEN[o].nombre} · ${pct(t.mal, t.n)} %</span>`;
        }).join('')}</div>
        <div class="grafica">${graficaFallos(vista, serie.length - vista.length)}</div>
        <p class="peq">Porcentaje de preguntas falladas en cada test (sin contar los repasos)${serie.length > 30 ? '; se ven los 30 últimos' : ''}. ${esc(fraseFallos(serie))}</p>`
        : '<p class="peq">Haz algún test y aquí verás cuántas preguntas fallas en cada uno, separando las generadas con IA de las importadas.</p>'}
    </section>
    <div class="rejilla dos">
      <section class="tarjeta destacada t-cie">
        <div class="fila" style="flex-wrap:nowrap"><span class="grande-num">${cola.length}</span>
          <div class="espacio"><strong>${cola.length === 1 ? 'pregunta por repasar' : 'preguntas por repasar'}</strong>
            <p class="peq" style="margin:.1rem 0 0">Las falladas y en blanco vuelven hasta que las aciertes dos veces seguidas.</p></div></div>
        ${cola.length ? `<a class="btn principal ancho" style="margin-top:.7rem" href="#test/fallos">${ico('sincro')} Repasar ${Math.min(10, cola.length)} ahora</a>` : '<p class="peq" style="margin-bottom:0">¡Nada pendiente! Las nuevas falladas aparecerán aquí.</p>'}
      </section>
      <section class="tarjeta t-lav">
        <div class="idea">${ico('duda')}<div>
        ${dudas.n >= 10 ? `<h2 style="margin:0">Cuando dudas, aciertas el ${Math.round(dudas.p * 100)}&nbsp;%</h2>
          <p class="peq">${dudas.p > 0.25 ? 'Te compensa contestar las dudosas: con la penalización de −1/3, contestar suma en cuanto aciertas más del 25 %.'
            : 'Ahora mismo no te compensa: con un 25 % de aciertos o menos, la penalización de −1/3 se come lo que sumas. Déjalas en blanco salvo que puedas descartar opciones.'}</p>
          <p class="peq" style="margin-bottom:0">${dudas.n} dudosas contestadas${dudas.blanco ? ` y ${dudas.blanco} dejadas en blanco` : ''}.</p>`
        : `<h2 style="margin:0">Cuando dudas…</h2>
          <p class="peq" style="margin-bottom:0">Durante el test, toca «☆ Marcar duda» en las preguntas que no tengas claras. Con 10 dudosas contestadas (llevas ${dudas.n}) te diré si te compensa contestarlas o dejarlas en blanco.</p>`}
        </div></div>
      </section>
    </div>
    <section class="tarjeta">
      <h2 style="margin-top:0">Mapa de los 40 temas</h2>
      <p class="peq" style="margin-top:0">Preguntas falladas o en blanco de cada tema. Toca un tema para hacer un test de él.</p>
      <div class="hm">${TEMAS.map(t => {
        const s = porTema.get(t.n), nv = nivelTema(s);
        const txt = s ? `Tema ${t.n}, ${t.corto}: ${s.mal} falladas y ${s.blanco} en blanco de ${s.n} (${pct(s.mal + s.blanco, s.n)} %)` : `Tema ${t.n}, ${t.corto}: sin practicar`;
        return `<a class="${nv}" href="#test/tema/${t.n}" title="${esc(txt)}" aria-label="${esc(txt)}. Hacer un test de este tema">${t.n}</a>`;
      }).join('')}</div>
      <div class="leyenda" style="margin-top:.6rem"><span><i class="l-cuadro bien"></i>Menos del 15 %</span><span><i class="l-cuadro regular"></i>Del 15 al 30 %</span><span><i class="l-cuadro mal"></i>Más del 30 %</span><span><i class="l-cuadro sin"></i>Menos de 3 respondidas</span></div>
      ${flojos.length ? `<p class="peq">Más flojos: ${flojos.map(f => `<a href="#test/tema/${f.t.n}">${f.t.n}. ${esc(f.t.corto)}</a> (${pct(f.s.mal + f.s.blanco, f.s.n)} %)`).join(' · ')}.</p>` : ''}
      ${sinPracticar.length ? `<p class="peq">${sinPracticar.length} de 40 sin practicar: ${sinPracticar.slice(0, 12).map(t => `<a href="#tema/${t.n}">${t.n}</a>`).join(', ')}${sinPracticar.length > 12 ? '…' : ''}</p>` : ''}
    </section>
    ${validos.length ? `<section class="tarjeta">
      <h2 style="margin-top:0">Nota de cada test</h2>
      <div class="grafica">${graficaNotas(validos.slice(-40))}</div>
      <div class="leyenda"><span><i class="l-punto"></i>Test</span><span><i class="l-hueco"></i>Simulacro oficial</span><span><i class="l-cuadro" style="background:var(--ros)"></i>Aprobado (25 sobre 50)</span></div>
      <p class="peq">Cada error resta un tercio de acierto. Si puedes descartar alguna opción, contestar compensa. Si no descartas ninguna, de media ni ganas ni pierdes.</p>
    </section>` : ''}
    <section class="tarjeta">
      <h2 style="margin-top:0">Acierto por grupo</h2>
      ${porGrupo.map(x => `<div style="margin:.9rem 0">
        <div class="fila entre" style="flex-wrap:nowrap"><strong>${x.g.id}. ${esc(x.g.nombre)}</strong>${x.p == null ? '<span class="peq">sin&nbsp;datos</span>' : `<strong>${x.p}&nbsp;%</strong>`}</div>
        <div class="barra" style="margin:.35rem 0"><i style="width:${x.p || 0}%"></i></div>
        <span class="peq">${cuantos(x.n, 'respondida')} · unas ${preguntasEsperadas(x.g)} de las 50 del examen</span></div>`).join('')}
    </section>`}
    <section class="tarjeta">
      <h2 style="margin-top:0">Físico, últimas 4 semanas</h2>
      <p>${cuantos(entrenos.filter(e => e.fecha >= hace28).length, 'entreno hecho', 'entrenos hechos')} · ${cuantos(marcas.filter(m => m.fecha >= hace28).length, 'marca registrada', 'marcas registradas')}. <a href="#pruebas">Ver mis pruebas</a></p>
    </section>`;
  enlazarGraficas(main);
}
