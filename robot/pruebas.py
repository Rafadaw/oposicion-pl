"""Pruebas de las reglas del buscador, con textos reales de los boletines. No usan internet.   python robot/pruebas.py"""
import datetime as dt
import sys

import novedades as N

fallos = 0


def igual(que, sale, debe):
    global fallos
    if sale != debe:
        fallos += 1
        print(f'MAL  {que}\n     sale: {sale}\n     debe: {debe}')


# ---------- Números y fechas ----------
for t, n in (('siete', 7), ('veintiuna', 21), ('treinta y dos', 32), ('ciento cuatro', 104), ('100', 100), ('policía', None), ('y', None)):
    igual(f'número «{t}»', N.numero(t), n)
for t, f in (('18 de diciembre de 2026', '2026-12-18'), ('de 23 diciembre 2026', '2026-12-23'), ('núm. 247 de 29-12-2026', '2026-12-29'), ('22.10.2026', '2026-10-22'), ('31/02/2026', None), ('sin fecha', None)):
    igual(f'fecha «{t}»', N.fecha_de(t), f)

# ---------- Plazos: comprobados a mano con el calendario ----------
igual('València: BOE 09/11/2026 + 20 hábiles (lo dice la ficha oficial)', N.fin_plazo('2026-11-09', 20), '2026-12-07')
igual('Peníscola: BOE 16/12/2026 + 10 hábiles', N.fin_plazo('2026-12-16', 10), '2026-12-31')
igual('Borriana: BOE 03/11/2026 + 10 hábiles', N.fin_plazo('2026-11-03', 10), '2026-11-17')
igual("L'Alcora: BOE en sábado 07/11/2026 + 10 hábiles", N.fin_plazo('2026-11-07', 10), '2026-11-20')
igual('Nàquera: BOE 10/09/2026 + 20 hábiles', N.fin_plazo('2026-09-10', 20), '2026-10-08')
igual("L'Eliana: BOE 18/12/2026 + 10 hábiles (Navidad, Año Nuevo)", N.fin_plazo('2026-12-18', 10), '2027-01-05')
igual('naturales que acaban en domingo pasan al lunes', N.fin_plazo('2026-11-07', 15, True), '2026-11-23')
igual('Viernes Santo de 2027', N.es_habil(dt.date(2027, 3, 26)), False)
igual('Viernes Santo de 2026', N.es_habil(dt.date(2026, 4, 3)), False)

for t, r in (
    ('El plazo de presentación de solicitudes será de diez días hábiles a contar desde el siguiente al de la publicación de esta resolución en el «Boletín Oficial del Estado».', (10, False, 'BOE')),
    ('El plazo de presentación de solicitudes será de 10 días hábiles a contar desde el día siguiente al de la publicación del presente anuncio en el Boletín Oficial de la Provincia de Valencia.', (10, False, 'BOP')),
    ('El plazo de presentación de instancias es de veinte (20) días naturales, contados desde el siguiente al de la publicación en el BOE.', (20, True, 'BOE')),
    ('El plazo para la presentación de instancias será de quince días hábiles desde el siguiente a su publicación en el tablón de anuncios.', (15, False, 'el tablón')),
    ('Las solicitudes se presentarán en el Registro en el plazo de veinte días hábiles a partir del siguiente al de publicación de la convocatoria en el Boletín Oficial del Estado', (20, False, 'BOE')),
    ('se abre el plazo de presentación de solicitudes, que será de diez días hábiles a contar desde el día siguiente a la publicación de este anuncio en el Boletín Oficial de la Provincia.', (10, False, 'BOP')),
    ('los interesados podrán formalizar solicitud en el plazo de 10 días a partir de la presente publicación. El texto íntegro…', (10, False, None)),
    ("El termini de presentació de sol·licituds serà de deu dies hàbils a comptar de l'endemà de la publicació de l'anunci en el Butlletí Oficial de la Província.", (10, False, 'BOP')),
    ('Las personas cuya solicitud no reúna los requisitos dispondrán de un plazo de 10 días hábiles para la subsanación de defectos.', None),
    ('El plazo de resolución será de tres meses.', None),
):
    p = N.leer_plazo(t)
    igual(f'plazo «{t[:60]}…»', p and (p['dias'], p['naturales'], p['desde']), r)

# ---------- Municipios ----------
for t, m in (("Ayuntamiento de Eliana, l'", {'eliana'}), ("Ajuntament de l’Eliana", {'eliana'}), ('Ayuntamiento del Genovés', {'genoves'}), ('Ayuntamiento de El Genovés', {'genoves'}),
             ('Ayuntamiento del Real de Gandia', {'real de gandia'}), ('Ayuntamiento de la Pobla de Farnals', {'pobla de farnals'}), ('Pobla de Farnals, la', {'pobla de farnals'}),
             ('Ajuntament de València', {'valencia'}), ('Ayuntamiento de Valencia', {'valencia'}), ("AJUNTAMENT D'ONDA", {'onda'}), ('Ayuntamiento de Peñíscola/Peníscola', {'peniscola'}),
             ("Ajuntament d'Oriola / Ayuntamiento de Orihuela", {'orihuela'}), ('Ajuntament de Borriana', {'burriana'}), ('Ayuntamiento de Burriana/Borriana', {'burriana'}),
             ('Ayuntamiento Alquerías del Niño Perdido', {'alquerias del nino perdido'}), ('Ayuntamiento de Benicàssim, Ajuntament de Benicàssim/ Benicasim', {'benicasim'}),
             ("Ayuntamiento de l'Alcúdia de Crespins", {'alcudia de crespins'}), ('Ayuntamiento de Campello, el', {'campello'}), ('Ajuntament de Nàquera', {'naquera'}), ('Ayuntamiento de Náquera', {'naquera'})):
    igual(f'municipio «{t}»', N.municipio(t), m)
for t, m in (("Ayuntamiento de Eliana, l'", "Ayuntamiento de L'Eliana"), ("AJUNTAMENT D'ONDA", "Ajuntament d'Onda"), ("AJUNTAMENT DE LA VALL D'UIXÓ", "Ajuntament de la Vall d'Uixó"), ('Ayuntamiento de Torrent', 'Ayuntamiento de Torrent')):
    igual(f'nombre «{t}»', N.nombre_bonito(t), m)
for t, r in (("Resolución de 11 de diciembre de 2026, del Ayuntamiento de L'Eliana (Valencia/València), referente a la convocatoria para proveer varias plazas.", ("Ayuntamiento de L'Eliana", 'Valencia')),
             ('Resolución de 3 de noviembre de 2026, del Ayuntamiento de Valencia, referente a la convocatoria para proveer varias plazas.', ('Ayuntamiento de Valencia', 'Valencia')),
             ('Resolución de 3 de noviembre de 2026, del Ayuntamiento de Valencia de Alcántara (Cáceres), referente a la convocatoria para proveer una plaza.', None),
             ('Resolución de 3 de noviembre de 2026, del Ayuntamiento de Madrid, referente a la convocatoria para proveer una plaza.', None)):
    igual(f'BOE «{t[34:80]}…»', N.ayuntamiento_boe(t), r)

# ---------- Qué dice cada título ----------
A = 'Anuncio del Ayuntamiento de X sobre '
for t, r in (
    (A + 'la rectificación de las bases de la convocatoria para proveer en propiedad 100 plazas de agente de la Policía Local.', ('correccion', 100, False)),
    (A + 'la aprobación de las bases y la convocatoria para cubrir dos plazas de auxiliar de la Policía Local por los sistemas de concurso-oposición de acceso libre y turno de movilidad.', ('bases', 2, False)),
    (A + 'la aprobación de la relación provisional de personas admitidas y excluidas para la convocatoria de seis plazas de agente de la Policía Local, tres por turno libre y tres por movilidad.', ('lista', 6, False)),
    (A + 'la aprobación definitiva de la relación de personas admitidas y excluidas, composición del órgano técnico de selección y fecha del primer ejercicio para la convocatoria de seis plazas de agente de la Policía Local', ('lista', 6, True)),
    (A + 'la convocatoria de la primera prueba del turno libre del proceso selectivo para la provisión de 12 agentes de la Policía Local (7 por turno libre y 5 por turno movilidad).', ('examen', 12, False)),
    (A + 'la fecha de inicio de la fase de oposición, las pruebas de aptitud física del procedimiento por el turno libre del proceso de selección para cubrir en propiedad 14 plazas de agente de la Policía Local.', ('examen', 14, True)),
    (A + 'la segunda modificación del nombramiento del órgano técnico de selección del proceso selectivo de personal funcionario de carrera, administración especial, agente de la Policía Local, mediante el sistema de oposición por turno libre', ('tribunal', None, False)),
    (A + 'el nombramiento de funcionarios en prácticas como agentes de la Policía Local, subgrupo C1, de la convocatoria 2025.', ('nombramiento', None, False)),
    (A + 'la aprobación de la convocatoria y las bases reguladoras de la bolsa de trabajo temporal para cubrir puestos de agentes de la Policía Local, mediante su nombramiento como personal funcionario interino', ('bases', None, False)),
    (A + 'la aprobación de las bases de la convocatoria de una bolsa de trabajo de Policía Local.', ('bases', None, False)),
    (A + 'la aprobación de las bases del proceso para la constitución de bolsa de agente de la Policía Local en comisión de servicios.', None),
    (A + 'la aprobación del convenio de colaboración con el Ayuntamiento de Onda para la cesión de uso de su bolsa de agentes de la Policía Local.', None),
    (A + 'la aprobación de las bases de la convocatoria para la cobertura de dos plazas de oficial de la Policía Local en propiedad, por promoción interna.', None),
    (A + 'la aprobación de las bases de la convocatoria para la provisión del puesto número 118F, agente de la Policía Local - VioGén, a través del sistema de concurso.', None),
    (A + 'la aprobación definitiva del Reglamento de Condecoraciones de la Policía Local.', None),
    (A + 'el nombramiento como funcionarios de carrera, categoría agente de la Policía Local, por movilidad.', None),
    (A + 'la acumulación de plazas al proceso selectivo de 13 plazas de agentes de Policía Local, por turno libre, oposición libre.', ('correccion', 13, False)),
    # Castellón: títulos muy cortos, y algunos en valenciano
    ('LISTADO DEFINITIVO ADMITIDOS/AS Y EXCLUIDOS PROCESO SELECTIVO POLICIA LOCAL, DESIGNACIÓN ÓRGANO TÉCNICO DE SELECCIÓN Y FECHA 1er EJERCICIO', ('lista', None, True)),
    ('Edicte modificació bases agent policia local', ('correccion', None, False)),
    ('Anuncio realización prueba psicotécnica de Agente de la Policía Local.', ('examen', None, True)),
    ("Anunci de l'Ajuntament de X sobre l'aprovació de les bases i la convocatòria per a proveir quatre places d'agent de la Policia Local, torn lliure", ('bases', 4, False)),
    ('Edicto listas admitidos y excluidos agente de policía por turno de movilidad', None),
    ('Bases proceso de selección de un oficial de policía por promoción interna', None),
    ('ANUNCIO de la convocatoria para proveer en propiedad una plaza de la escala básica de policía local.', ('bases', 1, False)),
    ('ANUNCIO de la convocatoria para la provisión en propiedad, como personal funcionario de carrera, mediante el sistema de oposición libre, de una plaza de agente de la Policía Local.', ('bases', 1, False)),
    ('ANUNCIO del nombramiento y la toma de posesión como funcionarios de carrera, agentes de la Policía Local.', ('nombramiento', None, False)),
    # Traslados internos: no son para entrar
    (A + 'la aprobación de las bases de la convocatoria del concurso 36 para agentes de la Policía Local.', None),
    (A + 'las bases de la convocatoria para la provisión, por concurso ordinario, de los puestos de trabajo de encargado/a de operarios y agente de la Policía Local (POL-33).', None),
    (A + 'las bases de la convocatoria del proceso para la constitución de una bolsa de trabajo de plazas vacantes de agente de la Policía Local, para cobertura interina.', ('bases', None, False)),
):
    d = N.leer_titulo(t)
    igual(f'título «{t[len(A):][:90]}…»', d and (d['clase'], d['n'], d['examen']), r)
igual('bolsa de Oliva', N.leer_titulo(A + 'las bases de la bolsa de trabajo temporal para cubrir puestos de agentes de la Policía Local')['solo_bolsa'], True)
igual('plaza con bolsa', N.leer_titulo(A + 'las bases para proveer una plaza de agente de la Policía Local, por oposición libre, y creación de una bolsa de trabajo.')['solo_bolsa'], False)
igual('turnos', N.turnos_de('once plazas de agente (6 por el turno libre y 5 por movilidad)'), {'libre': 6, 'mov': 5})
igual('turnos 2', N.turnos_de('cuatro plazas por el turno libre por el sistema de oposición y tres plazas por el turno de movilidad'), {'libre': 4, 'mov': 3})

# ---------- Normas de acceso de las webs ----------
R = N.leer_robots('User-agent: ClaudeBot\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /cerca\nDisallow: /*/cerca\nDisallow: /*p_l_back_url=\nDisallow: /-/\nAllow: /-/content/\nDisallow: /uno.php$\n')
for ruta, r in (('/es/cercador-ocupacio-publica?x=1', False), ('/cerca?q=a', False), ('/es/web/ivaspe/actualidad', True), ('/-/otra', False), ('/-/content/noticia', True), ('/uno.php', False), ('/uno.php?a=1', True), ('/', True)):
    igual(f'robots {ruta}', N.permite(R, ruta), r)

PUIG = ('cuatro plazas de agente de la policía local, 2 de ellas por turno libre y 2 por turno de movilidad; mediante el procedimiento selectivo de oposición para el turno libre y concurso para el turno '
        'de movilidad; publicadas en el BOP. Se acuerda la acumulación, quedando el proceso selectivo tras esta ampliación en 6 plazas de agentes para el turno libre, y 3 plazas de agente para el turno de movilidad. Quinto. Publicidad.')
a = {'clase': 'correccion', 'n': 4, 'bolsa': False, 'sistema': None}
N.ampliar(a, PUIG)
igual('ampliación en el texto', (a['libre'], a['mov'], a['n'], a['sistema']), (6, 3, 9, 'oposición'))
igual('sistema de cada turno, uno detrás de otro', N.sistema_de('dos plazas serán provistas por el turno libre y una plaza se reserva a movilidad, y el procedimiento de selección es el de oposición para las plazas ofertadas por turno libre y el de concurso para la plaza reservada a movilidad.'), 'oposición')
igual('sistema del turno libre, el segundo', N.sistema_de('una por turno de movilidad y sistema selectivo de concurso y la otra por turno libre mediante el sistema selectivo de oposición libre'), 'oposición')
igual('solo el sistema de la movilidad', N.sistema_de('una plaza por turno libre y otra mediante concurso de méritos por movilidad'), None)

T = 'Anuncio del Ayuntamiento de Torrent sobre '
d = N.leer_a_secas(T + 'la adicción de 15 plazas de agente incluidas en la oferta de empleo público de 2026, en la convocatoria de 12 plazas de agente correspondientes a las ofertas de 2024 y 2025, con un total de 27 plazas, 18 por turno libre y nueve por turno de movilidad.')
igual('ampliación sin decir «policía»', (d['clase'], d['n'], d['libre'], d['mov'], d['dudoso']), ('correccion', 27, 18, 9, True))
igual('lista sin decir «policía»', N.leer_a_secas(T + 'la aprobación inicial de la relación de personas admitidas y excluidas para la convocatoria de 27 plazas de agente, oferta de empleo público de 2024, 2025 y 2026.')['clase'], 'lista')
for t in ('las bases para una plaza de agente de igualdad', 'la convocatoria de dos plazas de agente de empleo y desarrollo local', 'la lista de admitidos de 4 plazas de agente notificador', 'las bases de 3 plazas de agente de la Policía Local'):
    igual(f'otros agentes: {t}', N.leer_a_secas(T + t), None)

for t, r in (('dos mediante el sistema de concurso para el turno de movilidad y otras dos mediante el sistema de oposición para el turno libre', 'oposición'),
             ('cuatro por turno libre, por el sistema de oposición libre y 3 por movilidad, por el sistema de concurso', 'oposición'), ('tres plazas por turno libre y tres por movilidad, mediante concurso', None),
             ('tres plazas por turno de movilidad, mediante concurso, y tres por turno libre, mediante oposición', 'oposición'), ('dos por oposición, turno libre, y una por concurso, movilidad', 'oposición'),
             ('una plaza por estabilización, mediante concurso, turno libre', 'concurso'), ('por concurso-oposición, turno libre', 'concurso-oposición')):
    igual(f'sistema: {t[:50]}', N.sistema_de(t), r)

for t, r in (('las bases de la convocatoria del proceso para la constitución de una bolsa de trabajo de plazas vacantes de agente de la Policía Local, para cobertura interina.', True),
             ('las bases de la convocatoria para cubrir una plaza de agente de la Policía Local, turno libre, y constitución de una bolsa de trabajo.', False)):
    igual(f'solo bolsa: {t[:60]}', N.leer_titulo(A + t)['solo_bolsa'], r)

# ---------- Leyes ----------
igual('ley que se modifica', N.importa('SE MODIFICA', 'el art. 5'), True)
igual('desarrollo de una ley', N.importa('SE DICTA DE CONFORMIDAD', 'sobre bases'), False)
igual('recurso con suspensión', N.importa('Recurso', '7784/2026 promovido contra … (Ref. BOE-A-2026-1), con suspensión de su vigencia'), True)
igual('recurso sin suspensión', N.importa('Recurso', '7784/2026 promovido contra los arts. 3 y 4'), False)
for rel, nota, r in (
    ('Recurso', '7784/2026, planteado en relación con el art. 33.2.b), en la redacción dada por el art. 184 de la Ley 5/2026, de 31 de julio, con suspensión, desde el 23 de diciembre de 2026, de vigencia y aplicación de los preceptos impugnados',
     'Afecta al art. 33.2.b). El cambio que hizo la Ley 5/2026 queda sin aplicar mientras el Tribunal Constitucional resuelve el recurso 7784/2026.'),
    ('Recurso', '7784/2026, planteado en relación con los arts. 32.1.j), 33.1 y 51.35, en la redacción dada por el art. 191.1, 2 y 3 de la Ley 5/2026, de 31 de julio, con suspensión, desde el 23 de diciembre de 2026, de vigencia',
     'Afecta a los arts. 32.1.j), 33.1 y 51.35. El cambio que hizo la Ley 5/2026 queda sin aplicar mientras el Tribunal Constitucional resuelve el recurso 7784/2026.'),
    ('Recurso', '12/2026, planteado en relación con la disposición adicional 3, con suspensión, desde el 1 de enero, de vigencia', 'Afecta a la disposición adicional 3. Queda sin aplicar mientras el Tribunal Constitucional resuelve el recurso 12/2026.'),
    ('SE MODIFICA', 'los arts. 13, 105 y 544 bis, por Ley Orgánica 1/2026, de 8 de abril', 'Se modifican los arts. 13, 105 y 544 bis, por Ley Orgánica 1/2026, de 8 de abril.'),
    ('SE MODIFICA', 'el art. 54, por Ley 3/2026, de 29 de junio', 'Se modifica el art. 54, por Ley 3/2026, de 29 de junio.'),
    ('SE MODIFICA', ', SE AÑADE y SE SUPRIME determinados preceptos, por Ley 5/2026, de 31 de julio', 'Cambian varios artículos, por Ley 5/2026, de 31 de julio.'),
    ('SE MODIFICA', ', con efectos desde el 1 de octubre de 2026, el anexo XII, por Real Decreto 518/2026, de 24 de junio', 'Se modifica, con efectos desde el 1 de octubre de 2026, el anexo XII, por Real Decreto 518/2026, de 24 de junio.'),
):
    igual(f'texto de la ley: {nota[:40]}', N.texto_ley({'rel': rel, 'texto': nota}), r)

# ---------- La ficha de la oposición ----------
FICHA = '''<th>Nombre:</th><td>100 plazas Agente Policía Local</td> BOP: <b>23-10-2026</b> Instancias: <b>10-11-2026 a 07-12-2026</b> Total: <b>100</b> <th>Ficheros adjuntos</th>
<a href="/documents/20142/1/lista%20provisional.pdf/e0d4fabb-4636-b213-fac2-015667c0ac67">Lista provisional.pdf</a><h2>Anuncios</h2><a href="/documents/d/guest/criterios">BOP N.º 233. Criterios (pdf 161 kb).</a>
<a href="/documents/d/guest/cita">Providencia relativa a emplazamiento de recurso</a> Lugar de presentación <a href="/documents/20142/2/otra.pdf">Otra</a>'''
fich, campos = N.leer_ficha(FICHA)
igual('documentos de la ficha', [(f['titulo'].strip(' .'), f['general']) for f in fich.values()], [('Lista provisional', False), ('BOP N.º 233. Criterios', True)])
igual('datos de la ficha', campos, {'BOP': '23-10-2026', 'Instancias': '10-11-2026 a 07-12-2026', 'Plazas': '100'})


# ---------- Juntar anuncios en convocatorias ----------
def ev(clave, clase, fecha, fuente='BOP Valencia', org='Ayuntamiento de Prueba', **k):
    return {'clave': clave, 'org': org, 'prov': 'Valencia', 'tipo': 'oposicion', 'clase': clase, 'fecha': fecha, 'fuente': fuente, 'boletin': f'{fuente} {fecha}', 'enlace': 'https://x', 'puesto': 'agente',
            'titulo': 't', 'libre': None, 'mov': None, 'total': None, 'sistema': None, 'estabilizacion': False, 'plazo': None, 'bop': None, 'bolsa': False, 'examen': False, **k}


HOY = dt.date(2026, 12, 30)
plazo10 = {'dias': 10, 'naturales': False, 'desde': 'BOE'}
est = {}
evs = [ev('a', 'bases', '2026-09-01', total=10, bop={'prov': 'Valencia', 'num': 1, 'fecha': '2026-09-01'}), ev('b', 'bases', '2026-10-05', 'DOGV', total=10),
       ev('c', 'plazo', '2026-12-18', 'BOE', libre=7, mov=3, total=10, plazo=plazo10, bop={'prov': 'Valencia', 'num': 1, 'fecha': '2026-09-01'}),
       ev('d', 'lista', '2026-11-02', total=4), ev('e', 'nombramiento', '2026-12-01'), ev('f', 'bases', '2026-12-20', tipo='bolsa', plazo={**plazo10, 'desde': 'BOP'})]
ps = N.juntar_procesos(evs, est, [{'id': 'opo-prueba', 'tipo': 'oposicion', 'organismo': 'Ajuntament de Prueba', 'fechas': {'bases': '2026-09-01'}}], HOY)
igual('un anuncio dudoso no crea una convocatoria', len(N.juntar_procesos([ev('q', 'lista', '2026-12-10', total=27, dudoso=True)], {}, [], HOY)), 0)
amplia = N.juntar_procesos(evs[:3] + [ev('m', 'correccion', '2026-12-22', libre=18, mov=9, total=27, dudoso=True)], {}, [], HOY)
igual('la ampliación cambia las plazas', [(c['plazas'], c['movilidad'], len(c['hitos'])) for c in (N.convocatoria(p, HOY) for p in amplia)], [(18, 9, 4)])
igual('procesos', sorted(''.join(e['clave'] for e in p['eventos']) for p in ps), ['abc', 'd', 'f'])
abc = next(p for p in ps if p['eventos'][0]['clave'] == 'a')
c = N.convocatoria(abc, HOY)
igual('la convocatoria resultante', (abc['ficha'], c['plazas'], c['movilidad'], c['fechas']['bases'], c['fechas']['inscripcionDesde'], c['fechas']['inscripcionHasta']), ('opo-prueba', 7, 3, '2026-09-01', '2026-12-19', '2027-01-05'))
antes = {p['id'] for p in ps}
ps2 = N.juntar_procesos(evs + [ev('z', 'bases', '2026-08-01', 'BOP Valencia', total=10)], est, [], HOY)
igual('los identificadores no cambian al llegar más anuncios', antes <= {p['id'] for p in ps2}, True)

print('Todo bien' if not fallos else f'{fallos} fallos')
sys.exit(bool(fallos))
