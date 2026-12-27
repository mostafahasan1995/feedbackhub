"""T-33: what a lock does and when it ends. About 12 minutes.

What it does to the demo users, so run it only on a stack for trying things out:
- For 5 minutes each time it locks admin once, alice twice and bob once, and bob once more for 1 minute.
  Nobody signs in as one of them meanwhile.
- admin gets the password "a-new-password" by email. At the end, and also after an error or Ctrl+C, the one of
  SEED_ADMIN_PASSWORD is set again. If that fails, or the script is killed, the new one stays.
- They end unlocked, with their old passwords. After an error a lock can stay for up to 5 minutes.
- Mailpit keeps the emails.

set -a; . ./.env; set +a; python3 docs/ai-log/T-33/lock.py
"""
import html, http.cookiejar, json, os, re, time, urllib.error, urllib.parse, urllib.request
BASE = os.environ.get('PUBLIC_URL', 'http://localhost:8090'); MAIL = os.environ.get('MAILPIT_URL', 'http://localhost:8025')
R = BASE + '/auth/realms/feedbackhub/protocol/openid-connect'
V, H = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk', 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'  # RFC 7636
Q = urllib.parse.urlencode(dict(client_id='feedbackhub-web', scope='openid', response_type='code', redirect_uri=BASE + '/',
                                code_challenge=H, code_challenge_method='S256'))
class Stop(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a): return None
def browser():
    return urllib.request.build_opener(Stop, urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar(
        http.cookiejar.DefaultCookiePolicy(secure_protocols=('https', 'http', 'wss')))))
def call(b, url, data=None):
    try: r = b.open(url, urllib.parse.urlencode(data).encode() if data else None)
    except urllib.error.HTTPError as e: r = e
    return r.status, r.headers.get('Location'), r.read().decode()
def action(page): return html.unescape(re.search(r'<form[^>]*action="([^"]+)"', page).group(1))
def form(): b = browser(); return b, call(b, f'{R}/auth?{Q}')[2]
def sign_in(name, password):
    """The code that the app gets, or None."""
    b, page = form(); status, to, _ = call(b, action(page), dict(username=name, password=password))
    return re.search(r'code=([^&]+)', to).group(1) if status == 302 and 'code=' in to else None
def token(**data): s, _, body = call(browser(), f'{R}/token', dict(client_id='feedbackhub-web', **data)); return s, json.loads(body)
def mails(to):
    q = urllib.parse.urlencode(dict(query=f'to:{to} subject:"Reset password"'))
    return [m['ID'] for m in json.load(urllib.request.urlopen(f'{MAIL}/api/v1/search?{q}'))['messages']]
def link(mail): return re.search(r'http\S+', json.load(urllib.request.urlopen(f'{MAIL}/api/v1/message/{mail}'))['Text']).group(0)

def wrong(name, times):
    # Two within a second lock for another reason, see the end.
    for _ in range(times): time.sleep(1.2); assert sign_in(name, 'wrong') is None
def follow(b, url):
    while url: _, url, page = call(b, url)
    return page
def forgot(name):
    """What the page answers, and how long that took."""
    b, page = form(); page = follow(b, urllib.parse.urljoin(BASE, html.unescape(re.search(r'href="([^"]*reset-credentials[^"]*)"', page).group(1))))
    start = time.time(); _, to, page = call(b, action(page), dict(username=name)); took = time.time() - start
    if to: page = follow(b, to)
    text = re.sub(r'<[^>]+>', ' ', page[page.index('<main'):page.index('</main>')])
    return re.sub(r'\s+', ' ', text).strip().replace(name, 'NAME'), round(took * 1000)
def new_password(name, password):
    """The link of a new email, opened in a browser that has never been here."""
    # Keycloak sends no second email shortly after the first, and the page does not say so. So ask again until one is there.
    to = f'{name}@feedbackhub.test'; old = mails(to); start = time.time()
    while True:
        forgot(name); time.sleep(3); new = [m for m in mails(to) if m not in old]
        if new: break
        assert time.time() - start < 200, 'no new email'
        time.sleep(7)
    b = browser(); page = follow(b, link(new[0]))
    _, to, page = call(b, action(page), {'password-new': password, 'password-confirm': password})
    assert 'Your account has been updated' in (follow(b, to) if to else page), 'the password was not changed'
def until_it_works(name, password):
    start = time.time()
    while not sign_in(name, password): time.sleep(2); assert time.time() - start < 700, 'still locked'
yes = lambda x: 'works' if x else 'refused'
user, admin = os.environ['SEED_USER_PASSWORD'], os.environ['SEED_ADMIN_PASSWORD']

_, tokens = token(grant_type='authorization_code', redirect_uri=BASE + '/', code_verifier=V, code=sign_in('bob', user))
wrong('bob', 4); print('bob, 4 wrong, then the right one:', yes(sign_in('bob', user)))
wrong('bob', 5); bob = time.time(); print('bob, 5 wrong, then the right one:', yes(sign_in('bob', user)))
print('bob during the lock, a new token for the open session:', token(grant_type='refresh_token', refresh_token=tokens['refresh_token'])[0])
wrong('alice', 5); alice = time.time()
wrong('admin', 5); locked = time.time(); print('admin, 5 wrong, then the right one:', yes(sign_in('admin', admin)))
try:
    new_password('admin', 'a-new-password'); print('admin, a new password during the lock, the link opened in another browser:', yes(sign_in('admin', 'a-new-password')))
    unknown, known = [forgot(n + '@feedbackhub.test') for n in ('nobody', 'alice') * 4][::2], [forgot(n + '@feedbackhub.test') for n in ('nobody', 'alice') * 4][1::2]
    print('"Forgot password" says the same for an unknown address:', len({text for text, _ in unknown + known}) == 1, [ms for _, ms in unknown], [ms for _, ms in known], 'ms')

    until_it_works('bob', user); print('bob, the right one works again after', round(time.time() - bob), 's')
    time.sleep(max(0, locked + 305 - time.time()))
    print('admin after the lock, the new password:', yes(sign_in('admin', 'a-new-password'))); print('admin after the lock, the old password:', yes(sign_in('admin', admin)))
finally:
    new_password('admin', admin); print('admin, the old password set again by email:', yes(sign_in('admin', admin)))
wrong('alice', 1); again = time.time(); print('alice after the lock, 1 more wrong, then the right one:', yes(sign_in('alice', user)))
until_it_works('alice', user); print('alice, the right one works again after', round(time.time() - again), 's')
sign_in('bob', 'wrong'); sign_in('bob', 'wrong'); fast = time.time(); print('bob, 2 wrong within a second, then the right one:', yes(sign_in('bob', user)))
until_it_works('bob', user); print('bob, the right one works again after', round(time.time() - fast), 's')
