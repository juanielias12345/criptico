# Arma data/social/semanas-18-12.json: lo que se publica del 18/12 al 31/12/2026 en
# Metricool (blogId 7586957, America/Buenos_Aires). Igual que calendario-2.py, con:
#  - Relámpago r29–r42 con 4 ganchos nuevos (serie-3.json, campo hook_id) para medir
#    cuál retiene más: A «Está escondido en la frase. ¿Lo ves?», B «La primera idea es
#    la equivocada», C «Si lo sacás, comentá “fácil”», D «Tenés 5 segundos. Ni uno más».
#  - 18–21/12 salen del plan de 60 días (días 56–59); 22–31/12 de dias-extra.json.
#  - Sin carruseles (el del 18/12 nombraba una región y el del 21/12 repetía GAFAS).
#  - Plus: la prueba de 7 días sin tarjeta en cada críptico de las 09:00 de Instagram,
#    y dos videos Nivel Plus (p11 21/12, p12 28/12) a las 16:00 en las 4 redes.
import json, sys
SHA = sys.argv[1]
RAW = f'https://raw.githubusercontent.com/juanielias12345/criptico/{SHA}/public'
TZ = 'America/Buenos_Aires'
plan = json.load(open('data/social/plan.json'))
extra = json.load(open('scripts/social/relampago/dias-extra.json'))['days']
serie = {r['date']: r for r in json.load(open('scripts/social/relampago/serie-3.json'))}
plus = {r['date']: r for r in json.load(open('scripts/social/relampago/plus-serie-3.json'))}
posts = []
TAGS = '#críptico #acertijos #juegosdepalabras #juegosmentales'
PLUS_LINE = '¿Querés más? Probá Plus 7 días gratis, sin tarjeta: playcripticos.com/es/plus'
PLUS_URL = 'https://playcripticos.com/es/plus?utm_source={}&utm_medium=social&utm_campaign=plus'

def add(key, date, time, net, kind, text, media, alt, title=None):
    info = {'autoPublish': True, 'draft': False, 'descendants': [], 'firstCommentText': '', 'hasNotReadNotes': False,
            'media': media, 'mediaAltText': [alt] * len(media), 'providers': [{'network': net}],
            'publicationDate': {'dateTime': f'{date}T{time}:00', 'timezone': TZ}, 'shortener': False,
            'smartLinkData': {'ids': []}, 'text': '' if kind == 'STORY' else text}
    if net == 'instagram': info['instagramData'] = {'type': kind, 'showReelOnFeed': True, 'isAiGenerated': False}
    if net == 'facebook': info['facebookData'] = {'type': kind, **({'title': title} if kind == 'REEL' else {})}
    if net == 'tiktok': info['tiktokData'] = {'privacyOption': 'PUBLIC_TO_EVERYONE', 'title': title or text[:80], 'disableComment': False,
            'disableDuet': False, 'disableStitch': False, 'autoAddMusic': False, 'commercialContentOwnBrand': False,
            'commercialContentThirdParty': False, 'isAigc': False}
    if net == 'youtube': info['youtubeData'] = {'title': title, 'type': 'short', 'privacy': 'public', 'madeForKids': False,
            'category': 'EDUCATION', 'isAiGeneratedContent': False, 'tags': ['críptico', 'juegos de palabras', 'acertijos', 'crucigrama']}
    posts.append({'key': key, 'date': date, 'time': time, 'network': net, 'kind': kind, 'info': info})

HOOK = ['Críptico del día 🧩', 'Hoy toca este 🧩', 'El de hoy tiene una trampa linda 🧩', 'Para arrancar el día 🧩', 'Uno para el café 🧩', 'El críptico de hoy 🧩']
ASK = ['¿Lo sacás?', '¿Cuánto tardás?', '¿Lo ves?', '¿Te animás?', '¿Sale en un minuto?']
CTA = ['Jugá más en playcripticos.com', 'Hay uno nuevo cada día en playcripticos.com', '¿Te animás a otro? playcripticos.com']
FTAGS = ['#críptico #crucigrama #juegosdepalabras #acertijos #playcripticos', '#críptico #juegosdepalabras #wordle #español #playcripticos']

def daily(date, n, clue, answer, steps, d, link, video_title, ig_clue=None, fb_clue=None, finde=None, finde_sol=None):
    i = n % 6
    ig = ig_clue or f'{HOOK[i]}\n\n«{clue}»\n\n{ASK[i % 5]} Dejá tu respuesta en los comentarios, pero tapala con un spoiler: la solución sale a las 00:00 UTC en historias.\n\nPista: el número entre paréntesis es la cantidad de letras.\n\n{CTA[i % 3]} (enlace en la biografía).\n\n{FTAGS[i % 2]}'
    ig = ig.replace('\n\n#', f'\n\n{PLUS_LINE}\n\n#', 1)
    fb = fb_clue or f'{HOOK[i]}\n\n«{clue}»\n\n{ASK[i % 5]} La solución sale a las 00:00 UTC. Jugá este y muchos más en {link}\n\n#críptico #crucigrama #juegosdepalabras'
    alt = f'Imagen con el críptico del día: «{clue}». Fondo marfil y casilleros vacíos para la respuesta.'
    valt = f'Video: el críptico «{clue}», una cuenta regresiva y la solución {answer} explicada.'
    salt = f'Solución: {answer}. ' + ' '.join(steps)
    add(f'd{n}-ig', date, '09:00', 'instagram', 'POST', ig, [f'{RAW}/social/d{n}/criptico.png'], alt)
    add(f'd{n}-fb', date, '09:30', 'facebook', 'POST', fb, [f'{RAW}/social/d{n}/criptico.png'], alt)
    v = [f'{RAW}/social/d{n}/video.mp4']
    add(f'd{n}-tt', date, '18:00', 'tiktok', 'VIDEO', f'¿Lo sacás? Escribí tu respuesta en los comentarios 👇 «{clue}» La solución, al final del video. Hay uno nuevo cada día en playcripticos.com {TAGS}', v, valt, f'¿Lo sacás? «{clue}»')
    body = f'{video_title} 🧩\n\n«{clue}» Solución y explicación al final. {CTA[(i + 1) % 3]} #críptico #juegosdepalabras #acertijos'
    add(f'd{n}-igr', date, '21:00', 'instagram', 'REEL', body, v, valt)
    add(f'd{n}-yt', date, '21:00', 'youtube', 'SHORT', body.replace(' 🧩', ''), v, valt, f'¿Lo sacás? «{clue}» · críptico del día'[:95])
    add(f'd{n}-st', date, '21:05', 'instagram', 'STORY', '', [f'{RAW}/social/d{n}/solucion.png'], salt)
    add(f'd{n}-fbr', date, '21:15', 'facebook', 'REEL', body.replace(' 🧩', ''), v, valt, 'Críptico del día: la solución')
    if finde:
        a, b = finde
        add(f'd{n}-finde', date, '12:00', 'instagram', 'POST', f'Dos para el finde 🧩\n\n1. «{a}»\n2. «{b}»\n\n¿Cuál te salió primero? Las soluciones, mañana en historias.\n\n{PLUS_LINE}\n\n#críptico #crucigrama #acertijos #playcripticos',
            [f'{RAW}/social/d{n}/finde.png'], f'Dos crípticos para el fin de semana: «{a}» y «{b}».')
    if finde_sol:
        add(f'd{n}-findesol', date, '12:00', 'instagram', 'STORY', '', [f'{RAW}/social/d{n}/finde-soluciones.png'], f'Soluciones: {finde_sol}.')

utc = lambda s: s.replace('a las 21 h', 'a las 00:00 UTC').replace('hoy a las 00:00 UTC', 'a las 00:00 UTC')
for d in plan['days'][56:60]:
    c = d['clue']; P = {p['slot']: p for p in d['pieces']}
    steps = [P['instagram_story']['alt_text'] or ''] if P.get('instagram_story') else []
    wk = P.get('instagram_weekend')
    finde = finde_sol = None
    if wk and wk['body'].startswith('Dos'):
        lines = [l for l in wk['body'].split('\n') if l[:2] in ('1.', '2.')]
        finde = [l[3:].strip('«» ') for l in lines]
    if wk and wk['body'].startswith('Soluciones'):
        finde_sol = ' y '.join(l.split(':')[0][3:] for l in wk['body'].split('\n') if l[:2] in ('1.', '2.'))
    n = d['n']
    vt = P['instagram_reel']['body'].split('\n')[0].replace(' 🧩', '')
    daily(d['date'], n, c['clue'], c['answer'], [], d, f"https://playcripticos.com/es/c/{c['slug']}", vt,
          ig_clue=utc(P['instagram_clue']['body']), fb_clue=utc(P['facebook_clue']['body']), finde=finde, finde_sol=finde_sol)
    # la historia de la solución usa el texto alternativo del plan
    for p in posts:
        if p['key'] == f'd{n}-st': p['info']['mediaAltText'] = [P['instagram_story']['alt_text'] or f"Solución: {c['answer']}."]
for d in extra:
    c = d['clue']; st = json.loads(c['explanation'])
    fs = ' y '.join(x['answer'] for x in d['weekend_solutions']) if d.get('weekend_solutions') else None
    daily(d['date'], d['n'], c['clue_text'], c['answer'], st, d, 'https://playcripticos.com/es/diario', d['video_title'],
          finde=[x['clue_text'] for x in d['weekend']] if d.get('weekend') else None, finde_sol=fs)
for date, r in serie.items():
    m = [f"{RAW}/social/relampago/{r['id']}.mp4"]
    alt = f"Video de 8 segundos: el críptico «{r['clue_text']}», cuenta regresiva de 5 segundos, una ayuda y la solución {r['answer']} explicada."
    q, h = r['clue_text'], r['caption_hook']
    add(r['id'] + '-tt', date, '10:00', 'tiktok', 'VIDEO', f'{h} «{q}» {TAGS}', m, alt, f'{h} «{q}»'[:90])
    add(r['id'] + '-yt', date, '10:00', 'youtube', 'SHORT', f'{h} «{q}» Uno nuevo cada día, gratis, en https://playcripticos.com/es/diario\n\n#críptico #acertijos #shorts', m, alt,
        f'{h.rstrip(" 👀🤔👇⏱️")} «{q}» #shorts'[:95])
    add(r['id'] + '-ig', date, '12:30', 'instagram', 'REEL', f'{h}\n\n«{q}»\n\nUno nuevo cada día en playcripticos.com (enlace en la biografía).\n\n{TAGS} #playcripticos', m, alt)
    add(r['id'] + '-fb', date, '12:45', 'facebook', 'REEL', f'{h} «{q}» Jugá más: https://playcripticos.com/es/diario', m, alt, h.rstrip(' 👀🤔👇⏱️'))
for date, x in plus.items():
    m = [f"{RAW}/social/plus/{x['id']}.mp4"]; alt = 'Video: críptico de nivel Plus con cuenta regresiva y solución.'; q = x['clue_text']
    add(x['id'] + '-ig', date, '16:00', 'instagram', 'REEL', f'Nivel Plus 💎 ¿Lo sacás en 5 segundos?\n\n«{q}»\n\nDejá tu respuesta en los comentarios 👇\n\nHay 10 así por día en Plus. Probalo 7 días gratis, sin tarjeta, en playcripticos.com/es/plus (link en el perfil)\n\n#críptico #acertijos #juegosdepalabras #playcripticos', m, alt)
    add(x['id'] + '-fb', date, '16:00', 'facebook', 'REEL', f'Nivel Plus 💎 ¿Lo sacás en 5 segundos? «{q}» Hay 10 así por día en Plus. Probalo 7 días gratis, sin tarjeta: {PLUS_URL.format("facebook")}', m, alt, 'Nivel Plus')
    add(x['id'] + '-tt', date, '16:00', 'tiktok', 'VIDEO', f'Nivel Plus 💎 ¿Lo sacás en 5 segundos? «{q}» Comentá tu respuesta 👇 Hay 10 así por día en Plus; probalo 7 días gratis en playcripticos.com/es/plus #críptico #acertijos #juegosdepalabras', m, alt, 'Nivel Plus: ¿lo sacás en 5 segundos?')
    add(x['id'] + '-yt', date, '16:00', 'youtube', 'SHORT', f'«{q}» ¿Lo sacás en 5 segundos? Hay 10 crípticos así por día en Plus. Probalo 7 días gratis, sin tarjeta: {PLUS_URL.format("youtube")} #críptico #acertijos #shorts', m, alt, 'Críptico nivel Plus: ¿lo sacás en 5 segundos? #shorts')
posts.sort(key=lambda p: (p['date'], p['time'], p['network']))
json.dump({'blogId': 7586957, 'timezone': TZ, 'posts': posts}, open('data/social/semanas-18-12.json', 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(posts), Counter(p['network'] for p in posts))
