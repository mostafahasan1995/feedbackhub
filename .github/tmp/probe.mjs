// Which empty or blank value lets somebody in? Prints no token.
const base = 'http://localhost:8091/auth';
const post = (url, body, headers = {}) => fetch(url, { method: 'POST', body: new URLSearchParams(body), headers, redirect: 'manual' });
for (const value of ['', '   ']) {
  const v = JSON.stringify(value);
  let r = await post(`${base}/realms/feedbackhub/protocol/openid-connect/token`, { grant_type: 'client_credentials', client_id: 'feedbackhub-api', client_secret: value });
  console.log(`service account, secret ${v}:`, r.status, (await r.json()).error ?? 'TOKEN GIVEN');
  r = await post(`${base}/realms/master/protocol/openid-connect/token`, { grant_type: 'password', client_id: 'admin-cli', username: 'admin', password: value });
  console.log(`console admin, password ${v}:`, r.status, (await r.json()).error ?? 'TOKEN GIVEN');
  for (const user of ['admin', 'alice']) {
    const q = new URLSearchParams({ client_id: 'feedbackhub-web', response_type: 'code', scope: 'openid', redirect_uri: 'http://localhost:8091/', code_challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', code_challenge_method: 'S256' });
    r = await fetch(`${base}/realms/feedbackhub/protocol/openid-connect/auth?${q}`, { redirect: 'manual' });
    const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const action = (await r.text()).match(/action="([^"]*)"/)?.[1].replaceAll('&amp;', '&');
    if (!action) { console.log(`seed ${user}: no form`, r.status); continue; }
    r = await post(action, { username: `${user}@feedbackhub.test`, password: value }, { cookie });
    console.log(`seed ${user}, password ${v}:`, r.status, /[?&]code=/.test(r.headers.get('location') ?? '') ? 'SIGNED IN' : 'refused');
  }
}
