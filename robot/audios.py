"""Lleva la cuenta de los temas grabados para escucharlos. Lo usa GitHub (.github/workflows/voz.yml); solo necesita Python.

  python robot/audios.py faltan <grabados> [temas]      Qué temas hay que grabar: los nuevos, los que ya no dicen lo mismo y los que se pidan
  python robot/audios.py guarda <recién> <grabados>     Pone los recién grabados con los demás y rehace el índice que lee la app"""
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

from voz import guion

LEEME = """# Los temas, para escucharlos

Los graba `robot/graba.py` a partir del texto de cada tema y se publican junto a la app. Esta rama se rehace sola: no hay que tocarla.

Voz generada por ordenador, no es la de ninguna persona. Hecha con Supertonic 3, de Supertone (licencia OpenRAIL-M):
https://huggingface.co/Supertone/supertonic-3
"""


def huella(n):
    """Cambia cuando cambia algo de lo que se lee en ese tema"""
    return hashlib.sha256('\n'.join(p['texto'] for p in guion(n)).encode()).hexdigest()[:10]


def indice(carpeta):
    f = Path(carpeta) / 'indice.json'
    return json.loads(f.read_text(encoding='utf-8')) if f.exists() else {}


def faltan(grabados, pedidos=''):
    hay = indice(grabados)
    pedidos = {int(x) for x in re.findall(r'\d+', pedidos)}
    return [n for n in range(1, 41) if n in pedidos or hay.get(str(n), {}).get('huella') != huella(n) or not (Path(grabados) / hay[str(n)]['archivo']).exists()]


def guarda(recien, grabados):
    recien, grabados = Path(recien), Path(grabados)
    hay = indice(grabados)
    for f in sorted(recien.rglob('tema-*.json')):
        d, mp3 = json.loads(f.read_text(encoding='utf-8')), f.with_suffix('.mp3')
        shutil.copyfile(mp3, grabados / mp3.name)
        hay[str(d['tema'])] = {'archivo': mp3.name, 'huella': d['huella'], 'segundos': round(d['segundos']), 'bytes': mp3.stat().st_size,
                               'apartados': [[round(a['t'], 1), a['titulo']] for a in d['apartados']]}
    hay = dict(sorted(hay.items(), key=lambda x: int(x[0])))
    (grabados / 'indice.json').write_text(json.dumps(hay, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (grabados / 'LEEME.md').write_text(LEEME, encoding='utf-8')
    suyos = {d['archivo'] for d in hay.values()} | {'indice.json', 'LEEME.md'}
    for f in grabados.iterdir():  # lo que ya no sale en el índice
        if f.is_file() and f.name not in suyos:
            f.unlink()
    return hay


if __name__ == '__main__':
    orden, *resto = sys.argv[1:]
    if orden == 'faltan':
        print(json.dumps(faltan(*resto)))
    else:
        hay = guarda(*resto)
        print(f"{len(hay)} temas grabados: {sum(d['segundos'] for d in hay.values()) / 3600:.1f} horas y {sum(d['bytes'] for d in hay.values()) / 1e6:.0f} MB")
