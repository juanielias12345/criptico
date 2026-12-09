# Arma data/social/semanas-04-12.json: lo que se publica del 4/12 al 17/12/2026 en
# Metricool (blogId 7586957, America/Buenos_Aires), ajustado con las métricas del
# 20/11–1/12 (ver docs/REDES-METRICAS.md, sección 7):
#  - Instagram: el críptico de las 09:00 es lo que más alcance y seguidores trae; se
#    mantiene y suma una invitación a probar gratis el Plus del día.
#  - Relámpago en Instagram pasa de reel de prueba (≈150 de alcance) a reel normal a
#    las 12:30, el horario de los reels Plus (1.300–2.800 de alcance).
#  - Se sacan los carruseles «Cómo funciona» (el formato de menos alcance) y las
#    soluciones del finde en el feed (pasan a historia). Quedan «Así se resuelve».
#  - Nivel Plus: 4 videos (5, 9, 12 y 16/12) a las 16:00 en las 4 redes.
#  - Facebook: críptico, reel de la solución y Relámpago; sin carruseles ni finde.
import json, sys
SHA = sys.argv[1]
RAW = f'https://raw.githubusercontent.com/juanielias12345/criptico/{SHA}/public'
TZ = 'America/Buenos_Aires'
plan = json.load(open('data/social/plan.json'))
serie = {r['date']: r for r in json.load(open('scripts/social/relampago/serie-2.json'))}
plus = {r['date']: r for r in json.load(open('scripts/social/relampago/plus-serie-2.json'))}
posts = []
TAGS = '#críptico #acertijos #juegosdepalabras #juegosmentales'
PLUS_LINE = '¿Querés uno más difícil? Probá gratis el Plus del día en playcripticos.com/es/plus'
DROP_CAROUSEL = {'2026-12-04', '2026-12-09', '2026-12-14', '2026-12-16'}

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

KIND = {'instagram_clue': ('instagram', 'POST'), 'facebook_clue': ('facebook', 'POST'), 'instagram_carousel': ('instagram', 'POST'),
        'instagram_weekend': ('instagram', 'POST'), 'tiktok_video': ('tiktok', 'VIDEO'), 'youtube_video': ('youtube', 'SHORT'),
        'instagram_reel': ('instagram', 'REEL'), 'instagram_story': ('instagram', 'STORY'), 'facebook_reel': ('facebook', 'REEL')}
utc = lambda s: s.replace('a las 21 h', 'a las 00:00 UTC').replace('hoy a las 00:00 UTC', 'a las 00:00 UTC')
for d in plan['days'][42:56]:
    clue = d['clue']['clue']
    for p in d['pieces']:
        if p['slot'] not in KIND: continue
        net, kind = KIND[p['slot']]
        if p['slot'] == 'instagram_carousel' and d['date'] in DROP_CAROUSEL: continue
        time, text, title = p['time'], utc(p['body']), None
        if p['slot'] == 'instagram_weekend' and text.startswith('Soluciones'): kind = 'STORY'
        if p['slot'] == 'instagram_clue':
            text = text.replace('\n\n#', f'\n\n{PLUS_LINE}\n\n#', 1)
        if net == 'tiktok':
            time = '18:00'
            text = f'¿Lo sacás? Escribí tu respuesta en los comentarios 👇 «{clue}» La solución, al final del video. Hay uno nuevo cada día en playcripticos.com {TAGS}'
            title = f'¿Lo sacás? «{clue}»'
        if net == 'youtube': title = f'¿Lo sacás? «{clue}» · críptico del día'[:95]
        if net == 'facebook' and kind == 'REEL': title = 'Críptico del día: la solución'
        add(p['id'], p['date'], time, net, kind, text, [RAW + a for a in p['assets']], p['alt_text'] or '', title)
    r = serie.get(d['date'])
    if r:
        m = [f"{RAW}/social/relampago/{r['id']}.mp4"]
        alt = f"Video de 8 segundos: el críptico «{r['clue_text']}», cuenta regresiva de 5 segundos, una ayuda y la solución {r['answer']} explicada."
        q = r['clue_text']
        link = f"https://playcripticos.com/es/c/{r['slug']}" if r.get('slug') else 'https://playcripticos.com/es/diario'
        add(r['id'] + '-tt', d['date'], '10:00', 'tiktok', 'VIDEO',
            f'¿Lo sacás en 5 segundos? ⏱️ «{q}» Contá en cuántos segundos te salió 👇 {TAGS}', m, alt, f'¿Lo sacás en 5 segundos? «{q}»')
        add(r['id'] + '-yt', d['date'], '10:00', 'youtube', 'SHORT',
            f'¿Lo sacás en 5 segundos? «{q}» Uno nuevo cada día, gratis, en {link}\n\n#críptico #acertijos #shorts', m, alt,
            f'¿Lo sacás en 5 segundos? «{q}» #shorts'[:95])
        add(r['id'] + '-ig', d['date'], '12:30', 'instagram', 'REEL',
            f'¿Lo sacás en 5 segundos? ⏱️\n\n«{q}»\n\nContá en cuántos segundos te salió 👇 Uno nuevo cada día en playcripticos.com (enlace en la biografía).\n\n{TAGS} #playcripticos', m, alt)
        add(r['id'] + '-fb', d['date'], '12:45', 'facebook', 'REEL',
            f'¿Lo sacás en 5 segundos? ⏱️ «{q}» Contá en cuántos segundos te salió. Jugá más: {link}', m, alt, '¿Lo sacás en 5 segundos?')
    x = plus.get(d['date'])
    if x:
        m = [f"{RAW}/social/plus/{x['id']}.mp4"]
        alt = 'Video: críptico de nivel Plus con cuenta regresiva y solución.'
        q = x['clue_text']
        add(x['id'] + '-ig', d['date'], '16:00', 'instagram', 'REEL',
            f'Nivel Plus 💎 ¿Lo sacás en 5 segundos?\n\n«{q}»\n\nDejá tu respuesta en los comentarios 👇\n\nHay 10 así por día en Plus. Uno lo podés probar gratis hoy en playcripticos.com/es/plus (link en el perfil)\n\n#críptico #acertijos #juegosdepalabras #playcripticos', m, alt)
        add(x['id'] + '-fb', d['date'], '16:00', 'facebook', 'REEL',
            f'Nivel Plus 💎 ¿Lo sacás en 5 segundos? «{q}» Comentá tu respuesta 👇 Hay 10 así por día en Plus, y uno lo podés probar gratis hoy: https://playcripticos.com/es/plus?utm_source=facebook&utm_medium=social&utm_campaign=plus', m, alt, 'Nivel Plus')
        add(x['id'] + '-tt', d['date'], '16:00', 'tiktok', 'VIDEO',
            f'Nivel Plus 💎 ¿Lo sacás en 5 segundos? «{q}» Comentá tu respuesta 👇 Hay 10 así por día en Plus; probá uno gratis en playcripticos.com/es/plus #críptico #acertijos #juegosdepalabras', m, alt, 'Nivel Plus: ¿lo sacás en 5 segundos?')
        add(x['id'] + '-yt', d['date'], '16:00', 'youtube', 'SHORT',
            f'«{q}» ¿Lo sacás en 5 segundos? Hay 10 crípticos así por día en Plus. Probá uno gratis hoy: https://playcripticos.com/es/plus?utm_source=youtube&utm_medium=social&utm_campaign=plus #críptico #acertijos #shorts', m, alt,
            'Críptico nivel Plus: ¿lo sacás en 5 segundos? #shorts')
posts.sort(key=lambda p: (p['date'], p['time'], p['network']))
json.dump({'blogId': 7586957, 'timezone': TZ, 'posts': posts}, open('data/social/semanas-04-12.json', 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(posts), Counter(p['network'] for p in posts))
