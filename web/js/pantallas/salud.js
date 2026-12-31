// Apartado Salud: peso y medidas (con el límite del reconocimiento médico), fotos de progreso y dieta.
import { db } from '../db.js';
import { esc, estado, hoyISO, fechaCorta, fechaLarga, mayus, abrirDialogo, avisar, cambiarAjustes, cargarAjustes, cuantos, deISO, sumarDias, elegirArchivo, diasHasta } from '../util.js';
import * as S from '../salud.js';
import { cabecera, pastilla, paso, enlazarPaso, fechaRapida, enlazarFecha, SIN_LLEGAR } from '../vista.js';
import { lienzo, rango as rangoY, marcasEje, rejillaY, ejeFechas, lineaH, polilinea, toque, marco, enlazarGraficas, tendenciaFechas, diaMes, diaMesLargo, dias, coma } from '../graficas.js';

const n1 = v => v == null || isNaN(v) ? '—' : coma(v);
const num = s => { const v = parseFloat(String(s).trim().replace(/[,'´’]/g, '.')); return isNaN(v) ? null : v; };      // «66,4», «66.4» o «66'4»
const miles = s => num(String(s).trim().replace(/^(\d{1,2})\.(\d{3})$/, '$1$2'));      // en calorías y gramos, «1.800» es mil ochocientos
const pestanas = activa => `<div class="chips" role="tablist" aria-label="Salud" style="margin:.2rem 0 1rem">
  <a class="chip" role="tab" href="#peso" aria-selected="${activa === 'salud'}" aria-pressed="${activa === 'salud'}">Peso y medidas</a>
  <a class="chip" role="tab" href="#dieta" aria-selected="${activa === 'dieta'}" aria-pressed="${activa === 'dieta'}">Dieta</a></div>`;
const semaforo = { good: 'dentro del margen', warn: 'cerca del límite', bad: 'fuera del límite', none: 'sin datos' };

// ===================== Peso y medidas =====================
const masMenos = v => `${coma(v) !== '0' && v > 0 ? '+' : ''}${coma(v)}`;      // «+0,4», «-0,4» o «0»
// Lo que se midió además del peso, en una línea
const otras = m => [m.cintura && `cintura ${n1(m.cintura)} cm`, m.grasa && `grasa ${n1(m.grasa)} %`, m.musculo && `músculo ${n1(m.musculo)} kg`, m.nota].filter(Boolean).join(' · ');
export async function pantalla(main) {
  const s = S.datosSalud(), a = estado.ajustes;
  const todas = await S.medidas();
  const pesos = todas.filter(m => m.peso);
  const ult = pesos.at(-1);
  const rango = S.rangoMedico(s.altura, s.atletico);
  const periodo = main.dataset.periodo || '3m', verTodas = !!main.dataset.todas;
  const limite = { '1m': sumarDias(hoyISO(), -30), '3m': sumarDias(hoyISO(), -91) }[periodo] || '';
  const vista = pesos.filter(m => m.fecha >= limite);
  const ritmo = S.ritmoReal(pesos);
  const listaFotos = await S.fotos();
  const imcV = S.imc(ult?.peso, s.altura);
  const medico = S.estadoMedico(ult?.peso, rango);
  const cinturas = todas.filter(m => m.cintura), grasas = todas.filter(m => m.grasa);
  const limCintura = a.sexo === 'H' ? 102 : 88;
  const prev = prevision(pesos, s.pesoObjetivo, ritmo);
  const media = S.mediaMovil(pesos);
  const g = vista.length > 1 ? grafica(vista, media.filter(m => m.fecha >= limite), s.pesoObjetivo, rango, prev) : null;
  const semana = S.cambioSemana(pesos);

  main.innerHTML = `
    ${cabecera({ titulo: 'Peso y medidas', sub: s.pesoObjetivo ? `Objetivo: ${n1(s.pesoObjetivo)} kg` : 'Pon un peso objetivo en «Mis datos»', volver: '#salud', textoVolver: 'Volver a Salud', s: 'salud',
      accion: pastilla({ id: 'datos', i: 'usuario', texto: 'Mis datos' }) })}
    ${pestanas('salud')}
    ${!s.altura ? `<div class="aviso-caja">Pon tu altura y tus datos para ver el límite del reconocimiento médico y calcular tus calorías. <button class="btn chico" id="datos2">Poner mis datos</button></div>` : ''}
    <section class="panel" id="apuntar" style="margin:0 0 .9rem">
      <div class="panel-cab"><strong>Apuntar peso</strong><span>${ult ? `Último: ${n1(ult.peso)} kg · ${ult.fecha === hoyISO() ? 'hoy' : diaMes(ult.fecha)}` : 'Pésate por la mañana, en ayunas'}</span></div>
      ${paso({ id: 'kg', texto: ult ? n1(ult.peso) : '', unidad: 'kg', etiqueta: 'Peso en kilos' })}
      <div class="fila" style="margin-top:.6rem;justify-content:center">${fechaRapida()}</div>
      <div class="fila" style="justify-content:center;margin-top:.6rem"><button type="button" class="btn principal" style="flex:1;max-width:24rem" id="guardar-peso">Guardar peso</button></div>
      <p class="panel-sub centrado" id="fb-peso" aria-live="polite">Toca el número para escribirlo o usa − y + (de 100 en 100 gramos).</p>
    </section>
    <div class="datos3">
      <div class="dato"><span class="suave">Esta semana</span><b>${semana == null ? '—' : `${masMenos(semana)} kg`}</b></div>
      <div class="dato"><span class="suave">Ritmo (4 sem.)</span><b>${ritmo == null ? '—' : `${masMenos(ritmo)} kg/sem`}</b></div>
      <div class="dato"><span class="suave">Objetivo</span><b>${!s.pesoObjetivo ? '—' : prev.llegado ? '¡Conseguido!' : prev.fecha ? `≈ ${diaMes(prev.fecha)}` : 'Sin previsión'}</b></div>
    </div>
    <section class="tarjeta">
      <div class="fila entre"><h2 style="margin:0">Evolución del peso</h2>
        <div class="chips" role="group" aria-label="Periodo">${[['1m', '1 mes'], ['3m', '3 meses'], ['todo', 'Todo']].map(([k, t]) =>
          `<button class="chip" data-periodo="${k}" aria-pressed="${k === periodo}">${t}</button>`).join('')}</div></div>
      ${g ? `<div class="grafica">${g.html}</div>
        <div class="leyenda"><span><i class="l-suave"></i>Cada pesada</span><span><i class="l-linea"></i>Media de 7 días</span>${s.pesoObjetivo ? '<span><i class="l-cuadro" style="background:var(--lav)"></i>Objetivo</span>' : ''}${g.limites ? '<span><i class="l-cuadro" style="background:var(--ros)"></i>Límite médico</span>' : ''}${prev.dibujar ? '<span><i class="l-prev"></i>Previsión</span>' : ''}</div>
        <p class="peq">El peso sube y baja por el agua: fíjate en la media de 7 días.${prev.texto ? ' ' + esc(prev.texto) : ''}</p>`
        : `<p class="vacio">${pesos.length > 1 ? 'En este periodo no hay dos pesadas: elige uno más largo.' : 'Con dos pesadas o más verás la gráfica. Pésate por la mañana, en ayunas y después de ir al baño.'}</p>`}
      ${ritmo < -1 ? '<div class="aviso-caja mal">Estás perdiendo más de 1 kg por semana: es demasiado rápido y suele costar músculo y rendimiento. Come algo más.</div>' : ''}
      ${imcV ? `<p class="peq">IMC ${n1(imcV)} (${S.textoImc(imcV)}). En personas musculadas el IMC exagera: fíjate también en la cintura.</p>` : ''}
    </section>
    <section class="tarjeta">
      <h2>Reconocimiento médico</h2>
      ${rango ? `<div class="fila"><span class="sema ${medico}" role="img" aria-label="${semaforo[medico]}"></span>
          <span>Peso admitido para ${s.altura} cm: <strong>${n1(rango.min)} a ${n1(rango.maxAplicable)} kg</strong></span></div>
        <p class="peq">Peso ideal según el decreto: 0,75 × (${s.altura} − 150) + 50 = <strong>${n1(rango.pi)} kg</strong>. Excluye estar más de un 25 % por encima o por debajo; con complexión atlética se admite hasta un 40 % de exceso (${n1(rango.maxAtletico)} kg).
        ${ult ? (medico === 'bad' ? '<strong>Ahora mismo estarías fuera.</strong>' : medico === 'warn' ? 'Estás a menos de 2 kg del límite.' : 'Ahora mismo estás dentro.') : ''}</p>
        <p class="peq">Fuente: Decreto 179/2021, anexo II.A.1 (cuadro de exclusiones médicas de agente).</p>`
      : '<p class="peq">Pon tu altura en «Mis datos» y te digo qué peso admite el cuadro de exclusiones médicas del examen.</p>'}
    </section>
    <div class="rejilla">
      <section class="tarjeta">
        <div class="fila entre"><h2 style="margin:0">Cintura y grasa</h2><button class="btn chico" id="reg">+ Medidas</button></div>
        <div class="fila" style="gap:1.5rem;margin-top:.5rem">
          <div><div class="peq">Cintura</div><div class="cifra">${cinturas.length ? n1(cinturas.at(-1).cintura) + ' cm' : '—'}</div>
            ${cinturas.length > 1 ? `<div class="peq">${cambio(cinturas, 'cintura', 'cm')}</div>` : ''}</div>
          <div><div class="peq">Grasa</div><div class="cifra">${grasas.length ? n1(grasas.at(-1).grasa) + ' %' : '—'}</div>
            ${grasas.length > 1 ? `<div class="peq">${cambio(grasas, 'grasa', 'puntos')}</div>` : ''}</div>
        </div>
        <p class="peq">Mide la cintura a la altura del ombligo, sin apretar y soltando el aire. Por encima de ${limCintura} cm aumenta el riesgo para la salud. El % de grasa de las básculas de casa varía mucho: compara siempre con la misma báscula y a la misma hora.</p>
      </section>
      <section class="tarjeta">
        <div class="fila entre"><h2 style="margin:0">Fotos de progreso</h2><button class="btn chico" id="foto">+ Foto</button></div>
        ${listaFotos.length ? `<div class="fotos">${listaFotos.map(f => `<button class="foto" data-foto="${f.id}" aria-label="Foto del ${fechaCorta(f.fecha)}"><img alt="" data-blob="${f.id}"><span>${fechaCorta(f.fecha)}</span></button>`).join('')}</div>`
          : '<p class="peq">Una foto de frente y otra de lado cada 2-4 semanas, con la misma luz y ropa, enseñan lo que la báscula no ve.</p>'}
        <p class="peq">Las fotos se guardan solo en este aparato: no se sincronizan ni van en la copia de seguridad.</p>
      </section>
    </div>
    <section class="tarjeta">
      <h2>Historial</h2>
      ${todas.length ? `<table class="tabla"><thead><tr><th>Fecha</th><th>Peso y medidas</th><th></th></tr></thead><tbody>
        ${[...todas].reverse().slice(0, verTodas ? undefined : 60).map(m => { const resto = otras(m); return `<tr><td>${fechaCorta(m.fecha)}</td><td>${m.peso ? `<strong>${n1(m.peso)} kg</strong>${resto ? '<br>' : ''}` : ''}${resto ? `<span class="peq parte">${esc(resto)}</span>` : ''}</td>
          <td class="fin"><button class="btn-txt" data-editar="${m.id}" aria-label="Editar lo del ${fechaCorta(m.fecha)}">Editar</button></td></tr>`; }).join('')}</tbody></table>
        ${todas.length > 60 && !verTodas ? `<button class="btn" id="todas" style="margin-top:.6rem">Ver ${cuantos(todas.length - 60, 'registro más', 'registros más')}</button>` : ''}`
        : '<p class="vacio">Aún no hay registros.</p>'}
    </section>`;

  const repintar = () => pantalla(main);
  main.querySelector('#todas')?.addEventListener('click', () => { main.dataset.todas = 1; repintar(); });
  enlazarApuntarPeso(main.querySelector('#apuntar'), ult, repintar);
  enlazarGraficas(main);
  main.querySelector('#reg').onclick = async () => { if (await registrarMedida()) repintar(); };
  main.querySelectorAll('#datos, #datos2').forEach(b => b.onclick = async () => { if (await misDatos()) repintar(); });
  main.querySelectorAll('[data-periodo]').forEach(b => b.onclick = () => { main.dataset.periodo = b.dataset.periodo; repintar(); });
  main.querySelectorAll('[data-editar]').forEach(b => b.onclick = async () => {
    if (await registrarMedida(todas.find(m => m.id === Number(b.dataset.editar)))) repintar();
  });
  // Fotos: miniaturas desde los Blob guardados
  const urls = [];
  listaFotos.forEach(f => {
    const img = main.querySelector(`[data-blob="${f.id}"]`);
    if (img) { const u = URL.createObjectURL(f.blob); urls.push(u); img.src = u; }
  });
  window.addEventListener('hashchange', () => urls.forEach(URL.revokeObjectURL), { once: true });
  main.querySelector('#foto').onclick = async () => {
    const archivo = await elegirArchivo('image/*');
    if (!archivo) return;
    try {
      await S.guardarFoto({ fecha: hoyISO(), blob: await S.reducirFoto(archivo), nota: '' });
      avisar('Foto guardada en este aparato'); repintar();
    } catch (e) { avisar('No se ha podido leer la foto'); }
  };
  main.querySelectorAll('[data-foto]').forEach(b => b.onclick = () => verFoto(listaFotos.find(f => f.id === Number(b.dataset.foto)), repintar));
}

// Cuándo llegarías al peso objetivo siguiendo la media de 7 días (solo si vas hacia él y hay datos suficientes)
function prevision(pesos, objetivo, ritmo) {
  const a = estado.ajustes, ult = pesos.at(-1);
  if (!ult || !objetivo) return {};
  const logrado = S.objetivoLogrado(pesos);
  if (logrado) return { llegado: true, texto: logrado === 'en' ? '¡Estás en tu peso objetivo!' : `¡Has pasado tu objetivo de ${n1(objetivo)} kg!` };
  if (dias(ult.fecha, hoyISO()) > 14) return { texto: `Tu última pesada es del ${fechaCorta(ult.fecha)}: vuelve a pesarte para ver hacia dónde vas.` };
  const t = tendenciaFechas(S.mediaMovil(pesos), { ventana: 28 });
  if (!t || ritmo == null || Math.abs(ritmo) < 0.05) return {};
  const fecha = t.fechaPara(objetivo);
  if (!fecha || dias(hoyISO(), fecha) > 365) return { texto: `Ahora mismo no vas hacia tu objetivo de ${n1(objetivo)} kg.` };
  const dEx = diasHasta(a.fechaExamen);
  const examen = dEx != null && dEx >= 0 ? (fecha <= a.fechaExamen ? ', antes del examen' : ', después del examen') : '';
  return { fecha, desde: ult.fecha, valorDesde: t.valorEn(ult.fecha), texto: `A este ritmo llegarás a ${n1(objetivo)} kg hacia el ${diaMesLargo(fecha)}${examen}.` };
}

function grafica(pesos, media, objetivo, rango, prev) {
  const ult = pesos.at(-1);
  // La previsión solo se dibuja si no aplasta demasiado la gráfica (hasta vez y media lo que ya se ve, o 75 días)
  const span = Math.max(14, dias(pesos[0].fecha, ult.fecha));
  prev.dibujar = !!(prev.fecha && dias(ult.fecha, prev.fecha) <= Math.max(span * 1.5, 75));
  const hasta = prev.dibujar ? prev.fecha : ult.fecha;
  const vals = pesos.map(m => m.peso).concat(objetivo ? [objetivo] : []);
  const lo0 = Math.min(...vals), hi0 = Math.max(...vals);
  // el límite médico solo se dibuja si queda cerca (si no, aplastaría la gráfica)
  const lims = rango ? [rango.maxAplicable, rango.min].filter(v => v > lo0 - 4 && v < hi0 + 4) : [];
  const [yMin, yMax] = rangoY(vals.concat(lims), { minimo: 0.6 });
  const l = lienzo({ desde: pesos[0].fecha, hasta, yMin, yMax });
  const marcasY = marcasEje(yMin, yMax);
  const etq = m => `${mayus(fechaLarga(m.fecha))}: ${n1(m.peso)} kg`;
  const html = marco(l, `Evolución del peso: de ${n1(pesos[0].peso)} a ${n1(ult.peso)} kg`, `
    ${rejillaY(l, marcasY, v => coma(v))}
    ${ejeFechas(l, pesos[0].fecha, hasta)}
    ${lims.map(v => lineaH(l, v, 'g-lim', `Límite médico ${n1(v)}`, 'tx-lim')).join('')}
    ${objetivo ? lineaH(l, objetivo, 'g-obj', `Objetivo ${n1(objetivo)}`, 'tx-obj', prev.dibujar) : ''}
    ${pesos.map(m => `<circle class="g-suave" cx="${l.X(m.fecha).toFixed(1)}" cy="${l.Y(m.peso).toFixed(1)}" r="4"/>`).join('')}
    ${polilinea(media.map(m => [l.X(m.fecha), l.Y(m.valor)]), 'g-linea')}
    ${prev.dibujar ? `${polilinea([[l.X(prev.desde), l.Y(prev.valorDesde)], [l.X(prev.fecha), l.Y(objetivo)]], 'g-prev')}
      <circle class="g-meta" cx="${l.X(prev.fecha).toFixed(1)}" cy="${l.Y(objetivo).toFixed(1)}" r="5"/>
      <text class="tx-fuerte" x="${l.X(prev.fecha).toFixed(1)}" y="${(l.Y(objetivo) + (objetivo < ult.peso ? 20 : -12)).toFixed(1)}" text-anchor="end">≈ ${diaMes(prev.fecha)}</text>` : ''}
    ${pesos.map(m => toque(l.X(m.fecha), l.Y(m.peso), etq(m))).join('')}`,
    `Última: ${etq(ult)}. Toca un punto para ver su peso.`);
  return { html, limites: lims.length };
}

// Tarjeta «Apuntar peso»: número con − y +, Hoy / Ayer / fecha y Guardar. Si ese día ya hay pesada, se corrige.
function enlazarApuntarPeso(cont, ult, alGuardar) {
  const inp = enlazarPaso(cont, { leer: num, escribir: v => n1(v), salto: 0.1, min: 30, max: 250, inicial: () => ult?.peso ?? 75 });
  const fecha = enlazarFecha(cont);
  const fb = cont.querySelector('#fb-peso');
  inp.onkeydown = e => { if (e.key === 'Enter') cont.querySelector('#guardar-peso').click(); };
  cont.querySelector('#guardar-peso').onclick = async () => {
    const v = num(inp.value), f = fecha();
    if (v == null || v < 30 || v > 250) { fb.textContent = 'Escribe el peso en kilos, p. ej. 78,4.'; inp.focus(); return; }
    if (f > hoyISO()) { fb.textContent = SIN_LLEGAR; return; }
    avisar(await guardarDia(f, { peso: v }));
    alGuardar(true);
  };
  return { inp, fecha };
}

// Guarda lo medido un día. Si ese día ya hay algo apuntado, se junta con ello (lo que se mide otra vez se corrige). Devuelve qué decir
async function guardarDia(fecha, datos) {
  const todas = await S.medidas(), suyas = todas.filter(m => m.fecha === fecha);
  const ya = suyas.filter(m => m.peso).at(-1) || suyas.at(-1), anterior = datos.peso && todas.filter(m => m.peso && m.fecha < fecha).at(-1);
  await db.guardar('medidas', { nota: '', ...ya, fecha, ...datos });
  return `${datos.peso && ya?.peso ? 'Corregido' : 'Guardado'}${datos.peso ? `: ${n1(datos.peso)} kg` : ''}${anterior ? ` (${masMenos(datos.peso - anterior.peso)} desde el ${diaMes(anterior.fecha)})` : ''}`;
}

// Apuntar el peso desde Inicio o la portada de Salud: la misma tarjeta en una hoja que sube desde abajo
export async function apuntarPeso() {
  const ult = await S.ultimoPeso();
  return abrirDialogo('Apuntar peso', `
    <div class="panel" style="margin:.6rem 0 0" id="apuntar">
      <div class="panel-cab"><strong>Peso en kilos</strong><span>${ult ? `Último: ${n1(ult.peso)} kg · ${ult.fecha === hoyISO() ? 'hoy' : diaMes(ult.fecha)}` : 'Por la mañana y en ayunas'}</span></div>
      ${paso({ id: 'kg', texto: ult ? n1(ult.peso) : '', unidad: 'kg', etiqueta: 'Peso en kilos' })}
      <div class="fila" style="margin-top:.6rem;justify-content:center">${fechaRapida()}</div>
      <p class="panel-sub centrado" id="fb-peso" aria-live="polite">Toca el número para escribirlo o usa − y +.</p>
    </div>
    <div class="fila entre" style="margin-top:.9rem"><button type="button" class="btn-txt" id="mas-medidas">Cintura, grasa y más</button>
      <button type="button" class="btn principal" id="guardar-peso">Guardar peso</button></div>`, (el, cerrar) => {
    // El botón Guardar está fuera del panel: se enlaza con el diálogo entero
    const { inp, fecha } = enlazarApuntarPeso(el, ult, () => cerrar(true));
    const deSalida = inp.value;
    // El peso que se haya escrito ya, y su fecha, pasan a la otra hoja (el que sale puesto es el último, no uno nuevo)
    el.querySelector('#mas-medidas').onclick = async () => {
      const peso = inp.value !== deSalida ? num(inp.value) : null, f = fecha();
      cerrar(null); if (await registrarMedida(null, { peso, fecha: f })) window.dispatchEvent(new HashChangeEvent('hashchange'));
    };
    // En el móvil no se abre el teclado si ya hay un peso para ajustar con − y +
    setTimeout(() => (!ult || matchMedia('(pointer: fine)').matches ? inp : el.querySelector('#guardar-peso')).focus(), 60);
  }, { clase: 'hoja s-salud' });
}

function cambio(lista, campo, unidad) {
  const d = lista.at(-1)[campo] - lista[0][campo];
  return `${masMenos(d)} ${unidad} desde el ${fechaCorta(lista[0].fecha)}`;
}

// Diálogo de pesada y medidas (todo opcional salvo la fecha y algún dato). puesto: con qué se abre un registro nuevo { peso, fecha }
export async function registrarMedida(existente, puesto = {}) {
  const m = existente || puesto;
  const campo = (id, txt, v, ej) => `<label class="campo"><span>${txt}</span><input id="${id}" inputmode="decimal" autocomplete="off" placeholder="${ej}" value="${v != null ? n1(v) : ''}"></label>`;
  return abrirDialogo(existente ? 'Editar registro' : 'Registrar medidas', `
    <label class="campo"><span>Fecha</span><input type="date" id="f" value="${m.fecha || hoyISO()}" max="${hoyISO()}"></label>
    <label class="campo"><span>Peso (kg)</span><input class="grande" id="peso" inputmode="decimal" autocomplete="off" placeholder="p. ej. 78,4" value="${m.peso != null ? n1(m.peso) : ''}"></label>
    <details ${!existente || m.cintura || m.grasa || m.musculo ? 'open' : ''}><summary>Medidas (opcional)</summary>
      ${campo('cintura', 'Cintura (cm)', m.cintura, 'p. ej. 86')}
      ${campo('grasa', '% de grasa (báscula)', m.grasa, 'p. ej. 18,5')}
      ${campo('musculo', 'Masa muscular (kg, báscula)', m.musculo, 'p. ej. 58')}
    </details>
    <label class="campo"><span>Nota (opcional)</span><input id="n" maxlength="120" value="${esc(m.nota || '')}"></label>
    <div id="fb" aria-live="polite"></div>
    <div class="fila entre" style="margin-top:.8rem">
      ${existente ? '<button type="button" class="btn peligro" id="borrar">Borrar</button>' : '<span></span>'}
      <button type="button" class="btn principal" id="guardar">Guardar</button></div>`, (el, cerrar) => {
    setTimeout(() => el.querySelector(existente || !m.peso ? '#peso' : '#cintura').focus(), 50);
    el.querySelector('#peso').onkeydown = e => { if (e.key === 'Enter') el.querySelector('#guardar').click(); };
    el.querySelector('#guardar').onclick = async () => {
      const v = id => num(el.querySelector('#' + id).value);
      const reg = { ...existente, fecha: el.querySelector('#f').value || hoyISO(), peso: v('peso'), cintura: v('cintura'), grasa: v('grasa'), musculo: v('musculo'), nota: el.querySelector('#n').value.trim() };
      const mal = (reg.peso != null && (reg.peso < 30 || reg.peso > 250)) || (reg.cintura != null && (reg.cintura < 40 || reg.cintura > 200)) || (reg.grasa != null && (reg.grasa < 2 || reg.grasa > 70));
      if (mal || (reg.peso == null && reg.cintura == null && reg.grasa == null && reg.musculo == null)) {
        el.querySelector('#fb').innerHTML = '<div class="aviso-caja mal">Revisa los números (el peso en kg, p. ej. 78,4).</div>'; return;
      }
      const mal2 = reg.fecha > hoyISO() ? SIN_LLEGAR
        : existente && reg.fecha !== existente.fecha && (await S.medidas()).some(x => x.fecha === reg.fecha) ? 'Ese día ya tiene otro registro: corrígelo en él, o borra antes uno de los dos.' : '';
      if (mal2) { el.querySelector('#fb').innerHTML = `<div class="aviso-caja mal">${mal2}</div>`; return; }
      if (existente) { await db.guardar('medidas', reg); avisar('Guardado'); }
      else avisar(await guardarDia(reg.fecha, Object.fromEntries(Object.entries(reg).filter(([, x]) => x != null && x !== ''))));      // lo que se deja vacío no borra lo que hubiera
      cerrar(true);
    };
    el.querySelector('#borrar')?.addEventListener('click', async () => {
      const copia = { ...existente };
      await db.borrar('medidas', existente.id); cerrar(true);
      avisar('Registro borrado', async () => { await db.guardar('medidas', copia); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    });
  }, { clase: 'hoja s-salud' });
}

export async function misDatos() {
  await cargarAjustes();      // por si se han cambiado en otra ventana
  const s = S.datosSalud(), ahora = (await S.medidas()).filter(m => m.peso).at(-1)?.peso;
  let act = s.actividad, ritmo = s.ritmo;
  return abrirDialogo('Mis datos', `
    <div class="pareja">
      <label class="campo"><span>Altura (cm)</span><input id="alt" inputmode="numeric" placeholder="p. ej. 178" value="${s.altura || ''}"></label>
      <label class="campo"><span>Año de nacimiento</span><input id="nac" inputmode="numeric" placeholder="p. ej. 2001" value="${s.nacimiento || ''}"></label>
    </div>
    <p class="peq" style="margin:.2rem 0">Sexo: ${estado.ajustes.sexo === 'H' ? 'hombre' : 'mujer'} (se cambia en Ajustes).</p>
    <span class="peq">Actividad</span>
    <div class="chips" role="group" aria-label="Actividad" style="margin:.3rem 0 .2rem">${S.ACTIVIDAD.map(x => `<button type="button" class="chip" data-act="${x.id}" aria-pressed="${x.id === act}">${x.nombre}</button>`).join('')}</div>
    <p class="peq" id="act-txt"></p>
    <label class="campo"><span>Peso objetivo (kg, opcional)</span><input id="obj" inputmode="decimal" placeholder="p. ej. 74" value="${s.pesoObjetivo ? n1(s.pesoObjetivo) : ''}"></label>
    <span class="peq">Ritmo para bajar</span>
    <div class="chips" role="group" aria-label="Ritmo" style="margin:.3rem 0 .2rem">${S.RITMOS.map(x => `<button type="button" class="chip" data-ritmo="${x.kg}" aria-pressed="${x.kg === ritmo}">${x.nombre}</button>`).join('')}</div>
    <p class="peq" id="ritmo-txt"></p>
    <label class="opcion" style="margin:.6rem 0"><input type="checkbox" id="atl" ${s.atletico ? 'checked' : ''}> Complexión atlética (el reconocimiento admite más peso si es músculo)</label>
    <label class="campo"><span>Calorías al día a mano (opcional: si te las ha dado un dietista)</span><input id="man" inputmode="numeric" placeholder="vacío = las calcula la app" value="${s.kcalManual || ''}"></label>
    <div id="fb" aria-live="polite"></div>
    <div class="fila entre" style="margin-top:.8rem"><span></span><button type="button" class="btn principal" id="ok">Guardar</button></div>`, (el, cerrar) => {
    const pinta = () => {
      el.querySelectorAll('[data-act]').forEach(b => b.setAttribute('aria-pressed', b.dataset.act === act));
      el.querySelectorAll('[data-ritmo]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.ritmo) === ritmo));
      el.querySelector('#act-txt').textContent = S.ACTIVIDAD.find(x => x.id === act).txt;
      el.querySelector('#ritmo-txt').textContent = S.RITMOS.find(x => x.kg === ritmo).txt;
    };
    el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { act = b.dataset.act; pinta(); });
    el.querySelectorAll('[data-ritmo]').forEach(b => b.onclick = () => { ritmo = Number(b.dataset.ritmo); pinta(); });
    pinta();
    el.querySelector('#ok').onclick = async () => {
      let alt = num(el.querySelector('#alt').value); if (alt && alt < 3) alt = Math.round(alt * 100);      // «1,78» son 178 cm
      const nac = num(el.querySelector('#nac').value), obj = num(el.querySelector('#obj').value), man = miles(el.querySelector('#man').value);
      const año = new Date().getFullYear();
      if ((alt != null && (alt < 130 || alt > 230)) || (nac != null && (nac < año - 80 || nac > año - 14)) || (obj != null && (obj < 35 || obj > 200)) || (man != null && (man < 1000 || man > 6000))) {
        el.querySelector('#fb').innerHTML = '<div class="aviso-caja mal">Revisa los datos: altura en cm (p. ej. 178), año con 4 cifras y calorías entre 1.000 y 6.000.</div>'; return;
      }
      await cambiarAjustes(a => ({ salud: { ...a.salud, altura: alt, nacimiento: nac, actividad: act, ritmo, pesoObjetivo: obj, atletico: el.querySelector('#atl').checked, kcalManual: man,
        objetivoDesde: obj === a.salud?.pesoObjetivo ? a.salud?.objetivoDesde : ahora } }));      // el peso que tiene al cambiar de objetivo
      avisar('Datos guardados'); cerrar(true);
    };
  }, { clase: 'hoja s-salud' });
}

// Borrar dentro de un diálogo: el primer toque pide confirmación en el mismo botón
function dobleToque(boton, accion) {
  let armado = false;
  boton.onclick = () => {
    if (armado) { accion(); return; }
    armado = true; boton.textContent = '¿Seguro? Toca otra vez';
    setTimeout(() => { armado = false; boton.textContent = 'Borrar'; }, 4000);
  };
}

function verFoto(f, repintar) {
  const url = URL.createObjectURL(f.blob);
  abrirDialogo(`Foto del ${fechaCorta(f.fecha)}`, `<img src="${url}" alt="Foto de progreso del ${fechaCorta(f.fecha)}" style="width:100%;border-radius:var(--radio)">
    <label class="campo"><span>Fecha</span><input type="date" id="f" value="${f.fecha}" max="${hoyISO()}"></label>
    <p class="peq" id="fb" aria-live="polite"></p>
    <div class="fila entre"><button class="btn peligro" id="borrar">Borrar</button><button class="btn principal" id="ok">Guardar</button></div>`, (el, cerrar) => {
    el.querySelector('#ok').onclick = async () => {
      const fecha = el.querySelector('#f').value || f.fecha;
      if (fecha > hoyISO()) { el.querySelector('#fb').textContent = SIN_LLEGAR; return; }
      await S.guardarFoto({ ...f, fecha }); cerrar(true); repintar();
    };
    dobleToque(el.querySelector('#borrar'), async () => { await S.borrarFoto(f.id); cerrar(true); avisar('Foto borrada'); repintar(); });
  }).finally(() => URL.revokeObjectURL(url));
}

// ===================== Dieta =====================
export async function dieta(main, [fechaParam]) {
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(fechaParam || '') ? fechaParam : hoyISO();
  const ult = await S.ultimoPeso();
  const c = S.calculo(ult?.peso);
  const lista = await S.comidasDe(fecha);
  const t = S.totales(lista);
  const obj = c?.objetivo;
  const pct = obj ? Math.min(100, t.kcal / obj * 100) : 0;
  const quedan = obj ? obj - t.kcal : null;
  // Últimos 7 días
  const todas = await db.todos('comidas');
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(fecha, i - 6)).map(d => ({ d, kcal: todas.filter(x => x.fecha === d).reduce((s, x) => s + (x.kcal || 0), 0) }));
  const conDatos = dias.filter(d => d.kcal > 0);
  const mediaSem = conDatos.length ? conDatos.reduce((s, d) => s + d.kcal, 0) / conDatos.length : null;
  const macro = (txt, v, meta) => `<div><div class="fila entre peq"><span>${txt}</span><span><strong>${Math.round(v)}</strong>${meta ? ` / ${meta} g` : ' g'}</span></div>
    ${meta ? `<div class="barra" aria-hidden="true"><i style="width:${Math.min(100, v / meta * 100)}%"></i></div>` : ''}</div>`;

  main.innerHTML = `
    <p class="volver"><a href="#salud">‹ Salud</a></p>
    <div class="fila entre"><h1>Dieta</h1><button class="btn chico" id="datos">Mis datos</button></div>
    ${pestanas('dieta')}
    <div class="fila entre flechas" style="margin-bottom:.6rem">
      <a class="btn chico" href="#dieta/${sumarDias(fecha, -1)}" aria-label="Día anterior">‹</a>
      <strong>${fecha === hoyISO() ? 'Hoy, ' + fechaLarga(fecha) : mayus(fechaLarga(fecha))}</strong>
      ${fecha < hoyISO() ? `<a class="btn chico" href="#dieta/${sumarDias(fecha, 1)}" aria-label="Día siguiente">›</a>` : '<span class="btn chico" style="visibility:hidden">›</span>'}
    </div>
    <section class="tarjeta">
      ${c ? `<div class="fila entre"><div><div class="peq">Comido</div><div class="cifra">${t.kcal} kcal</div></div>
          <div style="text-align:right"><div class="peq">${quedan >= 0 ? 'Te quedan' : 'Te has pasado'}</div><div class="cifra" style="color:var(${quedan >= 0 ? '--texto' : '--mal'})">${Math.abs(quedan)}</div></div></div>
        <div class="barra" style="height:.8rem;margin:.5rem 0" role="progressbar" aria-valuenow="${t.kcal}" aria-valuemax="${obj}" aria-label="Calorías del día"><i style="width:${pct}%;${quedan < 0 ? 'background:var(--mal)' : ''}"></i></div>
        <p class="peq">Objetivo: <strong>${obj} kcal</strong>${c.manual ? ' (puesto a mano)' : c.bajar ? ` (gastas unas ${c.gasto} y quitas ${c.deficit} para bajar)` : ' (para mantener el peso)'}.</p>
        <div class="trio">${macro('Proteína', t.p, c.prot)}${macro('Hidratos', t.h, c.hc)}${macro('Grasa', t.gr, c.grasa)}</div>`
      : `<div class="fila entre"><div><div class="peq">Comido</div><div class="cifra">${t.kcal} kcal</div></div></div>
        <p class="peq">${!S.datosSalud().altura || !S.datosSalud().nacimiento ? 'Pon tu altura y año de nacimiento en «Mis datos»' : 'Registra tu peso en «Peso y medidas»'} y la app calcula cuántas calorías te tocan al día.</p>`}
    </section>
    ${S.MOMENTOS.map(([id, nombre]) => {
      const de = lista.filter(x => (x.momento || 'otros') === id), k = de.reduce((s, x) => s + (x.kcal || 0), 0);
      return `<section class="tarjeta comida">
        <div class="fila entre"><h2 style="margin:0">${nombre}${k ? ` <span class="peq">· ${k} kcal</span>` : ''}</h2>
          <span class="fila">${!de.length ? `<button class="btn-txt" data-copiar="${id}">Copiar ${fecha === hoyISO() ? 'de ayer' : 'del día anterior'}</button>` : ''}<button class="btn chico" data-anadir="${id}">+ Añadir</button></span></div>
        ${de.length ? `<ul class="lista">${de.map(x => `<li><button class="btn-txt fila entre" style="width:100%;text-align:left" data-entrada="${x.id}">
          <span class="espacio">${esc(x.nombre)} <span class="peq">· ${esc(x.cantidad || x.gramos + ' g')}</span></span><strong>${x.kcal}</strong></button></li>`).join('')}</ul>` : ''}
      </section>`;
    }).join('')}
    <section class="tarjeta">
      <h2>Últimos 7 días</h2>
      <div class="semana-kcal" aria-hidden="true">${dias.map(d => {
        const h = obj ? Math.min(100, d.kcal / (obj * 1.3) * 100) : (d.kcal ? 60 : 0);
        return `<a href="#dieta/${d.d}" class="${d.d === fecha ? 'activo' : ''}"><span class="col"><i style="height:${h}%;${obj && d.kcal > obj * 1.05 ? 'background:var(--mal)' : ''}"></i>${obj ? `<b style="bottom:${100 / 1.3}%"></b>` : ''}</span><span class="peq">${'DLMXJVS'[deISO(d.d).getDay()]}</span></a>`;
      }).join('')}</div>
      <p class="peq">${mediaSem ? `Media de los días apuntados: <strong>${Math.round(mediaSem)} kcal</strong>${obj ? ` (objetivo ${obj})` : ''}.` : 'Aún no has apuntado nada esta semana.'} Lo que cuenta es la media de la semana, no un día suelto.</p>
    </section>
    <section class="tarjeta">
      <div class="fila entre"><h2 style="margin:0">Mis alimentos</h2><button class="btn chico" id="nuevo">+ Crear alimento o plato</button></div>
      <p class="peq">Para lo que no esté en la lista: tus platos caseros o lo que compras (los datos vienen en la etiqueta). La lista trae más de 300 alimentos con valores medios.</p>
      <div id="propios"></div>
    </section>
    <section class="tarjeta">
      <h2>Consejos para bajar de peso entrenando</h2>
      <ul>
        <li>Proteína en cada comida (carne, pescado, huevo, lácteos, legumbre): sacia y protege el músculo.</li>
        <li>Deja los hidratos (arroz, pasta, pan, fruta) sobre todo para antes y después de entrenar.</li>
        <li>Verdura a voluntad y agua como bebida; el alcohol y los refrescos suman mucho sin llenar.</li>
        <li>El día de un test o del simulacro físico no hagas dieta: come normal la víspera y ese día.</li>
        <li>Pésate igual cada día y fíjate en la media semanal; si en 3 semanas no baja, quita 150-200 kcal.</li>
      </ul>
      <p class="peq">Los cálculos son orientativos (fórmula de Mifflin-St Jeor). Si tienes alguna enfermedad o dudas, consulta con un dietista-nutricionista o tu médico.</p>
    </section>`;

  const repintar = () => dieta(main, [fecha]);
  main.querySelector('#datos').onclick = async () => { if (await misDatos()) repintar(); };
  main.querySelectorAll('[data-anadir]').forEach(b => b.onclick = async () => { if (await anadir(fecha, b.dataset.anadir)) repintar(); });
  main.querySelectorAll('[data-entrada]').forEach(b => b.onclick = async () => { if (await editarEntrada(lista.find(x => x.id === Number(b.dataset.entrada)))) repintar(); });
  main.querySelectorAll('[data-copiar]').forEach(b => b.onclick = async () => {
    b.disabled = true;      // un segundo toque la copiaría dos veces
    const ayer = (await S.comidasDe(sumarDias(fecha, -1))).filter(x => (x.momento || 'otros') === b.dataset.copiar);
    if (!ayer.length) { b.disabled = false; avisar(`${fecha === hoyISO() ? 'Ayer' : 'El día anterior'} no apuntaste nada en esta comida`); return; }
    await db.guardarVarios('comidas', ayer.map(({ id, _uid, _mod, ...x }) => ({ ...x, fecha })));
    avisar(`Copiado: ${cuantos(ayer.length, 'alimento')}`); repintar();
  });
  main.querySelector('#nuevo').onclick = async () => { if (await editarAlimento()) repintar(); };
  pintarPropios(main.querySelector('#propios'), repintar);
}

async function pintarPropios(el, repintar) {
  const propios = (await db.todos('alimentos')).sort((a, b) => a.n.localeCompare(b.n));
  el.innerHTML = propios.length ? `<ul class="lista">${propios.map(a => `<li><button class="btn-txt fila entre" style="width:100%;text-align:left" data-propio="${a.id}">
    <span class="espacio">${esc(a.n)}</span><span class="peq">${a.u?.[0] ? `${esc(a.u[0].n)}: ${Math.round(a.kcal * a.u[0].g / 100)} kcal` : `${a.kcal} kcal/100 g`}</span></button></li>`).join('')}</ul>` : '';
  el.querySelectorAll('[data-propio]').forEach(b => b.onclick = async () => { if (await editarAlimento(propios.find(a => a.id === Number(b.dataset.propio)))) repintar(); });
}

// Buscar un alimento y elegir cantidad
async function anadir(fecha, momento) {
  const todos = await S.todosAlimentos();
  const rec = await S.recientes();
  const recAl = rec.map(r => todos.find(a => a.ref === r.ref)).filter(Boolean);
  let elegido = null;
  return abrirDialogo('Añadir a ' + S.MOMENTOS.find(m => m[0] === momento)[1].toLowerCase(), `
    <div id="paso1">
      <label class="campo"><span>Buscar alimento</span><input id="q" type="search" autocomplete="off" placeholder="p. ej. pollo, arroz, plátano"></label>
      <div id="res" class="resultados"></div>
    </div>
    <div id="paso2" hidden></div>`, (el, cerrar) => {
    const q = el.querySelector('#q'), res = el.querySelector('#res');
    const fila = a => `<li><button type="button" class="btn-txt fila entre" style="width:100%;text-align:left" data-ref="${esc(a.ref)}">
      <span class="espacio">${esc(a.n)} <span class="peq">· ${esc(a.g)}</span></span><span class="peq">${a.kcal} kcal/100 g</span></button></li>`;
    const pintar = () => {
      const txt = q.value.trim();
      const lista = txt ? S.buscar(todos, txt).slice(0, 40) : recAl;
      res.innerHTML = (txt ? '' : recAl.length ? '<p class="peq">Usados hace poco</p>' : '<p class="peq">Escribe para buscar entre más de 300 alimentos y tus platos.</p>')
        + (lista.length ? `<ul class="lista">${lista.map(fila).join('')}</ul>` : txt ? `<p class="vacio">No está en la lista. Créalo en «Mis alimentos» con los datos de la etiqueta.</p>` : '');
      res.querySelectorAll('[data-ref]').forEach(b => b.onclick = () => { elegido = todos.find(a => a.ref === b.dataset.ref); paso2(); });
    };
    const paso2 = () => {
      const al = elegido;
      const raciones = [...(al.u || []), { n: 'gramos', g: 1 }];
      let rac = 0, cant = 1;
      const p2 = el.querySelector('#paso2');
      el.querySelector('#paso1').hidden = true; p2.hidden = false;
      p2.innerHTML = `<p><strong>${esc(al.n)}</strong><br><span class="peq">Por 100 g: ${al.kcal} kcal · proteína ${n1(al.p)} g · hidratos ${n1(al.h)} g · grasa ${n1(al.gr)} g</span></p>
        <span class="peq">Medida</span>
        <div class="chips" role="group" aria-label="Medida" style="margin:.3rem 0 .4rem">${raciones.map((r, i) => `<button type="button" class="chip" data-rac="${i}" aria-pressed="${i === 0}">${esc(r.n === 'gramos' ? 'En gramos' : `${r.n} (${r.g} g)`)}</button>`).join('')}</div>
        <label class="campo"><span id="cant-txt">Cantidad</span><input class="grande" id="cant" inputmode="decimal" value="1"></label>
        <div class="aviso-caja" id="calc" aria-live="polite"></div>
        <div class="fila entre" style="margin-top:.8rem"><button type="button" class="btn" id="volver">‹ Buscar otro</button><button type="button" class="btn principal" id="ok">Añadir</button></div>`;
      const inp = p2.querySelector('#cant');
      const gramos = () => raciones[rac].g * cant;
      const act = () => {
        cant = (raciones[rac].n === 'gramos' ? miles : num)(inp.value) || 0;
        p2.querySelectorAll('[data-rac]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.rac) === rac));
        p2.querySelector('#cant-txt').textContent = raciones[rac].n === 'gramos' ? 'Gramos (o ml)' : 'Cuántas';
        const v = S.nutrientes(al, gramos());
        p2.querySelector('#calc').innerHTML = `<strong>${v.kcal} kcal</strong> · ${Math.round(gramos())} g · proteína ${n1(v.p)} g`;
      };
      p2.querySelectorAll('[data-rac]').forEach(b => b.onclick = () => {
        rac = Number(b.dataset.rac); inp.value = raciones[rac].n === 'gramos' ? String(Math.round(al.u?.[0]?.g || 100)) : '1'; act(); inp.select();
      });
      if (raciones.length === 1) { inp.value = '100'; }
      inp.oninput = act; inp.onkeydown = e => { if (e.key === 'Enter') p2.querySelector('#ok').click(); };
      act(); setTimeout(() => inp.select(), 50);
      p2.querySelector('#volver').onclick = () => { p2.hidden = true; el.querySelector('#paso1').hidden = false; q.focus(); };
      p2.querySelector('#ok').onclick = async () => {
        if (!(gramos() >= 1) || gramos() > 5000) { p2.querySelector('#calc').textContent = cant > 0 ? 'Tiene que ser entre 1 g y 5 kg.' : 'Escribe la cantidad.'; inp.focus(); return; }
        const r = raciones[rac];
        await db.guardar('comidas', {
          fecha, momento, ref: al.ref, nombre: al.n, gramos: Math.round(gramos()),
          cantidad: r.n === 'gramos' ? `${Math.round(gramos())} g` : `${n1(cant)} × ${r.n}`, ...S.nutrientes(al, gramos()),
        });
        avisar(`Añadido: ${al.n}`); cerrar(true);
      };
    };
    q.oninput = pintar; pintar();
    setTimeout(() => q.focus(), 50);
  });
}

async function editarEntrada(x) {
  // Por 100 g: lo de la lista de alimentos, si sigue dando lo que se apuntó; si no, lo que salga de la entrada. Se guarda con ella al cambiar
  // los gramos, para calcular siempre desde ahí y no desde números ya redondeados
  const al = (await S.todosAlimentos()).find(a => a.ref === x.ref), de = o => ({ kcal: o.kcal, p: o.p, h: o.h, gr: o.gr });
  const cien = x.cien || (al && Math.abs(S.nutrientes(al, x.gramos).kcal - x.kcal) <= 1 ? de(al) : Object.fromEntries(Object.entries(de(x)).map(([k, v]) => [k, (v || 0) * 100 / (x.gramos || 100)])));
  return abrirDialogo(x.nombre, `
    <p class="peq">${esc(x.cantidad || '')} · ${x.kcal} kcal · proteína ${n1(x.p)} g · hidratos ${n1(x.h)} g · grasa ${n1(x.gr)} g</p>
    <label class="campo"><span>Gramos (o ml)</span><input class="grande" id="g" inputmode="decimal" value="${x.gramos || ''}"></label>
    <span class="peq">Comida</span>
    <div class="chips" role="group" aria-label="Comida" style="margin:.3rem 0 .6rem">${S.MOMENTOS.map(([id, n]) => `<button type="button" class="chip" data-m="${id}" aria-pressed="${id === (x.momento || 'otros')}">${n}</button>`).join('')}</div>
    <p class="peq" id="fb" aria-live="polite"></p>
    <div class="fila entre"><button class="btn peligro" id="borrar">Quitar</button><button class="btn principal" id="ok">Guardar</button></div>`, (el, cerrar) => {
    let momento = x.momento;
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { momento = b.dataset.m; el.querySelectorAll('[data-m]').forEach(c => c.setAttribute('aria-pressed', c.dataset.m === momento)); });
    el.querySelector('#ok').onclick = async () => {
      const g = Math.round(miles(el.querySelector('#g').value));
      if (!(g >= 1 && g <= 5000)) { el.querySelector('#fb').textContent = 'Escribe los gramos, entre 1 y 5.000.'; el.querySelector('#g').focus(); return; }
      await db.guardar('comidas', { ...x, momento, ...(g !== x.gramos ? { gramos: g, cien, ...S.nutrientes(cien, g), cantidad: `${g} g` } : {}) });
      cerrar(true);
    };
    el.querySelector('#borrar').onclick = async () => {
      await db.borrar('comidas', x.id); cerrar(true);
      avisar('Quitado', async () => { await db.guardar('comidas', { ...x }); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    };
  });
}

// Alimento o plato propio: se escriben los valores de una ración (o de 100 g, como en la etiqueta)
async function editarAlimento(existente) {
  const a = existente, u = a?.u?.[0];
  const g = u?.g || 100, f = g / 100;
  const val = k => a ? n1(a[k] * f).replace('—', '') : '';
  return abrirDialogo(a ? 'Editar alimento' : 'Crear alimento o plato', `
    <label class="campo"><span>Nombre</span><input id="n" maxlength="60" placeholder="p. ej. Lentejas de mi madre" value="${esc(a?.n || '')}"></label>
    <div class="pareja">
      <label class="campo"><span>Ración</span><input id="rn" maxlength="30" placeholder="1 plato" value="${esc(u?.n || '1 ración')}"></label>
      <label class="campo"><span>Gramos de la ración</span><input id="rg" inputmode="decimal" value="${g}"></label>
    </div>
    <p class="peq">Escribe los valores de esa ración. Si copias la etiqueta, pon 100 gramos y los valores «por 100 g».</p>
    <div class="pareja">
      <label class="campo"><span>Calorías (kcal)</span><input id="kcal" inputmode="decimal" value="${a ? Math.round(a.kcal * f) : ''}"></label>
      <label class="campo"><span>Proteína (g)</span><input id="p" inputmode="decimal" value="${val('p')}"></label>
      <label class="campo"><span>Hidratos (g)</span><input id="h" inputmode="decimal" value="${val('h')}"></label>
      <label class="campo"><span>Grasa (g)</span><input id="gr" inputmode="decimal" value="${val('gr')}"></label>
    </div>
    <div id="fb" aria-live="polite"></div>
    <div class="fila entre" style="margin-top:.8rem">${a ? '<button class="btn peligro" id="borrar">Borrar</button>' : '<span></span>'}<button class="btn principal" id="ok">Guardar</button></div>`, (el, cerrar) => {
    el.querySelector('#ok').onclick = async () => {
      const v = id => num(el.querySelector('#' + id).value);
      const nombre = el.querySelector('#n').value.trim(), rg = miles(el.querySelector('#rg').value), kcal = miles(el.querySelector('#kcal').value);
      if (!nombre || !(rg > 0) || kcal == null || kcal < 0) { el.querySelector('#fb').innerHTML = '<div class="aviso-caja mal">Faltan el nombre, los gramos de la ración o las calorías.</div>'; return; }
      const k = 100 / rg, r1 = x => Math.round((x || 0) * k * 10) / 10;
      await db.guardar('alimentos', { ...(a || {}), n: nombre, kcal: Math.round(kcal * k), p: r1(v('p')), h: r1(v('h')), gr: r1(v('gr')),
        u: [{ n: el.querySelector('#rn').value.trim() || '1 ración', g: rg }] });
      avisar('Alimento guardado'); cerrar(true);
    };
    if (a) dobleToque(el.querySelector('#borrar'), async () => { await db.borrar('alimentos', a.id); avisar('Alimento borrado (lo ya apuntado se queda)'); cerrar(true); });
  });
}

// Resumen para la pantalla Hoy
export async function resumenHoy() {
  const ult = await S.ultimoPeso();
  const c = S.calculo(ult?.peso);
  const t = S.totales(await S.comidasDe(hoyISO()));
  return { ult, c, kcal: t.kcal };
}
