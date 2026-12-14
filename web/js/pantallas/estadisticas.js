// Estadísticas de teoría (tests) y resumen del entrenamiento físico
import { db } from '../db.js';
import { esc, fechaCorta, hoyISO, sumarDias } from '../util.js';
import { GRUPOS, TEMAS } from '../temario.js';
import { preguntasEsperadas } from '../datos.js';

const pct = (a, n) => n ? Math.round(a / n * 100) : null;
const coma = (v, d = 1) => v.toFixed(d).replace('.', ',');

function graficaNotas(intentos) {
  const W = 640, H = 220, iz = 34, de = 12, ar = 12, ab = 28;
  const n = intentos.length;
  const X = i => n > 1 ? iz + i / (n - 1) * (W - iz - de) : iz + (W - iz - de) / 2;
  const Y = v => ar + (50 - v) / 50 * (H - ar - ab);
  const pts = intentos.map((it, i) => `${X(i).toFixed(1)},${Y(it.nota50).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución de la nota de los tests">
    ${[0, 25, 50].map(v => `<line class="eje" x1="${iz}" x2="${W - de}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${iz - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    <line class="min" x1="${iz}" x2="${W - de}" y1="${Y(25)}" y2="${Y(25)}"/>
    <polyline class="linea" points="${pts}"/>
    ${intentos.map((it, i) => `<circle class="punto" cx="${X(i).toFixed(1)}" cy="${Y(it.nota50).toFixed(1)}" r="${it.modo === 'Simulacro oficial' ? 6 : 3.5}" ${it.modo === 'Simulacro oficial' ? 'style="fill:var(--superficie);stroke:var(--acento);stroke-width:2.5"' : ''}><title>${fechaCorta(it.fecha)} · ${esc(it.modo)}: ${coma(it.nota50, 2)}</title></circle>`).join('')}
    <text x="${iz}" y="${H - 8}">${fechaCorta(intentos[0].fecha)}</text>
    ${n > 1 ? `<text x="${W - de}" y="${H - 8}" text-anchor="end">${fechaCorta(intentos.at(-1).fecha)}</text>` : ''}
  </svg>`;
}

export async function pantalla(main) {
  const intentos = (await db.todos('intentos')).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
  const entrenos = await db.todos('entrenos');
  const marcas = await db.todos('marcas');
  const resp = intentos.flatMap(it => [...(it.respuestas || []), ...(it.respuestasReserva || [])]);
  const ok = resp.filter(r => r.ok).length, blanco = resp.filter(r => r.blanco).length, mal = resp.length - ok - blanco;
  const simulacros = intentos.filter(it => it.modo === 'Simulacro oficial');
  const ult5 = intentos.slice(-5);
  const media5 = ult5.length ? ult5.reduce((s, it) => s + it.nota50, 0) / ult5.length : null;

  const porTema = new Map();
  resp.forEach(r => { const s = porTema.get(r.tema) || { ok: 0, n: 0 }; s.n++; if (r.ok) s.ok++; porTema.set(r.tema, s); });
  const porGrupo = GRUPOS.map(g => {
    let o = 0, n = 0;
    for (let t = g.desde; t <= g.hasta; t++) { const s = porTema.get(t); if (s) { o += s.ok; n += s.n; } }
    return { g, ok: o, n, p: pct(o, n) };
  });
  const flojos = [...porTema].filter(([, s]) => s.n >= 5).map(([t, s]) => ({ t, ...s, p: pct(s.ok, s.n) })).sort((a, b) => a.p - b.p).slice(0, 5);
  const sinPracticar = TEMAS.filter(t => !porTema.has(t.n));
  const hace28 = sumarDias(hoyISO(), -28);

  main.innerHTML = `
    <p><a href="#test">‹ Tests</a></p>
    <h1>Estadísticas</h1>
    <p class="sub">${intentos.length} tests · ${resp.length} preguntas respondidas · ${simulacros.length} simulacros oficiales</p>
    ${!intentos.length ? '<div class="tarjeta vacio">Aún no has hecho ningún test. <a href="#test">Hacer uno</a></div>' : `
    <div class="rejilla">
      <section class="tarjeta"><div class="peq">Media de los 5 últimos</div><div class="cifra">${coma(media5)} <span class="peq">/ 50</span></div>
        <p class="peq">${media5 >= 25 ? 'Por encima del aprobado (25).' : 'Por debajo del aprobado (25).'}</p></section>
      <section class="tarjeta"><div class="peq">Aciertos · errores · en blanco</div><div class="cifra">${pct(ok, resp.length)} % · ${pct(mal, resp.length)} % · ${pct(blanco, resp.length)} %</div>
        <p class="peq">Cada error resta un tercio: si tus errores superan un tercio de tus aciertos, deja más en blanco.</p></section>
      <section class="tarjeta"><div class="peq">Mejor simulacro oficial</div><div class="cifra">${simulacros.length ? coma(Math.max(...simulacros.map(s => s.nota50)), 2) : '—'}</div>
        <p class="peq">${simulacros.length ? `Último: ${coma(simulacros.at(-1).nota50, 2)} el ${fechaCorta(simulacros.at(-1).fecha)}.` : 'Haz uno cuando tengas preguntas de todos los grupos.'}</p></section>
    </div>
    <section class="tarjeta">
      <h2 style="margin-top:0">Evolución de la nota</h2>
      <div class="grafica">${graficaNotas(intentos)}</div>
      <p class="peq">Cada punto es un test; los círculos grandes son simulacros oficiales. Línea roja: aprobado (25 sobre 50).</p>
    </section>
    <section class="tarjeta">
      <h2 style="margin-top:0">Acierto por grupo</h2>
      <table class="tabla"><thead><tr><th>Grupo</th><th>Preguntas en el examen</th><th>Respondidas</th><th style="width:40%">Acierto</th></tr></thead><tbody>
      ${porGrupo.map(x => `<tr><td>${x.g.id}. ${esc(x.g.nombre)}</td><td>${Math.round(preguntasEsperadas(x.g))} de 50</td><td>${x.n}</td>
        <td>${x.p == null ? '<span class="peq">sin datos</span>' : `<div class="fila" style="flex-wrap:nowrap"><div class="barra espacio"><i style="width:${x.p}%"></i></div><strong>${x.p} %</strong></div>`}</td></tr>`).join('')}
      </tbody></table>
    </section>
    <div class="rejilla">
      <section class="tarjeta">
        <h2 style="margin-top:0">Temas más flojos</h2>
        ${flojos.length ? `<ul class="lista">${flojos.map(f => `<li><a href="#test/tema/${f.t}"><span class="espacio">${f.t}. ${esc(TEMAS.find(t => t.n === f.t).corto)}</span><strong>${f.p} %</strong><span class="peq">test ›</span></a></li>`).join('')}</ul>`
          : '<p class="peq">Hace falta responder al menos 5 preguntas de un tema.</p>'}
      </section>
      <section class="tarjeta">
        <h2 style="margin-top:0">Temas sin practicar</h2>
        ${sinPracticar.length ? `<p>${sinPracticar.length} de 40: ${sinPracticar.slice(0, 12).map(t => `<a href="#tema/${t.n}">${t.n}</a>`).join(', ')}${sinPracticar.length > 12 ? '…' : ''}</p>` : '<p>Has practicado todos los temas.</p>'}
      </section>
    </div>`}
    <section class="tarjeta">
      <h2 style="margin-top:0">Físico, últimas 4 semanas</h2>
      <p>${entrenos.filter(e => e.fecha >= hace28).length} sesiones del plan hechas · ${marcas.filter(m => m.fecha >= hace28).length} marcas registradas. <a href="#fisico">Ver pruebas</a></p>
    </section>`;
}
