"""Escucha lo grabado con un programa que pasa la voz a texto y lo compara con lo que había que leer.

  python robot/oido.py grabado/tema-20.mp3

graba.py lo usa frase a frase, para repetir las que no se entienden; suelto, repasa el MP3 ya terminado y enseña qué ha oído
distinto. Se equivoca por su cuenta en palabras raras. Lo usa GitHub; necesita faster-whisper e imageio-ffmpeg."""
import difflib
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

from voz import SIGLAS, decir, guion, ordinal

LETRAS = dict(zip('bcdfghjklmnñpqrstvxz', 'be ce de efe ge hache jota ka ele eme ene eñe pe cu erre ese te uve equis zeta'.split()))


def suena(t):
    """El texto más o menos como suena, sin espacios: así no cuentan las faltas de ortografía del programa que escucha"""
    t = re.sub(r'(?i)\b(cap[ií]tulo|t[ií]tulo|libro|(secci[oó]n)) (\d{1,2})\b', lambda m: f'{m[1]} {ordinal(int(m[3]), bool(m[2]))}', t)  # lo que oye como «capítulo primero» lo escribe a veces «capítulo 1»
    t = re.sub(r'(?i)\b(categoría) \1\b', r'\1', decir(t, set(SIGLAS)))  # «categoría O2»: decir ya le pone delante «categoría»
    t = ''.join(LETRAS.get(p, p) for p in re.sub(r'[^\w ]', ' ', t.lower()).split())
    t = re.sub(r'(?<!c)h', '', t.translate(str.maketrans('áéíóúü', 'aeiouu')))
    for de, a in (('gu(?=[ei])', 'g'), ('j', 'g'), ('ll', 'y'), ('qu|k', 'c'), ('v', 'b'), ('n(?=[pbm])', 'm'), ('y', 'i'), (r'(.)\1+', r'\1')):
        t = re.sub(de, a, t)
    return t


def fallos(textos, oido):
    """Cuántas letras se han oído distintas en cada texto, si se han leído uno detrás de otro"""
    a, de = '', []
    for i, t in enumerate(textos):
        s = suena(t)
        a += s
        de += [i] * len(s)
    b, n = suena(oido), [0] * len(textos)
    for que, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if que != 'equal':
            for k in range(i1, i2):
                n[de[k]] += 1
            n[de[min(i1, len(de) - 1)]] += max(0, (j2 - j1) - (i2 - i1))
    return n


def trozos(x, sr, tope=28, desde=12):
    """Parte un sonido largo por el silencio más hondo de cada medio minuto: el programa oye 30 segundos de una vez"""
    paso, sale = sr // 50, []
    while len(x) > tope * sr:
        y = np.abs(x[desde * sr:tope * sr]).astype(np.float64)
        fuerza = np.convolve(np.add.reduceat(y, np.arange(0, len(y), paso)), np.ones(16), 'valid')
        corte = desde * sr + (int(np.argmin(fuerza)) + 8) * paso
        sale.append(x[:corte])
        x = x[corte:]
    return [*sale, x]


def abre_oido():
    """Devuelve una función que pasa un sonido a texto: oye(entrada de ffmpeg, bytes si van por la entrada estándar)"""
    import imageio_ffmpeg
    from faster_whisper import WhisperModel
    oido = WhisperModel('small', device='cpu', compute_type='int8')

    def oye(entrada, datos=None):
        pcm = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-loglevel', 'error', *entrada, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'],
                             input=datos, capture_output=True, check=True).stdout
        return ' '.join(t.text.strip() for x in trozos(np.frombuffer(pcm, np.float32), 16000)
                        for t in oido.transcribe(x, language='es', beam_size=5, condition_on_previous_text=False,
                                                 hotwords='Lecrim, hábeas corpus, in fraganti, se fugue')[0])
    return oye


def main():
    oye = abre_oido()
    for f in map(Path, sys.argv[1:]):
        toca = ' '.join(p['texto'] for p in guion(int(re.search(r'tema-(\d+)', f.name)[1])))
        dicho = oye(['-i', str(f)])
        f.with_suffix('.oido.txt').write_text(dicho, encoding='utf-8')
        a, b = suena(toca), suena(dicho)
        comp = difflib.SequenceMatcher(None, a, b, autojunk=False)
        print(f'{f.name}: se entiende el {100 * sum(m.size for m in comp.get_matching_blocks()) / len(a):.1f} %')
        for que, i1, i2, j1, j2 in comp.get_opcodes():
            if que != 'equal' and max(i2 - i1, j2 - j1) > 1:
                print(f'  {a[max(0, i1 - 18):i1]}[{a[i1:i2]}]{a[i2:i2 + 10]}  ->  [{b[j1:j2]}]')


if __name__ == '__main__':
    main()
