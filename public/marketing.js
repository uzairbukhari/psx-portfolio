/* Sipwise marketing site: the small bit of script behind the public pages. No framework, no dependencies.
   Markup and charts come from the server; this adds the calculator, the encryption demo, the
   language and video switches, and the motion: the turning planet, the stars, the typed line and the cards rising in. Everything on the page is readable without it.
   The maths below mirrors lib/marketing-math.ts (tests/marketing.test.mjs checks they give identical output). */
(function () {
  'use strict';

  /* ---------- maths (also used by the tests, which run this file without a DOM) ---------- */
  function group(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function rs(n) { return 'Rs ' + group(n); }
  function rsShort(n) {
    if (n >= 1e7) return 'Rs ' + (n / 1e7).toFixed(2) + ' crore';
    if (n >= 1e5) return 'Rs ' + (n / 1e5).toFixed(1) + ' lakh';
    return rs(n);
  }
  function axisLabel(n) {
    if (n >= 1e7) return (n / 1e7).toFixed(1) + ' cr';
    if (n >= 1e5) return Math.round(n / 1e5) + ' lakh';
    return Math.round(n / 1e3) + 'k';
  }
  function f1(n) { return n.toFixed(1); }

  /* Same month-by-month loop as lib/sip-blueprint.ts#projectScenario with no levers. */
  function projectCalc(i) {
    const r = Math.pow(1 + i.annualPct / 100, 1 / 12) - 1;
    let value = 0;
    let invested = 0;
    const points = [];
    for (let y = 0; y < i.years; y++) {
      const raised = i.monthly * Math.pow(1 + i.stepUpPct / 100, y);
      for (let mo = 0; mo < 12; mo++) { value = (value + raised) * (1 + r); invested += raised; }
      points.push({ year: y + 1, value: value, invested: invested });
    }
    return { points: points, lastMonthly: i.monthly * Math.pow(1 + i.stepUpPct / 100, Math.max(0, i.years - 1)) };
  }

  const W = 640, H = 280, PL = 8, PR = 74, PB = 26, PT = 12;
  function calcView(i) {
    const p = projectCalc(i), pts = p.points, end = pts[pts.length - 1];
    const max = end.value * 1.05, n = pts.length, bw = (W - PL - PR) / n;
    function y(v) { return PT + (1 - v / max) * (H - PT - PB); }
    let grid = '', g;
    for (g = 0; g <= 3; g++) {
      const v = max * g / 3, gy = y(v);
      grid += '<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + f1(gy) + '" y2="' + f1(gy) + '" stroke="#1C2436" stroke-dasharray="2 4"/><text x="' + (W - PR + 8) + '" y="' + f1(gy + 4) + '" fill="#8D93A1" font-family="monospace" font-size="11">' + axisLabel(v) + '</text>';
    }
    let bars = '', line = '', step = '';
    pts.forEach(function (d, k) {
      const x0 = PL + k * bw + bw * 0.14, w = bw * 0.72;
      bars += '<rect x="' + f1(x0) + '" y="' + f1(y(d.value)) + '" width="' + f1(w) + '" height="' + f1(H - PB - y(d.value)) + '" rx="' + f1(Math.min(4, w / 3)) + '" fill="url(#mk-area-b)"/>';
      step += k ? 'H' + f1(PL + k * bw) + 'V' + f1(y(d.invested)) : 'M' + PL + ' ' + f1(y(d.invested));
      line += (k ? 'L' : 'M') + f1(PL + k * bw + bw / 2) + ' ' + f1(y(d.value));
    });
    step += 'H' + f1(W - PR);
    const lx = PL + (n - 0.5) * bw, ly = y(end.value);
    const marks = [1, Math.ceil(n / 2), n].filter(function (v, k, a) { return a.indexOf(v) === k; }).map(function (yy) {
      return '<text x="' + f1(PL + (yy - 0.5) * bw) + '" y="' + (H - 6) + '" text-anchor="middle" fill="#8D93A1" font-family="monospace" font-size="11">Yr ' + yy + '</text>';
    }).join('');
    const svg = grid + bars +
      '<path d="' + step + '" fill="none" stroke="#8D93A1" stroke-width="1.6" stroke-dasharray="4 4"/>' +
      '<path d="' + line + '" fill="none" stroke="#34D399" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<circle cx="' + f1(lx) + '" cy="' + f1(ly) + '" r="10" fill="#34D399" opacity=".2"/><circle cx="' + f1(lx) + '" cy="' + f1(ly) + '" r="4.5" fill="#34D399"/>' +
      marks +
      '<g font-family="sans-serif" font-size="11" fill="#8D93A1"><line x1="' + (PL + 4) + '" x2="' + (PL + 22) + '" y1="' + (PT + 8) + '" y2="' + (PT + 8) + '" stroke="#8D93A1" stroke-dasharray="4 4"/><text x="' + (PL + 28) + '" y="' + (PT + 12) + '">Money you put in</text><line x1="' + (PL + 140) + '" x2="' + (PL + 158) + '" y1="' + (PT + 8) + '" y2="' + (PT + 8) + '" stroke="#34D399" stroke-width="2.4"/><text x="' + (PL + 164) + '" y="' + (PT + 12) + '">Value</text></g>';
    return { invested: rsShort(end.invested), value: rsShort(end.value), last: rs(p.lastMonthly), svg: svg };
  }

  if (typeof document === 'undefined') { globalThis.sipwiseMarketing = { calcView: calcView, projectCalc: projectCalc, group: group }; return; }

  /* ---------- helpers ---------- */
  const $ = function (s, r) { return (r || document).querySelector(s); };

  /* Social channel: ?ref=tiktok (closed list, same as lib/hosts.ts SIGNUP_REFS) is remembered for this visit and added to the
     sign-in links, which live on the app host. Storage can be blocked, so every access is wrapped. */
  (function () {
    const refs = ['tiktok', 'instagram', 'facebook', 'x', 'threads', 'ads'];
    let ref = null;
    try { ref = new URLSearchParams(location.search).get('ref'); } catch (e) { /* ignore */ }
    if (refs.indexOf(ref) < 0) { ref = null; try { const kept = sessionStorage.getItem('sipwise.ref'); if (refs.indexOf(kept) >= 0) ref = kept; } catch (e) { /* ignore */ } }
    else { try { sessionStorage.setItem('sipwise.ref', ref); } catch (e) { /* ignore */ } }
    if (!ref) return;
    Array.prototype.forEach.call(document.querySelectorAll('a[href*="/api/auth/google/login"]'), function (a) {
      if (a.href.indexOf('ref=') < 0) a.href += (a.href.indexOf('?') < 0 ? '?' : '&') + 'ref=' + ref;
    });
  })();
  /* SVG text from our own chart builder (no entities) turned into elements one tag at a time, never parsed as HTML */
  const svgInto = function (el, str) {
    const NS = 'http://www.w3.org/2000/svg';
    const stack = [el];
    const re = /<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>|([^<]+)/g;
    let m;
    while ((m = re.exec(str))) {
      if (m[5] !== undefined) { stack[stack.length - 1].append(document.createTextNode(m[5])); continue; }
      if (m[1]) { stack.pop(); continue; }
      const node = document.createElementNS(NS, m[2]);
      const at = /([\w-]+)="([^"]*)"/g;
      let a;
      while ((a = at.exec(m[3]))) node.setAttribute(a[1], a[2]);
      stack[stack.length - 1].append(node);
      if (!m[4]) stack.push(node);
    }
  };
  const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = $('.mk');
  if (!root) return;

  /* ---------- usage events (same catalog as the app: lib/analytics-events.ts) ---------- */
  function optedOut() { try { return localStorage.getItem('sipwise.analytics.optout') === '1'; } catch { return false; } }
  function send(events) {
    if (optedOut()) return;
    let sid;
    try { sid = sessionStorage.getItem('sipwise.analytics.session'); if (!sid) { sid = crypto.randomUUID(); sessionStorage.setItem('sipwise.analytics.session', sid); } } catch { sid = String(Date.now()); }
    let anon;
    try { anon = localStorage.getItem('sipwise.analytics.anon'); if (!anon) { anon = crypto.randomUUID(); localStorage.setItem('sipwise.analytics.anon', anon); } } catch { anon = undefined; }
    try { fetch('/api/events', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: sid, anonId: anon, platform: 'web', events: events }) }).catch(function () {}); } catch { /* analytics must never get in the way */ }
  }
  if (root.getAttribute('data-page') === 'home') send([{ event: 'landing_viewed', props: {} }, { event: 'screen_viewed', props: { screen: 'landing' } }]);
  document.addEventListener('click', function (e) {
    const a = e.target && e.target.closest ? e.target.closest('a[href*="/api/auth/google/login"]') : null;
    if (a) send([{ event: 'sign_in_clicked', props: {} }]);
  });

  /* ---------- nav ---------- */
  const nav = $('.m-nav');
  function onScroll() { if (nav) nav.classList.toggle('m-solid', window.scrollY > 20); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const sheet = $('#mk-sheet'), menuBtn = $('#mk-menu');
  function setSheet(open) { if (!sheet || !menuBtn) return; sheet.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); document.documentElement.style.overflow = open ? 'hidden' : ''; if (open) { const c = $('.m-close', sheet); if (c) c.focus(); } else menuBtn.focus(); }
  if (menuBtn) menuBtn.addEventListener('click', function () { setSheet(true); });
  if (sheet) {
    $('.m-close', sheet).addEventListener('click', function () { setSheet(false); });
    sheet.addEventListener('click', function (e) { if (e.target.closest('a')) { setSheet(false); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) setSheet(false); });
  }
  document.addEventListener('click', function (e) {
    const a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    const el = document.getElementById(a.getAttribute('href').slice(1));
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    try { history.replaceState(null, '', a.getAttribute('href')); } catch { /* ignore */ }
  });

  /* ---------- net worth counts up once when it scrolls in ---------- */
  const nw = $('#mk-nw');
  if (nw && !reduce && 'IntersectionObserver' in window) new IntersectionObserver(function (e, o) {
    if (!e[0].isIntersecting) return;
    o.disconnect();
    const endV = +nw.getAttribute('data-end'), t0 = performance.now();
    (function tick(t) { const k = Math.min(1, (t - t0) / 1600); nw.textContent = group(endV * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); })(t0);
  }).observe(nw);
  /* Cards and headings rise into place as they scroll in; bars grow. Web Animations, so the markup is never touched. */
  if (!reduce && 'IntersectionObserver' in window && Element.prototype.animate) {
    const ease = 'cubic-bezier(.2,.7,.2,1)';
    const ro = new IntersectionObserver(function (ents) {
      ents.forEach(function (en, k) {
        if (!en.isIntersecting) return;
        const el = en.target, wait = Math.min(k, 3) * 90;
        ro.unobserve(el);
        el.animate([{ opacity: 0, transform: 'translateY(64px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 950, delay: wait, easing: ease, fill: 'backwards' });
        $$('.m-cols>div>div', el).forEach(function (b, n) { b.animate([{ clipPath: 'inset(100% 0 0 0 round 6px)' }, { clipPath: 'inset(0 0 0 0 round 6px)' }], { duration: 900, delay: wait + 250 + n * 60, easing: ease, fill: 'backwards' }); });
        $$('.m-bar i', el).forEach(function (b, n) { b.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 1300, delay: wait + 350 + n * 120, easing: ease, fill: 'backwards' }); });
      });
    });
    $$('.m-reveal, .m-fr-vis, .m-pillar').forEach(function (el) { ro.observe(el); });
  }

  /* runs `frame(ms)` on every screen refresh, but only while the element is on screen */
  function whileVisible(el, frame) {
    let id = 0, last = 0, clock = 0;
    function tick(t) { clock += last ? Math.min(50, t - last) : 0; last = t; frame(clock); id = requestAnimationFrame(tick); }
    function run(on) { if (on && !id) { last = 0; id = requestAnimationFrame(tick); } else if (!on && id) { cancelAnimationFrame(id); id = 0; } }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { run(e[e.length - 1].isIntersecting); }).observe(el);
    else run(true);
  }

  /* ---------- the quick-add card types a few trades (lines the app really accepts, see lib/quick-entry.ts) ---------- */
  const typed = $('#mk-type');
  if (typed && !reduce) {
    const lines = ['buy 100 MEBL @ 320', 'sell 40 LUCK 940 yesterday', 'dividend 300 FFC 8.5', 'deposit 50,000'];
    const total = lines.map(function (l) { return l.length * 75 + 1700 + l.length * 30 + 350; });
    const loop = total.reduce(function (a, b) { return a + b; }, 0);
    let shown = null;
    whileVisible(typed, function (ms) {
      let t = ms % loop, k = 0;
      while (t >= total[k]) { t -= total[k]; k++; }
      const n = lines[k].length;
      let len = Math.floor(t / 75);
      if (len > n) len = t < n * 75 + 1700 ? n : Math.max(0, n - Math.floor((t - n * 75 - 1700) / 30));
      const text = lines[k].slice(0, len);
      if (text !== shown) { shown = text; typed.textContent = text; }
    });
  }

  /* ---------- drifting stars behind the page title ---------- */
  $$('.m-stars').forEach(function (cv) {
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let w = 0, h = 0, stars = [];
    function size() {
      const d = Math.min(2, window.devicePixelRatio || 1);
      if (cv.clientWidth === w && cv.clientHeight === h) return;
      w = cv.clientWidth; h = cv.clientHeight; cv.width = w * d; cv.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0);
      stars = Array.from({ length: Math.round(Math.min(230, w * h / 7000)) }, function () {
        const near = Math.pow(Math.random(), 3), a = Math.random() * 6.283, v = 4 + near * 14;
        return { x: Math.random() * w, y: Math.random() * h, r: 0.6 + near * 1.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, o: 0.22 + Math.random() * 0.42, f: 0.4 + Math.random() * 1.3, p: Math.random() * 6.283 };
      });
    }
    function wrap(v, max) { return ((v % max) + max) % max; }
    function paint(ms) {
      const t = ms / 1000;
      ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#fff';
      stars.forEach(function (s) {
        ctx.globalAlpha = s.o * (0.65 + 0.35 * Math.sin(t * s.f + s.p));
        ctx.beginPath(); ctx.arc(wrap(s.x + s.vx * t, w), wrap(s.y + s.vy * t, h), s.r, 0, 6.283); ctx.fill();
      });
    }
    size(); paint(0);
    window.addEventListener('resize', function () { size(); if (reduce) paint(0); });
    if (!reduce) whileVisible(cv, paint);
  });

  /* ---------- the planet: our own surface, computed once into a texture, then wrapped round a turning sphere.
     Started after the page has loaded, because preparing it can hold a slow phone up for a moment ---------- */
  function startPlanet() {
    const planet = $('.m-planet'), cv = planet && $('canvas', planet);
    const gl = cv && cv.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!gl) return;
    const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
    /* light streaming out of two points on the sphere, over deep blue, violet and a warm band */
    const SURFACE = 'precision highp float;varying vec2 v;' +
      'float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}' +
      'float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}' +
      'float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}' +
      'vec3 at(float lon,float lat){return vec3(cos(lat)*sin(lon),sin(lat),cos(lat)*cos(lon));}' +
      'float rays(vec3 p,vec3 c,float k){vec3 e=normalize(cross(vec3(0,1,0),c)),g=cross(c,e);float d=acos(clamp(dot(p,c),-1.,1.));vec2 r=normalize(vec2(dot(p,e),dot(p,g))+1e-5);' +
      'float s=d*.3+n(p*1.1+k)*.55;r=mat2(cos(s),-sin(s),sin(s),cos(s))*r;float f=fbm(vec3(r*2.2,d*.5+k));float t=fbm(vec3(r*7.,d*.4+k*2.)),u=fbm(vec3(r*19.,d*.8+k*3.));return (smoothstep(.3,.72,f)*.4+smoothstep(.36,.72,t)*smoothstep(.2,.5,f)*.62+smoothstep(.4,.75,u)*smoothstep(.25,.6,f)*.2)*smoothstep(1.55,.3,d)*smoothstep(.0,.42,d);}' +
      'void main(){vec3 p=at(v.x*6.2831853,(v.y-.5)*3.1415927);float w=fbm(p*.9+3.);' +
      'vec3 c=mix(vec3(.004,.004,.24),vec3(.0,.03,.8),smoothstep(.22,.55,w));' +
      'float vi=smoothstep(.1,.95,dot(p,at(3.75,.3))+(w-.45)*.7);c=mix(c,vec3(.34,.02,.94),vi);' +
      'c+=vec3(.42,.2,.5)*rays(p,at(3.55,1.),4.)*1.05;' +
      'float wa=smoothstep(.3,.9,dot(p,at(1.3,.25))+(w-.45)*.8);float sw=fbm(vec3(p.x*1.6+w*2.,p.y*4.5+p.x*1.5,p.z*1.6));c=mix(c,mix(vec3(.5,.34,.66),vec3(1.,.7,.66),smoothstep(.2,.5,sw)),wa*.92);' +
      'c+=vec3(.6,.74,1.)*rays(p,at(.7,1.02),1.)*1.3*smoothstep(-.05,.6,dot(p,at(.95,.1))+(w-.45)*.5);' +
      'float dk=smoothstep(.5,.95,dot(p,at(2.3,.4))+(w-.45)*.4);c=mix(c,vec3(.004,.0,.17),dk*.9);gl_FragColor=vec4(c,1.);}';
    const BALL = 'precision highp float;varying vec2 v;uniform sampler2D s;uniform float a,k,px;' +
      'void main(){vec2 q=vec2(v.x*2.-1.,1.-(1.-v.y)*2.*k);float r=length(q);if(r>1.){discard;}float z=sqrt(1.-r*r);vec3 p=vec3(q,z);' +
      'float t=.3;p.yz=mat2(cos(t),sin(t),-sin(t),cos(t))*p.yz;' +
      'vec2 uv=vec2(fract((atan(p.x,p.z)+a)/6.2831853),asin(clamp(p.y,-1.,1.))/3.1415927+.5);vec3 c=texture2D(s,uv).rgb;' +
      'float e=1.-z;c*=.9+.16*z;float rim=pow(e,3.2);float lu=dot(c,vec3(.4,.5,.1));c+=vec3(.05,.26,.95)*rim*.9+c*rim*.6;c=mix(c,vec3(.55,.8,1.),clamp(pow(e,2.2)*lu*2.6,0.,.85));' +
      'float o=smoothstep(1.,1.-px,r);gl_FragColor=vec4(min(c,1.)*o,o);}';
    function program(frag) {
      const pr = gl.createProgram();
      [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]].forEach(function (x) { const sh = gl.createShader(x[0]); gl.shaderSource(sh, x[1]); gl.compileShader(sh); gl.attachShader(pr, sh); });
      gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr);
      return gl.getProgramParameter(pr, gl.LINK_STATUS) ? pr : null;
    }
    const surface = program(SURFACE), ball = program(BALL);
    if (!surface || !ball) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const TW = window.innerWidth < 760 ? 1024 : 2048, tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TW, TW / 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return;
    gl.viewport(0, 0, TW, TW / 2); gl.useProgram(surface); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(ball);
    const uA = gl.getUniformLocation(ball, 'a'), uK = gl.getUniformLocation(ball, 'k'), uPx = gl.getUniformLocation(ball, 'px');
    const TURN = 16000; /* one full turn, in ms */
    let now = 0;
    function draw(ms) { now = ms; gl.uniform1f(uA, ((ms / TURN + 0.52) % 1) * 6.2831853); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    function size() {
      const d = Math.min(1.5, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
      if (!w || (cv.width === w && cv.height === h)) return;
      cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); gl.uniform1f(uK, h / w); gl.uniform1f(uPx, 3 / w);
    }
    size(); draw(0); planet.classList.add('m-live');
    window.addEventListener('resize', function () { size(); draw(now); });
    cv.addEventListener('webglcontextlost', function () { planet.classList.remove('m-live'); });
    if (!reduce) whileVisible(planet, draw);
  }
  if (document.readyState === 'complete') setTimeout(startPlanet, 60); else window.addEventListener('load', function () { setTimeout(startPlanet, 60); });

  /* hero language switch: English or Urdu words, the rest of the page stays English */
  const langBtns = $$('.m-lang button');
  langBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      const ur = b.getAttribute('data-lang') === 'ur';
      langBtns.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      $$('[data-en]').forEach(function (el) {
        const txt = ur ? el.getAttribute('data-ur') : el.getAttribute('data-en');
        if (el.hasAttribute('data-lines')) {
          const cls = ['m-l', 'm-l', 'm-l m-l3'];
          el.replaceChildren(...txt.split('|').flatMap(function (line, k) {
            const span = document.createElement('span');
            span.className = cls[k] + (ur ? ' m-ur-copy' : '');
            span.textContent = line;
            return [span, ' '];
          }));
        } else el.textContent = txt;
        el.dir = ur ? 'rtl' : 'ltr'; el.lang = ur ? 'ur' : 'en'; el.classList.toggle('m-is-ur', ur);
      });
      const vl = ur ? 'ur' : 'en';
      const vb = $('[data-vlang="' + vl + '"]'); if (vb) vb.click();
    });
  });

  /* While React is still starting it swallows events on their way to the page's elements, so listen on the window,
     which sees them first. Otherwise a slider moved in the first moments is ignored. */
  function onInput(els, fn) { window.addEventListener('input', function (e) { if (els.indexOf(e.target) >= 0) fn(); }, true); }

  /* ---------- calculator ---------- */
  const cAmt = $('#cAmt');
  if (cAmt) {
    const cYrs = $('#cYrs'), cRet = $('#cRet'), cStep = $('#cStep');
    const draw = function () {
      const i = { monthly: +cAmt.value, years: +cYrs.value, annualPct: +cRet.value, stepUpPct: +cStep.value };
      $('#oAmt').textContent = rs(i.monthly); $('#hdAmt').textContent = group(i.monthly); $('#oYrs').textContent = i.years;
      $('#oRet').textContent = i.annualPct + '%'; $('#oStep').textContent = i.stepUpPct + '%';
      const v = calcView(i);
      $('#kIn').textContent = v.invested; $('#kOut').textContent = v.value; $('#kLast').textContent = v.last;
      $('#calcChart').replaceChildren(); svgInto($('#calcChart'), v.svg);
    };
    onInput([cAmt, cYrs, cRet, cStep], draw);
    /* a slider moved before this script ran, or restored by the browser's back button */
    if ([cAmt, cYrs, cRet, cStep].some(function (el) { return el.value !== el.defaultValue; })) draw();
  }

  /* ---------- encryption demo (Web Crypto AES-256-GCM, a throwaway key that never leaves this page) ---------- */
  const plain = $('#mk-plain'), cipher = $('#mk-cipher');
  if (plain && cipher) {
    let key = null;
    const b64 = function (buf) { let s = ''; new Uint8Array(buf).forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s); };
    const enc = function () {
      if (!window.crypto || !crypto.subtle) return;
      const getKey = key ? Promise.resolve(key) : crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt']).then(function (k) { key = k; return k; });
      getKey.then(function (k) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(plain.value)).then(function (ct) { cipher.textContent = 'v3.aes-gcm.' + b64(iv) + '.' + b64(ct); });
      }).catch(function () { /* keeps the sample text */ });
    };
    onInput([plain], enc); enc();
  }

  /* ---------- video ---------- */
  const vid = $('#mk-vid');
  if (vid) {
    let vlang = 'ur', vshape = 'landscape';
    const setVideo = function () {
      const base = '/videos/sipwise-getting-started-' + (vlang === 'ur' ? 'urdu-' : '') + vshape;
      vid.poster = '/videos/poster-' + (vlang === 'ur' ? 'urdu-' : '') + vshape + '.jpg';
      const src = document.createElement('source');
      src.src = base + '.mp4'; src.type = 'video/mp4';
      const parts = [src];
      if (vlang === 'en') {
        const tr = document.createElement('track');
        tr.kind = 'captions'; tr.src = '/videos/sipwise-getting-started-' + vshape + '.vtt'; tr.srclang = 'en'; tr.label = 'English'; tr.default = true;
        parts.push(tr);
      }
      vid.replaceChildren(...parts);
      vid.classList.toggle('m-portrait', vshape === 'portrait'); vid.load();
    };
    $$('[data-vlang]').forEach(function (b) { b.addEventListener('click', function () { if (vlang === b.getAttribute('data-vlang')) return; vlang = b.getAttribute('data-vlang') === 'en' ? 'en' : 'ur'; $$('[data-vlang]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); setVideo(); }); });
    $$('[data-vshape]').forEach(function (b) { b.addEventListener('click', function () { vshape = b.getAttribute('data-vshape') === 'portrait' ? 'portrait' : 'landscape'; $$('[data-vshape]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); setVideo(); }); });
    $$('#mk-chapters button').forEach(function (b) { b.addEventListener('click', function () { vid.currentTime = +b.getAttribute('data-t'); const p = vid.play(); if (p && p.catch) p.catch(function () {}); }); });
    // On a phone start with the portrait cut. Waits until the page has finished loading so it never changes markup React is still hydrating.
    if (window.matchMedia('(max-width: 760px)').matches) {
      const phone = function () { setTimeout(function () { const pb = $('[data-vshape="portrait"]'); if (pb) pb.click(); }, 1200); };
      if (document.readyState === 'complete') phone(); else window.addEventListener('load', phone);
    }
  }

  /* ---------- logo draws once when it scrolls in ---------- */
  const fm = $('#mk-final-mark');
  if (fm && 'IntersectionObserver' in window) new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { fm.classList.add('m-draw'); o.disconnect(); } }).observe(fm);
  else if (fm) fm.classList.add('m-draw');
})();
