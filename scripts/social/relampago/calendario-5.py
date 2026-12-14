# Arma data/social/semanas-15-01.json: lo que se publica del 15/1 al 31/1/2027 en Metricool
# (blogId 7586957, America/Buenos_Aires). Mismo esquema que calendario-4.py (todo video de 8 s).
#  - Plus Fundador cierra el 15/1: ese día el llamado dice «último día»; desde el 16/1 el llamado es la
#    prueba gratis de 7 días sin tarjeta (10 crípticos extra por día y racha protegida).
#  - Relámpago r57–r73 (serie-5.json): gancho A en palabras ocultas, B inversión, C quitar letra, D anagrama.
#  - Cada reel de Instagram se duplica como reel de prueba (TRIAL_REEL) a la misma hora (pedido de juan, 14/12).
#  - Nivel Plus p17–p22 (plus-serie-6.json); cada pieza trae su campaña (fundador, prueba o racha).
import json, sys
SHA = sys.argv[1]
RAW = f'https://raw.githubusercontent.com/juanielias12345/criptico/{SHA}/public'
TZ = 'America/Buenos_Aires'
D = 'scripts/social/relampago/'
days = json.load(open(D + 'dias-extra-3.json'))['days']
serie = json.load(open(D + 'serie-5.json'))
plus = json.load(open(D + 'plus-serie-6.json'))
posts = []
TAGS = '#críptico #acertijos #juegosdepalabras #juegosmentales'
PLUS_FUNDADOR = '💎 Hoy es el último día de Plus Fundador: un solo pago y Plus para siempre. O probalo 7 días gratis: playcripticos.com/es/plus'
PLUS_PRUEBA = '💎 Probá Plus 7 días gratis, sin tarjeta: 10 crípticos extra por día, jugás sin límite y tu racha queda protegida. playcripticos.com/es/plus'
plus_line = lambda date: PLUS_FUNDADOR if date == '2027-01-15' else PLUS_PRUEBA
url = lambda src, camp: f'https://playcripticos.com/es/plus?utm_source={src}&utm_medium=social&utm_campaign={camp}'

def add(key, date, time, net, kind, text, media, alt, title=None, own=False):
    info = {'autoPublish': True, 'draft': False, 'descendants': [], 'firstCommentText': '', 'hasNotReadNotes': False,
            'media': media, 'mediaAltText': [alt] * len(media), 'providers': [{'network': net}],
            'publicationDate': {'dateTime': f'{date}T{time}:00', 'timezone': TZ}, 'shortener': False,
            'smartLinkData': {'ids': []}, 'text': '' if kind == 'STORY' else text}
    if net == 'instagram': info['instagramData'] = {'type': kind, 'showReelOnFeed': True, 'isAiGenerated': False}
    if net == 'facebook': info['facebookData'] = {'type': kind, **({'title': title} if kind == 'REEL' else {})}
    if net == 'tiktok': info['tiktokData'] = {'privacyOption': 'PUBLIC_TO_EVERYONE', 'title': title or text[:80], 'disableComment': False,
            'disableDuet': False, 'disableStitch': False, 'autoAddMusic': False, 'commercialContentOwnBrand': own,
            'commercialContentThirdParty': False, 'isAigc': False}
    if net == 'youtube': info['youtubeData'] = {'title': title, 'type': 'short', 'privacy': 'public', 'madeForKids': False,
            'category': 'EDUCATION', 'isAiGeneratedContent': False, 'tags': ['críptico', 'juegos de palabras', 'acertijos', 'crucigrama']}
    posts.append({'key': key, 'date': date, 'time': time, 'network': net, 'kind': kind, 'info': info})
    if net == 'instagram' and kind == 'REEL':   # juan 14/12: cada reel del feed sale también como reel de prueba, a la misma hora
        t = json.loads(json.dumps(info)); t['instagramData'] = {'type': 'TRIAL_REEL', 'isAiGenerated': False}
        posts.append({'key': key + '-prueba', 'date': date, 'time': time, 'network': net, 'kind': 'TRIAL_REEL', 'info': t})

HOOK = ['Críptico del día 🧩', 'Hoy toca este 🧩', 'El de hoy tiene una trampa linda 🧩', 'Para arrancar el día 🧩', 'Uno para el café 🧩', 'El críptico de hoy 🧩']
ASK = ['¿Lo sacás?', '¿Cuánto tardás?', '¿Lo ves?', '¿Te animás?', '¿Sale en un minuto?']
CTA = ['Jugá más en playcripticos.com', 'Hay uno nuevo cada día en playcripticos.com', '¿Te animás a otro? playcripticos.com']
FTAGS = ['#críptico #crucigrama #juegosdepalabras #acertijos #playcripticos', '#críptico #juegosdepalabras #wordle #español #playcripticos']

for d in days:
    n, date, c = d['n'], d['date'], d['clue']; i = n % 6; clue, answer = c['clue_text'], c['answer']
    steps = json.loads(c['explanation'])
    ig = f'{HOOK[i]}\n\n«{clue}»\n\n{ASK[i % 5]} Dejá tu respuesta en los comentarios, pero tapala con un spoiler: la solución sale a las 00:00 UTC en historias.\n\nPista: el número entre paréntesis es la cantidad de letras.\n\n{CTA[i % 3]} (enlace en la biografía).\n\n{plus_line(date)}\n\n{FTAGS[i % 2]}'
    fb = f'{HOOK[i]}\n\n«{clue}»\n\n{ASK[i % 5]} La solución sale a las 00:00 UTC. Jugá este y muchos más en https://playcripticos.com/es/diario\n\n#críptico #crucigrama #juegosdepalabras'
    alt = f'Imagen con el críptico del día: «{clue}». Fondo marfil y casilleros vacíos para la respuesta.'
    valt = f'Video de 8 segundos: el críptico del día «{clue}», cuenta regresiva y la solución {answer} explicada.'
    add(f'd{n}-ig', date, '09:00', 'instagram', 'POST', ig, [f'{RAW}/social/d{n}/criptico.png'], alt)
    add(f'd{n}-fb', date, '09:30', 'facebook', 'POST', fb, [f'{RAW}/social/d{n}/criptico.png'], alt)
    v = [f'{RAW}/social/d{n}/video8.mp4']
    add(f'd{n}-tt', date, '18:00', 'tiktok', 'VIDEO', f'Críptico del día: ¿lo sacás en 5 segundos? «{clue}» Comentá tu respuesta 👇 Uno nuevo cada día en playcripticos.com {TAGS}', v, valt, f'¿Lo sacás en 5 segundos? «{clue}»'[:90])
    body = f'{d["video_title"]} 🧩\n\n«{clue}» ¿Lo sacás en 5 segundos? {CTA[(i + 1) % 3]} #críptico #juegosdepalabras #acertijos'
    add(f'd{n}-igr', date, '21:00', 'instagram', 'REEL', body, v, valt)
    add(f'd{n}-yt', date, '21:00', 'youtube', 'SHORT', body.replace(' 🧩', ''), v, valt, f'¿Lo sacás en 5 segundos? «{clue}» #shorts'[:95])
    add(f'd{n}-st', date, '21:05', 'instagram', 'STORY', '', [f'{RAW}/social/d{n}/solucion.png'], f'Solución: {answer}. ' + ' '.join(steps))
    add(f'd{n}-fbr', date, '21:15', 'facebook', 'REEL', body.replace(' 🧩', ''), v, valt, 'Críptico del día en 5 segundos')
    if d.get('weekend'):
        a, b = [x['clue_text'] for x in d['weekend']]
        add(f'd{n}-finde', date, '12:00', 'instagram', 'POST', f'Dos para el finde 🧩\n\n1. «{a}»\n2. «{b}»\n\n¿Cuál te salió primero? Las soluciones, mañana en historias.\n\n{plus_line(date)}\n\n#críptico #crucigrama #acertijos #playcripticos',
            [f'{RAW}/social/d{n}/finde.png'], f'Dos crípticos para el fin de semana: «{a}» y «{b}».')
    if d.get('weekend_solutions'):
        add(f'd{n}-findesol', date, '12:00', 'instagram', 'STORY', '', [f'{RAW}/social/d{n}/finde-soluciones.png'],
            'Soluciones: ' + ' y '.join(x['answer'] for x in d['weekend_solutions']) + '.')

for r in serie:
    date = r['date']; m = [f"{RAW}/social/relampago/{r['id']}.mp4"]
    alt = f"Video de 8 segundos: el críptico «{r['clue_text']}», cuenta regresiva de 5 segundos, una ayuda y la solución {r['answer']} explicada."
    q, h = r['clue_text'], r['caption_hook']
    add(r['id'] + '-tt', date, '10:00', 'tiktok', 'VIDEO', f'{h} «{q}» {TAGS}', m, alt, f'{h} «{q}»'[:90])
    add(r['id'] + '-yt', date, '10:00', 'youtube', 'SHORT', f'{h} «{q}» Uno nuevo cada día, gratis, en https://playcripticos.com/es/diario\n\n#críptico #acertijos #shorts', m, alt,
        f'{h.rstrip(" 👀🤔👇⏱️")} «{q}» #shorts'[:95])
    add(r['id'] + '-ig', date, '12:30', 'instagram', 'REEL', f'{h}\n\n«{q}»\n\nUno nuevo cada día en playcripticos.com (enlace en la biografía).\n\n{TAGS} #playcripticos', m, alt)
    add(r['id'] + '-fb', date, '12:45', 'facebook', 'REEL', f'{h} «{q}» Jugá más: https://playcripticos.com/es/diario', m, alt, h.rstrip(' 👀🤔👇⏱️'))

for x in plus:
    date = x['date']; m = [f"{RAW}/social/plus/{x['id']}.mp4"]; alt = 'Video: críptico de nivel Plus con cuenta regresiva y solución.'; q = x['clue_text']
    camp = x['camp']
    cta = {'racha': 'Con Plus tu racha no se corta: si un día no jugás, se cubre sola. Probalo 7 días gratis, sin tarjeta.',
           'fundador': 'Hoy es el último día de Plus Fundador: un solo pago y Plus para siempre.',
           'prueba': 'En Plus tenés 10 así por día y jugás sin límite. Probalo 7 días gratis, sin tarjeta.'}[camp]
    add(x['id'] + '-ig', date, '16:00', 'instagram', 'REEL', f'Nivel Plus 💎 ¿Lo sacás en 5 segundos?\n\n«{q}»\n\nDejá tu respuesta en los comentarios 👇\n\n{cta} En playcripticos.com/es/plus (link en el perfil)\n\n#críptico #acertijos #juegosdepalabras #playcripticos', m, alt)
    add(x['id'] + '-fb', date, '16:00', 'facebook', 'REEL', f'Nivel Plus 💎 ¿Lo sacás en 5 segundos? «{q}» {cta} {url("facebook", camp)}', m, alt, 'Nivel Plus')
    add(x['id'] + '-tt', date, '16:00', 'tiktok', 'VIDEO', f'Nivel Plus 💎 ¿Lo sacás en 5 segundos? «{q}» Comentá tu respuesta 👇 {cta} playcripticos.com/es/plus #críptico #acertijos #juegosdepalabras', m, alt, 'Nivel Plus: ¿lo sacás en 5 segundos?', own=True)
    add(x['id'] + '-yt', date, '16:00', 'youtube', 'SHORT', f'«{q}» ¿Lo sacás en 5 segundos? {cta} {url("youtube", camp)} #críptico #acertijos #shorts', m, alt, 'Críptico nivel Plus: ¿lo sacás en 5 segundos? #shorts')

posts.sort(key=lambda p: (p['date'], p['time'], p['network']))
json.dump({'blogId': 7586957, 'timezone': TZ, 'posts': posts}, open('data/social/semanas-15-01.json', 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(posts), Counter(p['network'] for p in posts))
