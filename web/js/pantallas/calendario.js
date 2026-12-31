// Calendario mensual con bloques de estudio y entreno
import { db } from '../db.js';
import { esc, estado, hoyISO, aISO, deISO, sumarDias, nombreMes, fechaLarga, mayus, abrirDialogo, avisar, cuantos } from '../util.js';
import { TEMAS } from '../temario.js';
import { eventos, aICS } from '../ics.js';
import { coma } from '../graficas.js';

const vista = { anio: null, mes: null, sel: null, hoy: null };      // hoy: qué día era al abrirlo
const TIPOS = [
  { id: 'estudio', nombre: 'Estudio' },
  { id: 'repaso', nombre: 'Repaso' },
  { id: 'fisico', nombre: 'Entreno físico' },
];

export async function pantalla(main) {
  const hoy = hoyISO();
  if (vista.anio == null || vista.hoy !== hoy) { const d = deISO(hoy); Object.assign(vista, { anio: d.getFullYear(), mes: d.getMonth(), sel: hoy, hoy }); }
  const bloques = await db.todos('bloques');
  const porDia = new Map();
  bloques.forEach(b => { if (!porDia.has(b.fecha)) porDia.set(b.fecha, []); porDia.get(b.fecha).push(b); });
  const examen = estado.ajustes.fechaExamen;

  // Rejilla del mes empezando en lunes
  const primero = new Date(vista.anio, vista.mes, 1);
  const inicio = new Date(primero); inicio.setDate(1 - ((primero.getDay() + 6) % 7));
  const celdas = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(inicio); d.setDate(inicio.getDate() + i);
    if (i >= 35 && d.getMonth() !== vista.mes) break;
    celdas.push(d);
  }
  const delMes = bloques.filter(b => { const d = deISO(b.fecha); return d.getMonth() === vista.mes && d.getFullYear() === vista.anio; });
  const minutosMes = delMes.reduce((s, b) => s + (b.minutos || 0), 0);
  const hechos = delMes.filter(b => b.hecho).length;

  main.innerHTML = `
    <p class="volver"><a href="#agenda">‹ Agenda</a></p>
    <div class="fila entre"><h1>Calendario</h1><div class="fila"><button class="btn" id="avisos">Avisos en el móvil</button><button class="btn principal" id="nuevo">+ Añadir bloque</button></div></div>
    <p class="sub">${cuantos(delMes.length, 'bloque')} este mes · ${cuantos(hechos, 'hecho')} · ${coma(minutosMes / 60)} h planificadas</p>
    <div class="dos-col">
      <section class="tarjeta col-lista">
        <div class="fila entre flechas">
          <button class="btn chico" id="ant" aria-label="Mes anterior">‹</button>
          <h2 style="margin:0">${mayus(nombreMes(vista.mes))} ${vista.anio}</h2>
          <button class="btn chico" id="sig" aria-label="Mes siguiente">›</button>
        </div>
        <div class="mes" style="margin-top:.6rem" role="grid">
          ${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<div class="dsem" aria-hidden="true">${d}</div>`).join('')}
          ${celdas.map(d => {
            const iso = aISO(d), bs = porDia.get(iso) || [];
            const cls = [d.getMonth() !== vista.mes ? 'otro' : '', iso === hoy ? 'hoy' : '', iso === vista.sel ? 'sel' : '', iso === examen ? 'examen' : ''].join(' ');
            return `<button class="${cls}" data-dia="${iso}" aria-label="${fechaLarga(iso)}${bs.length ? `, ${cuantos(bs.length, 'bloque')}` : ''}${iso === examen ? ', examen' : ''}">
              <span>${d.getDate()}</span><span class="puntos">${bs.slice(0, 4).map(b => `<i class="${b.tipo === 'fisico' ? 'f' : ''}"></i>`).join('')}</span></button>`;
          }).join('')}
        </div>
        <p class="peq" style="margin-top:.6rem"><span style="color:var(--acento)">●</span> estudio o repaso · <span style="color:var(--bien)">●</span> entreno${examen ? ' · borde rojo: examen' : ''}</p>
        <button class="btn-txt" id="hoy">Ir a hoy</button>
      </section>
      <section class="tarjeta" id="dia"></section>
    </div>`;

  const pintarDia = () => {
    const bs = (porDia.get(vista.sel) || []).sort((a, b) => (a.hecho - b.hecho) || a.id - b.id);
    main.querySelector('#dia').innerHTML = `
      <h2 style="margin-top:0">${mayus(fechaLarga(vista.sel))}</h2>
      ${vista.sel === examen ? '<div class="aviso-caja mal">Fecha prevista del examen.</div>' : ''}
      ${bs.length ? bs.map(b => {
        const t = TEMAS.find(x => x.n === b.tema);
        return `<div class="bloque ${b.tipo === 'fisico' ? 'f' : ''} ${b.hecho ? 'hecho' : ''}">
          <input type="checkbox" data-hecho="${b.id}" ${b.hecho ? 'checked' : ''} aria-label="Hecho">
          <span class="txt espacio">${TIPOS.find(x => x.id === b.tipo)?.nombre || ''}${t ? ` · <a href="#tema/${t.n}">Tema ${t.n} · ${esc(t.corto)}</a>` : ''}${b.nota ? ` · ${esc(b.nota)}` : ''}</span>
          <span class="peq">${b.minutos ? b.minutos + ' min' : ''}</span>
          <button class="btn-txt" data-editar="${b.id}">Editar</button></div>`;
      }).join('') : '<p class="vacio">Nada planificado este día.</p>'}
      <button class="btn suave" id="nuevo-dia" style="margin-top:.5rem">+ Añadir a este día</button>`;
    main.querySelectorAll('[data-hecho]').forEach(c => c.onchange = async () => { await alternarBloque(Number(c.dataset.hecho)); pantalla(main); });
    main.querySelectorAll('[data-editar]').forEach(b => b.onclick = async () => {
      const bl = bloques.find(x => x.id === Number(b.dataset.editar));
      if (await nuevoBloque(bl)) pantalla(main);
    });
    main.querySelector('#nuevo-dia').onclick = async () => { if (await nuevoBloque({ fecha: vista.sel })) pantalla(main); };
  };
  pintarDia();

  const mover = n => { const d = new Date(vista.anio, vista.mes + n, 1); vista.anio = d.getFullYear(); vista.mes = d.getMonth(); pantalla(main); };
  main.querySelector('#ant').onclick = () => mover(-1);
  main.querySelector('#sig').onclick = () => mover(1);
  main.querySelector('#hoy').onclick = () => { vista.anio = null; pantalla(main); };
  main.querySelector('#avisos').onclick = dialogoAvisos;
  main.querySelector('#nuevo').onclick = async () => { if (await nuevoBloque({ fecha: vista.sel })) pantalla(main); };
  main.querySelectorAll('[data-dia]').forEach(b => b.onclick = () => {
    vista.sel = b.dataset.dia;
    const d = deISO(vista.sel);
    if (d.getMonth() !== vista.mes) { vista.anio = d.getFullYear(); vista.mes = d.getMonth(); pantalla(main); return; }
    main.querySelectorAll('[data-dia]').forEach(x => x.classList.toggle('sel', x === b));
    pintarDia();
  });
}

export async function alternarBloque(id) {
  const b = await db.uno('bloques', id);
  if (!b) return;
  b.hecho = !b.hecho;
  await db.guardar('bloques', b);
}

// Crear o editar un bloque. Si es un estudio nuevo de un tema, ofrece programar los repasos a 1, 7 y 30 días.
export async function nuevoBloque(base = {}) {
  const ex = base.id ? base : null;
  let tipo = base.tipo || 'estudio';
  const cuerpo = `
    <span class="peq">Tipo</span>
    <div class="chips" role="group" aria-label="Tipo" style="margin:.3rem 0 .4rem">${TIPOS.map(t =>
      `<button type="button" class="chip" data-t="${t.id}" aria-pressed="${t.id === tipo}">${t.nombre}</button>`).join('')}</div>
    <label class="campo"><span>Fecha</span><input type="date" id="f" value="${base.fecha || hoyISO()}"></label>
    <label class="campo" id="c-tema"><span>Tema</span><select id="tema"><option value="">— Sin tema —</option>
      ${TEMAS.map(t => `<option value="${t.n}" ${t.n === base.tema ? 'selected' : ''}>${t.n}. ${esc(t.corto)}</option>`).join('')}</select></label>
    <label class="campo"><span>Duración (minutos)</span><input type="number" id="min" min="5" max="600" step="5" value="${base.minutos || (ex ? '' : 60)}"></label>
    <label class="campo"><span>Nota (opcional)</span><input id="nota" maxlength="120" value="${esc(base.nota || '')}" placeholder="${tipo === 'fisico' ? 'Series de 400 m, piscina…' : 'Leer la ley, hacer esquema…'}"></label>
    ${ex ? '' : `<label class="fila" id="c-rep" style="margin:.6rem 0"><input type="checkbox" id="rep" checked> <span>Programar repasos a 1, 7 y 30 días</span></label>`}
    <div class="fila entre" style="margin-top:.8rem">
      ${ex ? '<button class="btn peligro" id="borrar">Borrar</button>' : '<span></span>'}
      <button class="btn principal" id="ok">Guardar</button></div>`;

  return abrirDialogo(ex ? 'Editar bloque' : 'Nuevo bloque', cuerpo, (el, cerrar) => {
    const refrescar = () => {
      el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tipo));
      el.querySelector('#c-tema').classList.toggle('oculto', tipo === 'fisico');
      const rep = el.querySelector('#c-rep');
      if (rep) rep.classList.toggle('oculto', tipo !== 'estudio' || !el.querySelector('#tema').value);
    };
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tipo = b.dataset.t; refrescar(); });
    el.querySelector('#tema').onchange = refrescar;
    refrescar();
    el.querySelector('#ok').onclick = async () => {
      const fecha = el.querySelector('#f').value || hoyISO();
      const tema = tipo === 'fisico' ? null : Number(el.querySelector('#tema').value) || null;
      const minutos = Math.min(600, Math.max(0, Math.round(Number(el.querySelector('#min').value) || 0)));
      const reg = { ...(ex || {}), tipo, fecha, tema, minutos, nota: el.querySelector('#nota').value.trim(), hecho: ex?.hecho || false };
      // Uno de la propuesta del asistente que se cambia a mano pasa a ser tuyo: el asistente ya no lo toca
      if (ex && ['tipo', 'fecha', 'tema', 'minutos', 'nota'].some(k => (reg[k] || '') !== (ex[k] || ''))) delete reg.origen;
      const repasos = !ex && tipo === 'estudio' && tema && el.querySelector('#rep')?.checked, examen = estado.ajustes.fechaExamen;
      const antes = repasos ? [1, 7, 30].filter(n => !(examen >= fecha) || sumarDias(fecha, n) < examen) : [];      // después del examen no sirven
      await db.guardarVarios('bloques', [reg, ...antes.map(n => ({ tipo: 'repaso', fecha: sumarDias(fecha, n), tema, minutos: 30, nota: `Repaso a ${cuantos(n, 'día')}`, hecho: false }))]);
      avisar(!repasos ? 'Guardado' : antes.length === 3 ? 'Guardado con 3 repasos' : antes.length ? `Guardado con ${cuantos(antes.length, 'repaso')}: lo demás caería después del examen` : 'Guardado sin repasos: caerían después del examen');
      cerrar(true);
    };
    el.querySelector('#borrar')?.addEventListener('click', async () => {
      const copia = { ...ex };
      await db.borrar('bloques', ex.id);
      cerrar(true);
      avisar('Bloque borrado', async () => { await db.guardar('bloques', copia); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    });
  });
}

// ---------- Avisos: archivo de calendario (.ics) ----------
const opcAvisos = { plan: true, horaPlan: '18:00', estudio: true, horaEstudio: '17:00', examen: true, aviso: 30, semanas: 8 };

function instruccionesCalendario() {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'En iPhone: al compartir elige <strong>Calendario</strong> (o abre el archivo descargado) y pulsa <strong>Añadir todo</strong>. Avisa a la hora elegida.';
  if (/Android/.test(ua)) return 'En Android: al compartir elige <strong>Calendar</strong> (Google Calendar) y pulsa <strong>Importar</strong>. Google usa los avisos por defecto de tu calendario (suele ser 30 minutos antes); revísalos en Calendar → Ajustes.';
  return 'En el PC se descarga el archivo. En Google Calendar (web): ⚙ Configuración → Importar y exportar → Importar. En Outlook: abrir el archivo. Luego lo verás también en el móvil.';
}

async function dialogoAvisos() {
  const a = estado.ajustes, o = opcAvisos;
  if (!a.plan) o.plan = false;
  const hastaDe = () => o.semanas === 'examen' && a.fechaExamen ? a.fechaExamen : sumarDias(hoyISO(), (o.semanas === 'examen' ? 8 : o.semanas) * 7);
  abrirDialogo('Avisos en el móvil', `
    <p class="peq">La app crea un archivo de calendario con lo que tienes planificado. Al añadirlo a tu calendario, es el calendario quien te avisa, aunque la app esté cerrada.</p>
    <label class="fila" style="flex-wrap:nowrap"><input type="checkbox" id="a-plan" ${o.plan ? 'checked' : ''} ${a.plan ? '' : 'disabled'}> <span>Sesiones del plan físico${a.plan ? '' : ' (no tienes plan)'}</span>
      <input type="time" id="a-hplan" value="${o.horaPlan}" style="width:auto;margin-left:auto" aria-label="Hora de los entrenos"></label>
    <label class="fila" style="flex-wrap:nowrap"><input type="checkbox" id="a-est" ${o.estudio ? 'checked' : ''}> <span>Bloques de estudio y repaso del calendario</span>
      <input type="time" id="a-hest" value="${o.horaEstudio}" style="width:auto;margin-left:auto" aria-label="Hora del estudio"></label>
    <label class="fila" style="flex-wrap:nowrap"><input type="checkbox" id="a-ex" ${o.examen ? 'checked' : ''} ${a.fechaExamen ? '' : 'disabled'}> <span>Fecha del examen${a.fechaExamen ? ' (aviso el día antes)' : ' (no la has puesto)'}</span></label>
    <span class="peq">Cuánto tiempo</span>
    <div class="chips" role="group" aria-label="Periodo" style="margin:.3rem 0 .6rem">${[4, 8, 12].map(n => `<button type="button" class="chip" data-sem="${n}" aria-pressed="${o.semanas === n}">${n} semanas</button>`).join('')}
      ${a.fechaExamen ? `<button type="button" class="chip" data-sem="examen" aria-pressed="${o.semanas === 'examen'}">Hasta el examen</button>` : ''}</div>
    <span class="peq">Aviso antes de cada cosa</span>
    <div class="chips" role="group" aria-label="Aviso" style="margin:.3rem 0 .6rem">${[10, 30, 60].map(n => `<button type="button" class="chip" data-av="${n}" aria-pressed="${o.aviso === n}">${n} min</button>`).join('')}</div>
    <p id="a-cuenta"><strong>…</strong></p>
    <p class="peq">${instruccionesCalendario()} Si cambias el plan o el calendario, vuelve a crear el archivo: lo que ya estaba se actualiza (si ves algo repetido, borra lo antiguo).</p>
    <div class="fila entre"><button class="btn" data-cerrar>Cerrar</button><button class="btn principal" id="a-crear">Crear archivo</button></div>`,
  (el, cerrar) => {
    const leer = () => {
      o.plan = el.querySelector('#a-plan').checked; o.estudio = el.querySelector('#a-est').checked; o.examen = el.querySelector('#a-ex').checked;
      o.horaPlan = el.querySelector('#a-hplan').value || '18:00'; o.horaEstudio = el.querySelector('#a-hest').value || '17:00';
      return { ...o, hasta: hastaDe() };
    };
    const contar = async () => {
      const ev = await eventos(leer());
      el.querySelector('#a-cuenta').innerHTML = ev.length ? `<strong>${ev.length}</strong> avisos entre hoy y el ${hastaDe().split('-').reverse().join('/')}.` : '<strong>No hay nada planificado</strong> en ese periodo.';
      el.querySelector('#a-crear').disabled = !ev.length;
    };
    el.querySelectorAll('input').forEach(i => i.onchange = contar);
    el.querySelectorAll('[data-sem]').forEach(b => b.onclick = () => { o.semanas = b.dataset.sem === 'examen' ? 'examen' : Number(b.dataset.sem); el.querySelectorAll('[data-sem]').forEach(x => x.setAttribute('aria-pressed', x === b)); contar(); });
    el.querySelectorAll('[data-av]').forEach(b => b.onclick = () => { o.aviso = Number(b.dataset.av); el.querySelectorAll('[data-av]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
    contar();
    el.querySelector('#a-crear').onclick = async () => {
      const texto = aICS(await eventos(leer()));
      const file = new File([texto], `oposicion-pl-avisos-${hoyISO()}.ics`, { type: 'text/calendar' });
      if (/Android|iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Avisos de la oposición' }); cerrar(true); return; }
        catch (e) { if (e.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(file);
      const enlace = Object.assign(document.createElement('a'), { href: url, download: file.name });
      document.body.appendChild(enlace); enlace.click(); enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      avisar('Archivo de calendario descargado');
      cerrar(true);
    };
  });
}
