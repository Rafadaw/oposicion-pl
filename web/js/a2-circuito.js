// Circuito cerrado del A2: las seis maniobras con sus medidas oficiales (Reglamento General de Conductores, anexos V.B.3 y VI.C.4)
// y un dibujo de cada una. A lo largo guardan la escala, salvo los 40 metros de salida de la C; a lo ancho están exagerados para que se vean.

// ---------- Piezas de los dibujos (medidas en unidades del dibujo, que tiene 320 de ancho) ----------
const txt = (x, y, texto, ancla = 'middle') => `<text x="${x}" y="${y}" text-anchor="${ancla}">${texto}</text>`;
const cota = (x1, x2, y, texto, encima = false) => `<path class="cota" d="M${x1} ${y}H${x2}M${x1} ${y - 4}v8M${x2} ${y - 4}v8"/>${txt((x1 + x2) / 2, encima ? y - 7 : y + 15, texto)}`;
const poste = (x, y) => `<circle class="cono" cx="${x}" cy="${y}" r="4"/>`;
const puerta = (x, y, medio) => poste(x, y - medio) + poste(x, y + medio);
const cono = (x, y) => `<path class="cono" d="M${x} ${y - 7}l6 12h-12z"/>`;
const raya = (x, y, medio, clase = 'raya') => `<path class="${clase}" d="M${x} ${y - medio}V${y + medio}"/>`;
const ruta = (d, clase = '') => `<path class="ruta ${clase}" d="${d}"/>`;
const punta = (x, y, giro = 0, clase = '') => `<path class="punta ${clase}" d="M-4 -6L6 0L-4 6z" transform="translate(${x} ${y}) rotate(${giro})"/>`;
const letra = (x, y, l) => `<circle class="letra" cx="${x}" cy="${y}" r="10"/><text class="letra-txt" x="${x}" y="${y + 4.5}" text-anchor="middle">${l}</text>`;
const dibujo = (alto, etiqueta, contenido) => `<svg class="dibujo" viewBox="0 0 320 ${alto}" role="img" aria-label="${etiqueta}">${contenido}</svg>`;

// Curva que pasa a un lado y al otro de cada punto: empieza en y + lado y va alternando
function zigzag(xs, y, lado) {
  let d = '';
  for (let i = 1; i < xs.length; i++) {
    const medio = (xs[i - 1] + xs[i]) / 2, antes = y + (i % 2 ? lado : -lado), ahora = y + (i % 2 ? -lado : lado);
    d += `C${medio} ${antes} ${medio} ${ahora} ${xs[i]} ${ahora}`;
  }
  return d;
}

const JALONES = [58, 109, 160, 211, 262], CONOS = [108, 152, 196, 240, 284], CONOS_MINI = [142, 164.4, 186.8, 209.2, 231.6];

// Yendo hacia la derecha del dibujo, la derecha del motorista queda abajo
const DIBUJOS = {
  A: dibujo(118, 'Zigzag entre cinco jalones separados 3,75 metros, entrando por la derecha del primero', `
    <rect class="suelo" x="32" y="14" width="256" height="66" rx="4"/>
    ${ruta(`M6 62H58${zigzag(JALONES, 47, 15)}H304`)}${punta(306, 62)}${JALONES.map(x => poste(x, 47)).join('')}
    ${cota(58, 109, 94, '3,75 m')}${txt(288, 109, 'zona de 3,50 o 5 m de ancho', 'end')}`),
  B: dibujo(88, 'Franja de 25 centímetros de ancho y 6 metros de largo, saliendo unos 8 metros antes', `
    ${txt(223, 18, '25 cm de ancho')}<rect class="suelo borde" x="168" y="33" width="111" height="13"/>
    ${raya(20, 39.5, 11)}${ruta('M20 39.5H298')}${punta(301, 39.5)}
    ${cota(20, 168, 64, 'unos 8 m')}${cota(168, 279, 64, '6 m')}`),
  C: dibujo(100, 'Zigzag entre cinco conos separados 7 metros, entrando por la izquierda del primero, con 40 metros de salida', `
    ${txt(196, 14, '30 km/h o más')}${raya(10, 32, 11)}${ruta(`M10 32H108${zigzag(CONOS, 46, -14)}H308`)}${punta(310, 32)}
    <path class="corte" d="M54 40l5 -16M61 40l5 -16"/>${CONOS.map(x => cono(x, 47)).join('')}
    ${cota(10, 108, 77, '40 m')}${cota(108, 152, 77, '7 m')}`),
  D: dibujo(108, 'Paso por una puerta a 50 kilómetros por hora, desplazamiento a un lado para esquivar un obstáculo que está 10 metros después, y vuelta a la línea por otra puerta 8 metros más allá', `
    ${txt(4, 36, '50 km/h o más', 'start')}${txt(169, 16, 'obstáculo')}<path class="guia" d="M34 60H277"/>
    ${ruta('M4 60H58C104 60 128 32 169 32S216 60 250 60H304')}${punta(307, 60)}
    ${puerta(34, 60, 9)}<rect class="obstaculo" x="165" y="50" width="8" height="20" rx="2"/>${puerta(277, 60, 9)}
    ${cota(34, 169, 86, '10 m')}${cota(169, 277, 86, '8 m')}`),
  E: dibujo(94, 'Aceleración hasta 30 kilómetros por hora y frenada para parar 22 metros después del último jalón, antes de una línea', `
    ${txt(96, 27, 'segunda y 30 km/h')}${txt(222, 27, 'frena')}
    ${ruta('M4 41H186')}${ruta('M186 41H254', 'freno')}${punta(256, 41, 0, 'freno')}
    ${poste(22, 25)}${puerta(262, 41, 14)}${raya(273, 41, 20, 'alto')}
    ${cota(22, 262, 70, '22 m')}${txt(280, 46, '50 cm', 'start')}`),
  F: dibujo(94, 'Frenada de emergencia desde 50 kilómetros por hora para parar en 12 metros, antes de una línea', `
    ${txt(4, 20, '50 km/h', 'start')}${txt(142, 27, 'frena fuerte y recto')}
    ${ruta('M4 41H26')}${ruta('M26 41H246', 'freno')}${punta(248, 41, 0, 'freno')}
    ${puerta(26, 41, 9)}${puerta(256, 41, 14)}${raya(266, 41, 20, 'alto')}
    ${cota(26, 256, 70, '12 m')}${txt(273, 46, '50 cm', 'start')}`),
};

// C, D y F van seguidas: la ida, el giro de 180º y la vuelta, que acaba junto a la salida
const RECORRIDO = dibujo(140, 'Recorrido rápido: 40 metros de salida, cinco conos cada 7 metros, 17,5 metros hasta el giro de 180 grados, 55,5 metros para llegar a 50 kilómetros por hora, obstáculo a 10 metros, última puerta a 8 y parada a 12', `
  <rect class="suelo" x="287.6" y="28" width="22" height="76" rx="4"/>
  ${raya(14, 40, 9)}${ruta(`M14 33H142${zigzag(CONOS_MINI, 41, -8)}H288A14 31 0 0 1 288 95H104C94 95 92 84 78 84S62 95 52.4 95`)}
  ${ruta('M52.4 95H22', 'freno')}${punta(20, 95, 180, 'freno')}${punta(80, 33)}${punta(200, 95, 180)}
  ${CONOS_MINI.map(x => cono(x, 42)).join('')}${puerta(110, 95, 6)}<rect class="obstaculo" x="75.5" y="91" width="5" height="11" rx="1.5"/>${puerta(52.4, 95, 6)}${raya(12.4, 95, 10, 'alto')}
  ${letra(187, 66, 'C')}${letra(78, 66, 'D')}${letra(33, 72, 'F')}${txt(116, 84, '50 km/h', 'start')}${txt(280, 68, 'giro', 'end')}
  ${cota(14, 142, 18, '40 m', true)}${cota(142, 164.4, 18, '7 m', true)}${cota(231.6, 287.6, 18, '17,5 m', true)}
  ${cota(14, 52.4, 117, '12 m')}${cota(52.4, 78, 117, '8 m')}${cota(78, 110, 117, '10 m')}${cota(110, 287.6, 117, '55,5 m')}`);

const MANIOBRAS = [
  { id: 'A', nombre: 'Zigzag lento entre jalones',
    que: 'En primera y despacio, pasa en zigzag entre cinco postes. Entras por la <strong>derecha</strong> del primero.',
    mal: 'No puedes salirte de la zona ni arrastrar, mover o tirar un poste.',
    medidas: ['5 jalones (postes), uno cada 3,75 m', 'Zona de 3,50 o 5 m de ancho'],
    consejos: ['Mira al poste siguiente, nunca al que tienes al lado.', 'Gas constante, embrague a medias y la velocidad con el freno trasero.',
      'No toques el delantero con el manillar girado: te tira.', 'Abre un poco los giros: la rueda de atrás pasa más cerca del poste que la de delante.'] },
  { id: 'B', nombre: 'Franja estrecha',
    que: 'En primera, despacio y sin cambiar de ritmo, recorre una franja de 25 cm de ancho.',
    mal: 'No puedes salirte ni perder el equilibrio. Los bordes detectan si te sales.',
    medidas: ['Franja de 25 cm de ancho y 6 m de largo', 'Sales unos 8 m antes'],
    consejos: ['Aprovecha esos 8 m para entrar recto y estable.', 'Mira al final de la franja, no al suelo.',
      'Un poco de gas constante: cuanto más despacio vas, más cuesta mantenerla.', 'Rodillas al depósito y pies en los reposapiés.'] },
  { id: 'E', nombre: 'Acelerar y frenar con control',
    que: 'Al salir del zigzag lento, acelera, mete <strong>segunda</strong> y llega al menos a <strong>30 km/h</strong>. Después frena y para en el sitio marcado.',
    mal: 'No puedes pasar la línea ni calar el motor. Tampoco dar tirones o rascar al cambiar.',
    medidas: ['22 m desde el último jalón hasta la zona de parada', 'Zona de 1,30 m de ancho, como mínimo', 'La línea está 50 cm más allá'],
    consejos: ['Acelera con decisión: en 22 m tienes que coger los 30 y parar.', 'Frena con los dos, de menos a más.', 'Al final, embrague apretado y pie izquierdo al suelo.'] },
  { id: 'C', nombre: 'Zigzag rápido entre conos',
    que: 'Desde parado, llega al menos a <strong>30 km/h</strong> y, sin bajar de ahí, pasa en zigzag entre cinco conos. Entras por la <strong>izquierda</strong> del primero.',
    mal: 'No puedes arrastrar, mover o tirar un cono, ni bajar de 30.',
    medidas: ['40 m desde la salida hasta el primer cono', '5 conos, uno cada 7 m'],
    consejos: ['Coge la velocidad antes del primer cono y después mantén el gas.', 'Mira dos conos por delante.',
      'Empuja con suavidad el puño del lado al que quieres ir: la moto cambia de lado antes.'] },
  { id: 'D', nombre: 'Esquivar un obstáculo',
    que: 'Das la vuelta y aceleras hasta pasar por la primera puerta a <strong>50 km/h o más</strong>. Sin bajar de ahí, esquivas el obstáculo por un lado y vuelves a la línea por la que ibas.',
    mal: 'No puedes arrastrar, mover o tirar nada, ni bajar de 50.',
    medidas: ['17,50 m del último cono al giro de 180º', 'Zona del giro: 4,50 m de largo y 11 m de ancho', '55,50 m para llegar a 50 km/h',
      'Obstáculo de 1,30 m de ancho, 10 m después de la primera puerta', 'Última puerta, 8 m más allá', 'Puertas de 80 cm, con 60 cm de hueco'],
    consejos: ['En el giro, mira a la salida: necesitas esos metros para acelerar.', 'Llega a 50 antes de la puerta y no cortes gas.', 'Mira el hueco por el que vas a pasar, no el obstáculo.',
      'Un empujón suave al manillar hacia el lado al que vas y otro al contrario para volver.'] },
  { id: 'F', nombre: 'Frenada de emergencia',
    que: 'Al salir de la maniobra anterior, a <strong>50 km/h</strong>, frena a fondo y para en el sitio marcado.',
    mal: 'No puedes pasar la línea, torcerte ni perder el control.',
    medidas: ['12 m desde la última puerta hasta el sitio de parada', 'Zona de 1,30 m de ancho', 'La línea está 50 cm más allá'],
    consejos: ['Termina de esquivar, pon la moto recta y entonces frena.', 'Los dos frenos, fuerte y cada vez más, sin dar un golpe. Con ABS, no sueltes.',
      'Parar desde 50 en 12 m es frenar casi a tope: es la que más hay que entrenar.', 'Al final, embrague apretado y pie izquierdo al suelo.'] },
];

const lista = xs => `<ul>${xs.map(x => `<li>${x}</li>`).join('')}</ul>`;
const ficha = (m, impreso) => {
  const mas = `<p><strong>Medidas</strong></p>${lista(m.medidas)}<p><strong>Cómo hacerla</strong></p>${lista(m.consejos)}`;
  return `<section class="tarjeta maniobra">
    <h3><span class="maniobra-letra" aria-hidden="true">${m.id}</span>${m.nombre}</h3>
    ${DIBUJOS[m.id]}
    <p>${m.que}</p><p>${m.mal}</p>
    ${impreso ? mas : `<details><summary>Medidas y consejos</summary>${mas}</details>`}
  </section>`;
};
const grupo = (ids, impreso) => ids.map(id => ficha(MANIOBRAS.find(m => m.id === id), impreso)).join('');

// Todo el circuito. impreso: con las medidas y los consejos a la vista
export const circuitoHtml = (impreso = false) => `
  <div class="aviso-caja">Son seis maniobras y hay que hacerlas todas. Los consejos son una guía: quien te enseña a hacerlas es la autoescuela, en la pista.</div>
  <section class="tarjeta contenido-tema">
    <h3 style="border:0;padding:0;margin-top:0">Antes de empezar</h3>
    <ol><li><strong>Casco y ropa</strong> puestos y bien ajustados.</li>
      <li><strong>Comprobaciones</strong> al azar: neumáticos, frenos, dirección, interruptor de parada, cadena, aceite, faros, reflectantes, intermitentes y claxon.</li>
      <li><strong>Quitas el soporte</strong> y empujas la moto, sin motor y andando a su lado, sin perder el equilibrio.</li>
      <li><strong>Arrancas</strong> y te preparas.</li></ol>
    <p>Al acabar, dejas la moto aparcada sobre su soporte y con el motor parado.</p>
  </section>
  <p class="titulo-grupo">A poca velocidad: A, B y E</p>
  ${grupo('ABE'.split(''), impreso)}
  <p class="titulo-grupo">Más rápido: C, D y F</p>
  <section class="tarjeta maniobra"><h3>El recorrido entero</h3>${RECORRIDO}
    <p>Las tres van <strong>seguidas</strong> y tienes <strong>25 segundos como máximo</strong> para hacerlas. Acabas al lado de donde sales.</p></section>
  ${grupo('CDF'.split(''), impreso)}
  <section class="tarjeta contenido-tema">
    <h3 style="border:0;padding:0;margin-top:0">Las faltas</h3>
    <ul><li><strong>Eliminatoria</strong>: no dominas la moto y la maniobra no sale.</li>
      <li><strong>Deficiente</strong>: la haces, pero manejando los mandos claramente mal.</li>
      <li><strong>Leve</strong>: un fallo menor con los mandos o en la maniobra.</li></ul>
    <p>Es <strong>no apto</strong> con <strong>1 eliminatoria</strong>, con <strong>2 deficientes</strong>, con <strong>1 deficiente y 2 leves</strong> o con <strong>4 leves</strong>.</p>
    <div class="aviso-caja"><strong>Por confirmar con la autoescuela</strong>: qué falta es cada fallo concreto. Lo decide la DGT, y su web estaba en mantenimiento al escribir esto. Pregunta sobre todo por tocar un poste, poner un pie en el suelo y pisar la línea de parada.</div>
    <p class="peq">Medidas y calificación: <a href="https://www.boe.es/buscar/act.php?id=BOE-A-2009-9481" target="_blank" rel="noopener">Reglamento General de Conductores</a>, anexos V.B.3 y VI.C. Revisado el 30/12/2026.</p>
  </section>`;
