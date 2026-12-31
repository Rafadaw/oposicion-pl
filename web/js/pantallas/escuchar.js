// Escuchar los temas: el botón de cada tema, la barra que queda abajo mientras suena, el reproductor entero y la lista con las descargas.
// Lo que hace que suene está en js/escuchar.js.
import { esc, abrirDialogo, confirmar, cuantos } from '../util.js';
import { ico } from '../iconos.js';
import { GRUPOS } from '../temario.js';
import { cabecera, segmento } from '../vista.js';
import { coma } from '../graficas.js';
import * as E from '../escuchar.js';

const reloj = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const hablado = s => `${cuantos(Math.floor(s / 60), 'minuto')} y ${cuantos(Math.floor(s % 60), 'segundo')}`;
const quedan = v => `quedan ${E.minutos(v.segundos - v.t)}`;
const tocarOParar = n => E.comoVa(n)?.puesto ? E.alternar() : E.poner(n);
// Solo se toca lo que ha cambiado: así no se pierde el foco ni se repinta cuatro veces por segundo
const puestos = new WeakMap();
function pon(el, html, atributos = {}) {
  if (puestos.get(el) !== html) { puestos.set(el, html); el.innerHTML = html; }
  for (const [k, x] of Object.entries(atributos)) if (el.getAttribute(k) !== String(x)) el.setAttribute(k, x);
}

// ---------- Botón «Escuchar» en la ficha de un tema ----------
export async function botonDelTema(hueco, n) {
  await E.listo();
  if (!hueco.isConnected) return;
  if (!E.comoVa(n)) { hueco.hidden = true; return; }      // sin conexión y sin haber mirado nunca qué hay grabado
  hueco.innerHTML = '<button type="button" class="btn principal" data-escuchar></button>';
  const b = hueco.firstElementChild;
  b.onclick = () => tocarOParar(n);
  E.alCambiar(b, () => {
    const v = E.comoVa(n);
    pon(b, v.suena ? `${ico('pausa')} Pausa` : v.empezado ? `${ico('play')} Seguir · ${quedan(v)}` : `${ico('play')} Escuchar${v.fin ? ' otra vez' : ''} · ${E.minutos(v.segundos)}`);
  });
}

// ---------- Barra que queda abajo mientras hay un tema puesto ----------
const barra = Object.assign(document.createElement('section'), { id: 'reproductor', className: 'tarjeta s-estudiar', hidden: true });
barra.setAttribute('aria-label', 'Reproductor');
barra.innerHTML = `<button type="button" class="btn-redondo tocar"></button>
  <button type="button" class="que" aria-haspopup="dialog"><strong></strong><span class="peq"></span></button>
  <button type="button" class="btn-txt quitar" aria-label="Cerrar el reproductor">${ico('cerrar')}</button>
  <i class="va"></i>`;
document.querySelector('.marco').after(barra);
barra.querySelector('.tocar').onclick = E.alternar;
barra.querySelector('.que').onclick = reproductor;
barra.querySelector('.quitar').onclick = E.quitar;
E.alCambiar(barra, () => {
  const v = E.puesto();
  barra.hidden = !v;
  document.body.classList.toggle('con-reproductor', !!v);
  if (!v) return;
  pon(barra.querySelector('.tocar'), ico(v.suena ? 'pausa' : 'play'), { 'aria-label': v.suena ? 'Pausa' : 'Escuchar' });
  pon(barra.querySelector('.que strong'), `Tema ${v.n} · ${esc(E.nombreDe(v.n))}`);
  pon(barra.querySelector('.que span'), v.cargando ? 'Cargando…' : esc(v.apartados[E.apartadoDe(v, v.t)][1]));
  barra.querySelector('.va').style.width = `${(v.t / v.segundos * 100).toFixed(1)}%`;
}, { segundos: true });

// ---------- El reproductor entero ----------
function reproductor() {
  const v = E.puesto();
  if (!v) return;
  abrirDialogo(`Tema ${v.n}`, `<div class="lector">
    <p class="de-que"></p>
    <p class="suave parte"></p>
    <input type="range" min="0" step="1" aria-label="Por dónde va">
    <div class="tiempos"><span></span><span></span></div>
    <div class="mandos">
      <button type="button" data-salta="-15" aria-label="Volver 15 segundos">−15</button>
      <button type="button" class="tocar"></button>
      <button type="button" data-salta="15" aria-label="Avanzar 15 segundos">+15</button>
    </div>
    ${segmento('vel', E.VELOCIDADES.map(x => [x, `${coma(x, 2)}×`]), E.velocidad(), 'Velocidad')}
    <details><summary>Ir a un apartado</summary><ol class="partes"></ol></details>
    <label class="fila marca"><input type="checkbox" ${E.sigueSolo() ? 'checked' : ''}> <span class="espacio">Al acabar, seguir con el siguiente tema</span></label>
    <div class="fila entre"><a class="btn chico ver">Ver el texto</a><button type="button" class="btn chico bajar"></button></div>
  </div>`, (el, cerrar) => {
    const $ = s => el.querySelector(s), raya = $('input[type="range"]'), partes = $('.partes');
    let tema = 0, moviendo = false;
    $('.tocar').onclick = E.alternar;
    el.querySelectorAll('[data-salta]').forEach(b => b.onclick = () => E.saltar(Number(b.dataset.salta)));
    el.querySelectorAll('[data-vel]').forEach(b => b.onclick = () => {
      E.ponerVelocidad(Number(b.dataset.vel));
      el.querySelectorAll('[data-vel]').forEach(x => x.setAttribute('aria-pressed', x === b));
    });
    // Mientras se arrastra solo cambia la hora; salta al soltar
    raya.oninput = () => { moviendo = true; $('.tiempos span').textContent = reloj(raya.value); };
    raya.onchange = () => { moviendo = false; E.ir(Number(raya.value)); };
    partes.onclick = e => { const b = e.target.closest('button'); if (b) E.poner(tema, Number(b.dataset.t)); };
    $('.marca input').onchange = e => E.ponerSigue(e.target.checked);
    $('.ver').onclick = () => cerrar();
    $('.bajar').onclick = () => E.bajar([tema]);
    E.alCambiar($('.lector'), () => {
      const v = E.puesto();
      if (!el.open) return;
      if (!v) { cerrar(); return; }
      if (tema !== v.n) {      // al abrirlo, o si ha pasado solo al siguiente
        tema = v.n;
        $('.dlg-cab h2').textContent = `Tema ${v.n}`; el.setAttribute('aria-label', `Tema ${v.n}`);
        $('.de-que').textContent = E.nombreDe(v.n);
        raya.max = Math.floor(v.segundos);
        partes.innerHTML = v.apartados.map(([t, x]) => `<li><button type="button" data-t="${t}"><span>${esc(x)}</span><span>${reloj(t)}</span></button></li>`).join('');
        $('.ver').href = `#tema/${v.n}`;
      }
      const i = E.apartadoDe(v, v.t);
      pon($('.parte'), v.cargando ? 'Cargando…' : esc(v.apartados[i][1]));
      partes.querySelectorAll('button').forEach((b, k) => { if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      if (!moviendo) { raya.value = v.t; raya.setAttribute('aria-valuetext', hablado(v.t)); $('.tiempos span').textContent = reloj(v.t); }
      $('.tiempos span:last-child').textContent = `−${reloj(v.segundos - v.t)}`;
      pon($('.tocar'), ico(v.suena ? 'pausa' : 'play'), { 'aria-label': v.suena ? 'Pausa' : 'Escuchar' });
      const b = $('.bajar');
      b.disabled = v.bajando != null || (v.bajado && !v.antiguo);
      pon(b, v.bajando != null ? `Descargando… ${Math.round(v.bajando * 100)} %` : v.bajado && !v.antiguo ? `${ico('hecho')} Descargado` : `${ico('descarga')} Descargar · ${E.megas(v.bytes)}`);
    }, { segundos: true });
  }, { clase: 'hoja s-estudiar' });
}

// ---------- La lista de temas ----------
const abiertos = new Set();
const cab = (panel = '') => cabecera({ titulo: 'Escuchar', sub: 'Los temas, leídos en voz alta', volver: '#estudiar', textoVolver: 'Volver a Estudiar', s: 'estudiar', panel });
export async function pantalla(main) {
  if (!E.temas()) main.innerHTML = cab() + '<p class="peq">Cargando…</p>';
  await E.listo();
  if (!main.isConnected) return;
  const hay = E.temas() && Object.keys(E.temas()).map(Number);
  if (!hay) { main.innerHTML = cab() + '<div class="aviso-caja">No se ha podido ver qué temas hay grabados. Mira si tienes conexión y vuelve a entrar.</div>'; return; }

  const toca = E.porDonde();
  if (!abiertos.size) abiertos.add(GRUPOS.find(g => toca.n <= g.hasta).id);
  main.innerHTML = `
    ${cab('<div class="panel" id="sigue"><div class="panel-cab"><strong></strong><span></span></div><p class="cual"></p><button type="button" class="btn principal ancho"></button></div>')}
    ${GRUPOS.map(g => {
      const suyos = hay.filter(n => n >= g.desde && n <= g.hasta);
      return suyos.length ? `<details class="tarjeta" data-g="${g.id}" ${abiertos.has(g.id) ? 'open' : ''}>
        <summary class="fila entre"><strong>${g.id}. ${esc(g.nombre)}</strong><span class="peq"></span></summary>
        <ul class="lista">${suyos.map(n => `<li data-n="${n}"><div class="item">
          <button type="button" class="btn-redondo" data-oir></button>
          <span class="espacio"><strong>${n}</strong> ${esc(E.nombreDe(n))}<span class="peq"></span></span>
          <button type="button" class="btn-txt" data-bajar></button></div></li>`).join('')}</ul>
      </details>` : '';
    }).join('')}
    <section class="tarjeta" id="descargas">
      <h2>Para oírlos sin conexión</h2>
      <p aria-live="polite"></p>
      <div class="fila"><button type="button" class="btn" data-todos></button><button type="button" class="btn-txt" data-borrar>Quitar las descargas</button></div>
    </section>
    <p class="peq">La voz es de ordenador y puede decir mal alguna palabra: manda el texto del tema. Hecha con Supertonic 3, de Supertone (licencia OpenRAIL-M).</p>`;

  const sigue = main.querySelector('#sigue'), desc = main.querySelector('#descargas');
  sigue.querySelector('button').onclick = () => tocarOParar(Number(sigue.dataset.n));
  main.querySelectorAll('details').forEach(d => d.ontoggle = () => { if (d.open) abiertos.add(d.dataset.g); else abiertos.delete(d.dataset.g); });
  main.querySelectorAll('li[data-n]').forEach(li => {
    const n = Number(li.dataset.n);
    li.querySelector('[data-oir]').onclick = () => tocarOParar(n);
    li.querySelector('[data-bajar]').onclick = async () => {
      const v = E.comoVa(n);
      if (v.bajado && !v.antiguo) { if (await confirmar(`El tema ${n} ya no se podrá oír sin conexión.`, 'Quitar la descarga')) E.borrarBajados([n]); } else E.bajar([n]);
    };
  });
  desc.querySelector('[data-todos]').onclick = async () => {
    if (E.bajandoAlgo()) { E.pararDescargas(); return; }
    const faltan = E.pendientes(), peso = E.megas(suma(faltan));
    if (navigator.connection?.type === 'cellular' && !await confirmar(`Estás usando los datos del móvil y son ${peso}.`, 'Descargar')) return;
    E.bajar(faltan);
  };
  desc.querySelector('[data-borrar]').onclick = async () => { if (await confirmar(`Se quitan ${cuantos(E.cuantosBajados(), 'tema descargado', 'temas descargados')} de este aparato.`, 'Quitar')) E.borrarBajados(); };
  const suma = l => l.reduce((s, n) => s + E.temas()[n].bytes, 0);

  E.alCambiar(sigue, () => {
    const p = E.puesto() || E.porDonde();
    sigue.dataset.n = p.n;
    pon(sigue.querySelector('strong'), p.suena ? 'Sonando ahora' : p.empezado ? 'Sigue por donde ibas' : p.n === hay[0] ? 'Empieza por aquí' : 'El siguiente');
    pon(sigue.querySelector('.panel-cab span'), p.empezado ? quedan(p) : E.minutos(p.segundos));
    pon(sigue.querySelector('.cual'), `<b>Tema ${p.n}</b> · ${esc(E.nombreDe(p.n))}`);
    pon(sigue.querySelector('button'), p.suena ? `${ico('pausa')} Pausa` : `${ico('play')} ${p.empezado ? 'Seguir' : 'Escuchar'}`);
    main.querySelectorAll('li[data-n]').forEach(li => {
      const v = E.comoVa(Number(li.dataset.n));
      pon(li.querySelector('[data-oir]'), ico(v.suena ? 'pausa' : 'play'), { 'aria-label': `${v.suena ? 'Pausar' : 'Escuchar'} el tema ${v.n}` });
      pon(li.querySelector('.peq'), v.empezado ? quedan(v).replace('q', 'Q') : v.fin ? `Escuchado · ${E.minutos(v.segundos)}` : E.minutos(v.segundos));
      const b = li.querySelector('[data-bajar]'), listo = v.bajado && !v.antiguo;
      b.disabled = v.bajando != null;
      pon(b, v.bajando != null ? `${Math.round(v.bajando * 100)} %` : ico(listo ? 'hecho' : 'descarga'), { 'aria-label': v.bajando != null ? `Descargando el tema ${v.n}` : listo ? `Tema ${v.n} descargado. Quitar la descarga` : `Descargar el tema ${v.n}, ${E.megas(v.bytes)}` });
      b.classList.toggle('listo', listo);
      li.classList.toggle('puesto', v.puesto);
    });
    main.querySelectorAll('details').forEach(d => {
      const suyos = [...d.querySelectorAll('li')].map(li => E.comoVa(Number(li.dataset.n)));
      pon(d.querySelector('summary .peq'), `${suyos.filter(v => v.fin).length}/${suyos.length}<span class="sr"> escuchados</span>`);
    });
    const faltan = E.pendientes(), n = E.cuantosBajados(), baja = E.bajandoAlgo();
    pon(desc.querySelector('p'), n ? `Tienes ${cuantos(n, 'tema descargado', 'temas descargados')} de ${hay.length} (${E.megas(E.ocupan())}).` : `Los ${hay.length} ocupan ${E.megas(suma(hay))}: mejor con wifi. También puedes descargar solo los que quieras, con la flecha de cada uno.`);
    const t = desc.querySelector('[data-todos]');
    t.hidden = !baja && !faltan.length;
    pon(t, baja ? 'Parar la descarga' : `${ico('descarga')} ${n ? `Descargar ${faltan.length === 1 ? 'el que falta' : `los ${faltan.length} que faltan`}` : 'Descargar todos'} · ${E.megas(suma(faltan))}`);
    desc.querySelector('[data-borrar]').hidden = !n || baja;
  });
}

// Lo que dice la fila «Escuchar los temas» de la portada de Estudiar
export function resumen() {
  const p = E.temas() && (E.puesto() || E.porDonde());
  return p?.empezado ? `Tema ${p.n}: ${quedan(p)}` : 'Los 40, leídos en voz alta';
}
