/* oxlint-disable next/no-html-link-for-pages -- plain anchors between marketing pages, see shell.tsx */
/* oxlint-disable jsx-a11y/prefer-tag-over-role -- role=group names a pair of toggle buttons; a fieldset would bring its own box */
import type { ReactNode } from 'react';
import { LogoMark } from '@/components/logo';
import { appOrigin } from '@/lib/hosts';
import { hostConfig } from '@/lib/hosts-server';
import { FAQ } from '@/lib/marketing-faq';
import { CALC_DEFAULTS, calcView, lineChart, planChart, sampleSeries } from '@/lib/marketing-math';
import { GoogleCta, Icon, Svg } from './parts';
import { MarketingShell } from './shell';

const EN_H1 = '<span class="m-l">Invest monthly.</span> <span class="m-l">See everything.</span> <span class="m-l m-l3">Share nothing.</span>';
const EN_LINES = 'Invest monthly.|See everything.|Share nothing.';
const UR_LINES = 'ہر مہینے سرمایہ کاری۔|سب کچھ ایک نظر میں۔|کسی سے کچھ شیئر نہیں۔';
const EN_LEDE = 'Your PSX shares, mutual funds, gold, savings plans and dollars in one encrypted ledger, with a plan for next month and a view of where the habit takes you.';
const UR_LEDE = 'سپ وائز آپ کے پی ایس ایکس شیئرز، میوچل فنڈز، سونا، بچت اسکیمیں اور ڈالر ایک خفیہ لیجر میں رکھتا ہے۔';

const NW = sampleSeries(60, 3.62e6, 4.826e6, 9e4, 7);
const INVESTED = Array.from({ length: 60 }, (_, i) => 3.55e6 + Math.floor(i / 5) * 6.2e4);

const PILLS: [Parameters<typeof Icon>[0]['name'], string][] = [
  ['check', 'Free early access'], ['lock', 'End-to-end encrypted'], ['shield', 'No broker link'], ['play', 'English and Urdu tour'],
];
const BROKERS = ['Arif Habib (AHL)', 'Finqalab', 'JS Global', 'Youngs Capital', 'Syed Faraz Equities', 'PSX statement template'];

/** The night backdrop behind every page title: faint columns and drifting stars (public/marketing.js draws them). */
export function Sky() {
  return <div className="m-sky" aria-hidden="true"><div className="m-rays" /><canvas className="m-stars" suppressHydrationWarning /></div>;
}

function Hero() {
  const cfg = hostConfig();
  return (
    <div className="m-hero">
      <Sky />
      <div className="m-wrap m-hero-in">
        <div className="m-pills" aria-label="Free early access, end-to-end encrypted, no broker link, English and Urdu tour" role="img">
          <div className="m-pills-in">
            {[0, 1].flatMap((k) => PILLS.map(([icon, text]) => <span key={`${k}-${text}`}><Icon name={icon} size={13} />{text}</span>))}
          </div>
        </div>
        <h1 data-lines suppressHydrationWarning data-en={EN_LINES} data-ur={UR_LINES} dangerouslySetInnerHTML={{ __html: EN_H1 }} />
        <p className="m-lede" suppressHydrationWarning data-en={EN_LEDE} data-ur={UR_LEDE}>{EN_LEDE}</p>
        <div className="m-cta-row">
          <GoogleCta cfg={cfg} src="home_hero">Continue with Google</GoogleCta>
          <a className="m-btn m-btn-ghost" href="#watch">Watch the tour</a>
        </div>
      </div>
      {/* The spinning surface is painted by public/marketing.js; without WebGL the plain CSS sphere stays. */}
      <div className="m-planet-box" aria-hidden="true"><div className="m-planet" suppressHydrationWarning><canvas suppressHydrationWarning /></div></div>
    </div>
  );
}

function Brokers() {
  return (
    <div className="m-wrap m-brokers">
      <p>Reads statements <br />from your broker</p>
      <div className="m-brokers-win">
        <div className="m-brokers-in">
          {[0, 1].flatMap((k) => BROKERS.map((b) => <span key={`${k}-${b}`} aria-hidden={k === 1 ? true : undefined}>{b}</span>))}
        </div>
      </div>
    </div>
  );
}

const STATS: { icon: ReactNode; big: string; unit: string; text: string; chip: string }[] = [
  { icon: <path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5" />, big: '6', unit: 'kinds of assets', text: 'Stocks, funds, gold, silver, plans, currency', chip: 'One net worth' },
  { icon: <path d="M4 7h16v12H4zM9 7V4h6v3M4 12h16" />, big: '4', unit: 'portfolios', text: 'One per broker, goal or person', chip: 'Plus an All view' },
  { icon: <><rect x="4" y="11" width="16" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>, big: '256-bit', unit: 'encryption', text: 'Locked on your device, before upload', chip: 'End-to-end' },
  { icon: <><circle cx="12" cy="12" r="9" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>, big: 'Rs 0', unit: '/ month', text: 'Every feature during early access', chip: 'Free' },
];

function About() {
  return (
    <section className="m-sec" id="about">
      <div className="m-wrap m-about">
        <div>
          <span className="m-kicker">About Sipwise</span>
          <h2>Your investments.<br />Finally in one place.</h2>
          <p className="m-lede">You record what you bought, sold or received. Public prices do the rest, and nobody else can read any of it.</p>
          <div className="m-cta-row"><a className="m-btn m-btn-blue" href="/features">See all features</a><a className="m-btn m-btn-ghost" href="/security">How it stays private</a></div>
        </div>
        <div className="m-stats">
          {STATS.map((s) => (
            <div className="m-stat m-reveal" key={s.unit}>
              <span className="m-ico"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{s.icon}</svg></span>
              <div><b>{s.big}<small>{s.unit}</small></b><p>{s.text}</p></div>
              <span className="m-badge m-mint">{s.chip}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function VaultVis() {
  return (
    <div className="m-code">
      <div className="m-term-h"><i /><i /><i /><span>your-vault</span><span className="m-badge m-mint">Locked</span></div>
      <pre className="m-c1">{'// happens on your device'}</pre>
      <div className="m-code-win">
        <div className="m-code-in">
          {[0, 1].map((k) => (
            <pre key={k}>
              <span className="m-c2">{'const vault = lock({\n'}</span>
              <span className="m-c3">{"  password: 'only yours',\n  cipher: 'AES-256-GCM',\n"}</span>
              <span className="m-c4">{'  recoveryKey: true,\n'}</span>
              <span className="m-c3">{"  server: 'ciphertext only'\n"}</span>
              <span className="m-c2">{'})\n\n'}</span>
            </pre>
          ))}
        </div>
      </div>
    </div>
  );
}

function PlanVis() {
  return (
    <>
      <div className="m-vis-h"><span>SIP Blueprint</span><span className="m-badge">Rs 50,000 / month</span></div>
      <div className="m-picks">
        {([['Stocks', '60%', 60], ['Funds', '25%', 25], ['Gold', '15%', 15]] as const).map(([name, pct, w]) => (
          <div key={name}><span>{name}</span><b>{pct}</b><div className="m-bar"><i style={{ width: `${w}%` }} /></div></div>
        ))}
      </div>
      <div className="m-line"><span>Raise every year</span><span className="m-badge">+10%</span></div>
      <div className="m-line"><span>October so far</span><b className="m-num">Rs 36,000</b></div>
      <div className="m-bar m-thick"><i style={{ width: '72%' }} /></div>
    </>
  );
}

export function ImportVis() {
  return (
    <>
      <div className="m-vis-h"><span>AHL statement</span><span className="m-badge">3 trades found</span></div>
      <div className="m-cycle">
      {([['MEBL', 'Buy 120', 'Rs 31,920'], ['LUCK', 'Buy 30', 'Rs 28,410'], ['FFC', 'Buy 60', 'Rs 23,880']] as const).map(([t, a, v]) => (
        <div className="m-line" key={t}><span><span className="m-tick">{t}</span>{a}</span><b className="m-num">{v}</b></div>
      ))}
      </div>
      <p className="m-fine">Nothing is saved until you review it.</p>
    </>
  );
}

function LiveVis() {
  const feed: [string, string, string][] = [
    ['MEBL dividend booked', '+ Rs 4,200', 'm-up'], ['Equity fund price', 'updated', ''], ['Gold 24k per tola', 'updated', ''], ['FFC dividend booked', '+ Rs 1,500', 'm-up'], ['PSX closing prices', 'updated', ''],
  ];
  return (
    <>
      <div className="m-orbit"><i /><i /><i /><b /></div>
      <div className="m-feed">
        <div className="m-vis-h"><span>Updates on its own</span></div>
        <div className="m-feed-win"><div className="m-feed-in">{[0, 1].flatMap((k) => feed.map(([a, b, c]) => <div key={`${k}-${a}`}><span><i className="m-dot" />{a}</span><span className={`m-num ${c}`}>{b}</span></div>))}</div></div>
      </div>
    </>
  );
}

function FutureVis() {
  return (
    <>
      <div className="m-vis-h"><span>Future you</span><span className="m-badge m-mint">Rs 5.6 crore at 20 years</span></div>
      <Svg viewBox="0 0 400 180" draw style={{ width: '100%', height: 'auto' }} inner={planChart()} />
      <p className="m-fine">Illustration with an assumed return. Not a forecast.</p>
    </>
  );
}

const STEPS: { title: string; text: string; more: [string, string]; vis: () => ReactNode }[] = [
  { title: 'Lock your vault', text: 'Sign in with Google, then set a vault password. It encrypts your ledger on your device, so only you can open it.', more: ['How it is encrypted', '/security'], vis: VaultVis },
  { title: 'Set your monthly plan', text: 'Choose an amount and a mix. The SIP Blueprint tracks what you have put in and nudges you when a month is behind.', more: ['About the Blueprint', '/features'], vis: PlanVis },
  { title: 'Import your statement', text: 'Drop in your broker’s PDF. Sipwise reads it on your device and shows every trade and fee before saving.', more: ['Supported brokers', '/guide'], vis: ImportVis },
  { title: 'Let it keep itself current', text: 'PSX prices in market hours, fund prices daily, gold, silver and dollar rates, and dividends booked when companies pay.', more: ['What updates', '/features'], vis: LiveVis },
  { title: 'See where the habit takes you', text: 'Future you projects your plan month by month. Try a raise, a pause or a market fall before it happens.', more: ['Try the calculator', '#future'], vis: FutureVis },
];

function Story() {
  return (
    <section className="m-sec" id="how">
      <div className="m-wrap">
        <div className="m-sec-head m-center m-reveal"><span className="m-kicker">How it works</span><h2>From sign-in to a plan that runs in 5 steps.</h2><p className="m-lede">About two minutes to set up. A few minutes a month after that.</p></div>
        <div className="m-zig">
          {STEPS.map(({ title, text, more, vis: Vis }, i) => (
            <div className="m-zrow" key={title}>
              <div className="m-vis m-beam m-reveal" aria-hidden="true"><Vis /></div>
              <div className="m-ztext"><span className="m-kicker">Step 0{i + 1}</span><h3>{title}</h3><p>{text}</p><div className="m-cta-row"><a className="m-btn m-btn-blue m-btn-sm" href={more[1]}>{more[0]}</a><a className="m-btn m-btn-ghost m-btn-sm" href="#watch">Watch the tour</a></div></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const INCOME = [34, 12, 78, 22, 40, 18, 30, 26, 92, 38, 24, 70];
const SOURCES: [string, number, number][] = [['PSX', 34, 40], ['MUFAP', 34, 110], ['Gold', 34, 180], ['Silver', 366, 40], ['USD', 366, 110], ['AED', 366, 180]];

function Bento() {
  return (
    <section className="m-sec" id="tracks">
      <div className="m-wrap">
        <div className="m-sec-head m-center m-reveal"><span className="m-kicker">What you get</span><h2>Everything you own, valued the way it should be.</h2><p className="m-lede">Six kinds of assets, one net worth, and a clear answer to how you are doing.</p></div>
        <div className="m-bento">
          <article className="m-tile m-c5 m-reveal">
            <div className="m-tvis m-beam" aria-hidden="true">
              <div className="m-cycle">
              <div className="m-line"><span><span className="m-tick">MEBL</span>500 shares</span><b className="m-num m-up">+24.1%</b></div>
              <div className="m-line"><span><span className="m-tick">LUCK</span>120 shares</span><b className="m-num m-up">+11.6%</b></div>
              <div className="m-line"><span><span className="m-tick">FFC</span>300 shares</span><b className="m-num m-down">−2.3%</b></div>
              </div>
            </div>
            <h3>PSX stocks and funds</h3><p>True average cost through every buy, sale, bonus and split. Funds at the daily MUFAP price.</p>
          </article>
          <article className="m-tile m-c7 m-reveal">
            <div className="m-tvis m-tvis-flush m-beam" aria-hidden="true">
              <div className="m-ask">
                <div className="m-vis-h"><span className="m-badge m-mint">Quick add</span><span className="m-round m-round-mint"><Icon name="check" size={13} /></span></div>
                <p className="m-ask-t">Just type <b id="mk-type" suppressHydrationWarning>buy 100 MEBL @ 320</b><i className="m-caret" /></p>
                <div className="m-ask-bar"><span className="m-ask-chips"><span>Type it</span><span>Paste a list</span><span>Preview first</span></span><span className="m-round"><Icon name="play" size={14} /></span></div>
              </div>
            </div>
            <h3>Add a trade in one line</h3><p>Type it the way you would say it, or paste a whole table. You see the effect on your position before it is saved.</p>
          </article>
          <article className="m-tile m-c7 m-reveal">
            <div className="m-tvis m-beam" aria-hidden="true">
              <div className="m-vis-h"><span>Dividend income</span><span className="m-badge m-mint">This year</span></div>
              <div className="m-cols">{INCOME.map((v, i) => <div key={['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][i]}><div><i className={v > 60 ? 'm-on' : undefined} style={{ height: `${v}%` }} /></div><small>{['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][i]}</small></div>)}</div>
            </div>
            <h3>Dividends and insights</h3><p>Payouts booked for you, tax by filer status, and how you compare with the KSE-100 and inflation, in plain words.</p>
          </article>
          <article className="m-tile m-c5 m-reveal">
            <div className="m-tvis m-beam" aria-hidden="true">
              <svg className="m-hub" viewBox="0 0 400 220">
                {SOURCES.map(([n, x, y], i) => {
                  const d = `M${x} ${y}C${x < 200 ? 130 : 270} ${y} ${x < 200 ? 130 : 270} 110 200 110`;
                  return <g key={n}><path d={d} /><path className="m-pulse" pathLength={100} d={d} style={{ animationDelay: `${i * -0.7}s` }} /></g>;
                })}
                {SOURCES.map(([n, x, y]) => <g key={n}><rect x={x - 32} y={y - 20} width="64" height="40" rx="10" /><text x={x} y={y + 4} textAnchor="middle">{n}</text></g>)}
              </svg>
              <span className="m-hub-logo"><LogoMark size={56} /></span>
            </div>
            <h3>Live public prices</h3><p>Rates come from public sources and meet your ledger on your device, never on our server.</p>
          </article>
          <article className="m-tile m-c4 m-reveal">
            <div className="m-tvis m-short m-beam" aria-hidden="true">
              <div className="m-vis-h"><span>Net worth</span><span className="m-badge m-mint">+14.5% this year</span></div>
              <div className="m-big m-num"><small>Rs</small><span id="mk-nw" data-end="4826350" suppressHydrationWarning>4,826,350</span></div>
              <Svg viewBox="0 0 360 110" draw style={{ width: '100%', height: 'auto' }} inner={lineChart(NW, { width: 360, height: 110, steps: INVESTED, color: '#60A5FA', area: 'mk-area-n' })} />
              <div className="m-mixbar"><i style={{ flex: 46, background: 'var(--stocks)' }} /><i style={{ flex: 20, background: 'var(--funds)' }} /><i style={{ flex: 14, background: 'var(--gold)' }} /><i style={{ flex: 4, background: 'var(--silver)' }} /><i style={{ flex: 9, background: 'var(--plans)' }} /><i style={{ flex: 7, background: 'var(--fx)' }} /></div>
            </div>
            <h3>One net worth</h3><p>Stocks, funds, gold and silver, savings plans and foreign currency together, against the money you put in.</p>
          </article>
          <article className="m-tile m-c4 m-reveal">
            <div className="m-tvis m-short m-beam" aria-hidden="true">
              <div className="m-vis-h"><span>Zakat · 14 Ramadan</span><span className="m-badge m-amber">Beta</span></div>
              <div className="m-line"><span>Zakat due</span><b className="m-num">Rs 96,420</b></div>
              <div className="m-line"><span>Paid in advance</span><b className="m-num m-up">Rs 40,000</b></div>
              <div className="m-bar m-thick"><i style={{ width: '41%' }} /></div>
            </div>
            <h3>Zakat, worked out for you</h3><p>Hijri dates, nisab from today’s silver or gold rate, and payments counted in advance.</p>
          </article>
          <article className="m-tile m-c4 m-reveal">
            <div className="m-tvis m-short m-beam" aria-hidden="true">
              <div className="m-vis-h"><span>Also in your ledger</span></div>
              <div className="m-cycle">
              <div className="m-line"><span>Gold, 24k bar</span><b className="m-num">2 tola</b></div>
              <div className="m-line"><span>Mahana Bachat plan</span><b className="m-num">Rs 5,000 / month</b></div>
              <div className="m-line"><span>US dollars</span><b className="m-num">$ 1,200</b></div>
              </div>
            </div>
            <h3>Gold, savings plans and dollars</h3><p>Coins and bars by weight and karat, monthly plans you confirm, and USD, AED or SAR at open-market rates.</p>
          </article>
        </div>
      </div>
    </section>
  );
}

/** Visitors can use the page before React has started, so every element public/marketing.js writes to is marked
 * suppressHydrationWarning: otherwise React would rebuild the page and the script would lose its elements. */
function Calculator() {
  const cfg = hostConfig();
  const v = calcView(CALC_DEFAULTS);
  return (
    <section className="m-sec" id="future">
      <div className="m-wrap">
        <div className="m-sec-head m-center m-reveal"><span className="m-kicker">Try it now, no sign-in</span><h2>How far can <span>Rs&nbsp;<span id="hdAmt" suppressHydrationWarning>25,000</span> a month</span> go?</h2><p className="m-lede">Move the sliders. This runs only in your browser. It uses the same month-by-month maths as Future you in the app.</p></div>
        <div className="m-calc m-beam">
          <div className="m-ctrls">
            <div className="m-ctrl"><label htmlFor="cAmt">Monthly amount <output id="oAmt" suppressHydrationWarning className="m-num">Rs 25,000</output></label><input type="range" id="cAmt" min="5000" max="300000" step="5000" defaultValue="25000" /></div>
            <div className="m-ctrl"><label htmlFor="cYrs">Years <output id="oYrs" suppressHydrationWarning className="m-num">15</output></label><input type="range" id="cYrs" min="1" max="30" step="1" defaultValue="15" /></div>
            <div className="m-ctrl"><label htmlFor="cRet">Assumed yearly return <output id="oRet" suppressHydrationWarning className="m-num">12%</output></label><input type="range" id="cRet" min="4" max="24" step="1" defaultValue="12" /></div>
            <div className="m-ctrl"><label htmlFor="cStep">Raise each year <output id="oStep" suppressHydrationWarning className="m-num">10%</output></label><input type="range" id="cStep" min="0" max="25" step="1" defaultValue="10" /></div>
            <GoogleCta cfg={cfg} src="home_calculator" style={{ marginTop: 6 }}>Make this my plan</GoogleCta>
          </div>
          <div className="m-calc-out">
            <div className="m-kpis">
              <div className="m-kpi"><small>You put in</small><b className="m-num" id="kIn" suppressHydrationWarning>{v.invested}</b></div>
              <div className="m-kpi"><small>It could grow to</small><b className="m-num m-g" id="kOut" suppressHydrationWarning>{v.value}</b></div>
              <div className="m-kpi"><small>Monthly in final year</small><b className="m-num" id="kLast" suppressHydrationWarning>{v.last}</b></div>
            </div>
            <svg id="calcChart" suppressHydrationWarning viewBox="0 0 640 280" role="img" aria-label="Projected value by year, with the money you put in" dangerouslySetInnerHTML={{ __html: v.svg }} />
            <p className="m-fine">Illustration only. Assumes the same return every year, which markets never give. Past PSX returns do not promise future ones. Not investment advice.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function PrivacyDemo() {
  return (
    <section className="m-sec" id="privacy">
      <div className="m-wrap">
        <div className="m-sec-head m-center m-reveal"><span className="m-kicker">Private by design</span><h2>Your portfolio is locked <span>before it leaves your device.</span></h2><p className="m-lede">Type something below. It is encrypted right here in your browser with AES-256-GCM, the way Sipwise locks your ledger.</p></div>
        <div className="m-vault">
          <div className="m-term m-beam">
            <div className="m-term-h"><i /><i /><i /><span style={{ marginLeft: 8 }}>your-device</span></div>
            <div className="m-term-b">
              <label htmlFor="mk-plain">You type</label>
              <input id="mk-plain" defaultValue="MEBL 500 shares, avg Rs 241.30" autoComplete="off" spellCheck={false} />
              <div className="m-arrow">AES-256-GCM, key from your vault password</div>
              <span className="m-label">Our server stores</span>
              <div className="m-cipher" id="mk-cipher" aria-live="polite" suppressHydrationWarning>v3.aes-gcm.9f2cQx0pZ3mK8vN1bR6tY2wL5cH9dF4gJ0sA7kTn.Zm1yU8cE4hX2vB6nQ3pL9dR5wS0jK7gF1aY4tM=</div>
            </div>
          </div>
          <div className="m-pillars">
            <div className="m-pillar"><span className="m-ic"><Icon name="lock" size={18} /></span><div><h3>Only your password opens it</h3><p>Google sign-in proves it is you. Your vault password, or the recovery key you keep, is what opens the data.</p></div></div>
            <div className="m-pillar"><span className="m-ic"><Icon name="eye" size={18} /></span><div><h3>We cannot see your holdings</h3><p>No amounts, budgets or notes reach the server, an AI or anyone else. Prices come from public data.</p></div></div>
            <div className="m-pillar"><span className="m-ic"><Icon name="link" size={18} /></span><div><h3>No broker link, no trades</h3><p>Sipwise never connects to your broker account and never places an order. You stay in control.</p></div></div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Tour() {
  return (
    <section className="m-sec" id="watch">
      <div className="m-wrap">
        <div className="m-sec-head m-center m-reveal"><span className="m-kicker">See it in 2 minutes</span><h2>From sign-in to your holdings.</h2><p className="m-lede">A walkthrough with a made-up account and statement. Urdu narration or English with captions.</p></div>
        <div className="m-player m-beam">
          <div className="m-player-bar">
            <div className="m-seg" role="group" aria-label="Video language"><button type="button" data-slot="mk" aria-pressed="true" data-vlang="ur" lang="ur" className="m-ur-plain">اردو</button><button type="button" data-slot="mk" aria-pressed="false" data-vlang="en">English</button></div>
            <div className="m-seg" role="group" aria-label="Video shape"><button type="button" data-slot="mk" aria-pressed="true" data-vshape="landscape">Wide</button><button type="button" data-slot="mk" aria-pressed="false" data-vshape="portrait">Phone</button></div>
          </div>
          {/* The Urdu cut is narration only, by design (no captions); the English cut gets captions from the script. */}
          {/* oxlint-disable-next-line jsx-a11y/media-has-caption */}
          <video id="mk-vid" controls playsInline preload="none" poster="/videos/poster-urdu-landscape.jpg" aria-label="Sipwise getting started video">
            <source src="/videos/sipwise-getting-started-urdu-landscape.mp4" type="video/mp4" />
          </video>
          <div className="m-chapters" id="mk-chapters">
            <button type="button" data-slot="mk" data-t="5">0:05 Sign in</button><button type="button" data-slot="mk" data-t="18">0:18 Vault password</button><button type="button" data-slot="mk" data-t="42">0:42 Recovery key</button><button type="button" data-slot="mk" data-t="62">1:02 Statement</button><button type="button" data-slot="mk" data-t="84">1:24 Review</button><button type="button" data-slot="mk" data-t="108">1:48 Holdings</button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Devices() {
  const lap = sampleSeries(40, 3.8e6, 4.826e6, 7e4, 3);
  return (
    <section className="m-sec" id="devices">
      <div className="m-wrap"><div className="m-devices m-beam m-reveal">
        <div>
          <span className="m-kicker">Web and Android</span>
          <h2>Same ledger on your laptop and your phone.</h2>
          <p className="m-lede">Unlock once per device. Everything stays in sync and stays encrypted.</p>
          <div className="m-checks">
            {['Live PSX prices in market hours', 'Dividend alerts for what you hold', 'Tax-year gains and income', 'Encrypted backups you can restore', 'Up to four portfolios', 'Fingerprint unlock on Android'].map((t) => (
              <span key={t}><Icon name="check" size={14} />{t}</span>
            ))}
          </div>
          <div className="m-stores">
            <a className="m-store" href="/download" aria-label="Download the Android app"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM8 5l-1.5-2M16 5l1.5-2M6 9a6 6 0 0 1 12 0" fill="none" stroke="#34D399" strokeWidth="1.8" strokeLinecap="round" /></svg><span><small>Download for</small><b>Android</b></span></a>
            <a className="m-store" href={`${appOrigin(hostConfig())}/`} aria-label="Open Sipwise in your browser"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2" fill="none" stroke="#60A5FA" strokeWidth="1.8" /><path d="M8 21h8" stroke="#60A5FA" strokeWidth="1.8" strokeLinecap="round" /></svg><span><small>Open in any</small><b>Browser</b></span></a>
          </div>
        </div>
        <div className="m-duo" aria-hidden="true">
          <div className="m-laptop">
            <div className="m-side"><b>Sipwise</b><span className="m-on">Holdings</span><span>Insights</span><span>SIP Blueprint</span><span>Future you</span><span>Activity</span><span>Zakat</span></div>
            <div style={{ display: 'grid', gap: 10, alignContent: 'start', minWidth: 0 }}>
              <div className="m-card" style={{ padding: '12px 14px', background: 'linear-gradient(150deg,#1A1FB8,#0A3FD0 60%,#071030)' }}><div className="m-muted" style={{ fontSize: 10, letterSpacing: '.1em' }}>NET WORTH</div><div className="m-num" style={{ fontSize: 24, fontWeight: 600 }}>Rs 4,826,350</div><Svg viewBox="0 0 300 60" style={{ width: '100%', height: 'auto' }} inner={lineChart(lap, { width: 300, height: 60, labels: false, grid: false, padR: 0, padB: 4 })} /></div>
              <div className="m-card" style={{ padding: '10px 14px', fontSize: 12 }}><div className="m-row"><span>MEBL</span><span className="m-num m-up">+2.4%</span></div><div className="m-row"><span>LUCK</span><span className="m-num m-down">−0.8%</span></div><div className="m-row"><span>Meezan Islamic Fund</span><span className="m-num m-up">+0.1%</span></div></div>
            </div>
          </div>
          <div className="m-phone">
            <div className="m-muted" style={{ fontSize: 10, letterSpacing: '.1em' }}>TODAY</div>
            <div className="m-num" style={{ fontSize: 22, fontWeight: 600 }}>Rs 4,826,350</div>
            <div className="m-num m-up" style={{ fontSize: 11 }}>+1.2% today</div>
            <div className="m-mixbar"><i style={{ flex: 46, background: 'var(--stocks)' }} /><i style={{ flex: 20, background: 'var(--funds)' }} /><i style={{ flex: 14, background: 'var(--gold)' }} /><i style={{ flex: 9, background: 'var(--plans)' }} /><i style={{ flex: 7, background: 'var(--fx)' }} /></div>
            <div className="m-card" style={{ padding: 10, fontSize: 11 }}><div className="m-row"><span>MEBL</span><span className="m-num m-up">+2.4%</span></div><div className="m-row"><span>Gold 24k</span><span className="m-num m-up">+0.6%</span></div><div className="m-row"><span>USD</span><span className="m-num">Rs 281.4</span></div></div>
            <div className="m-card" style={{ padding: 10, fontSize: 11 }}><b>October SIP</b><div className="m-bar" style={{ marginTop: 8 }}><i style={{ width: '72%' }} /></div></div>
          </div>
        </div>
      </div></div>
    </section>
  );
}

export function Plans() {
  const cfg = hostConfig();
  return (
    <>
      <div className="m-plans">
        <div className="m-plan m-now">
          <span className="m-badge m-onblue" style={{ justifySelf: 'start' }}>Early access · now</span>
          <div className="m-price m-num">Rs 0 <small>/ month</small></div>
          <ul>
            {['Every asset class and up to four portfolios', 'SIP Blueprint, Monthly Picks and Future you', 'Statement import and automatic dividends', 'Web and Android'].map((t) => <li key={t}><Icon name="check" size={14} />{t}</li>)}
          </ul>
          <GoogleCta cfg={cfg} src="home_pricing" white>Start free</GoogleCta>
        </div>
        <div className="m-plan m-later m-beam">
          <span className="m-badge" style={{ justifySelf: 'start' }}>Sipwise Plus · later</span>
          <div className="m-price m-num" style={{ color: 'var(--muted)' }}>Later <small>with more to do</small></div>
          <ul>
            {['Deeper research and company dossiers', 'More portfolios and family sharing', 'Priority support'].map((t) => <li key={t}><Icon name="check" size={14} />{t}</li>)}
          </ul>
          <span className="m-fine">Ideas, not promises. Tell us what you would pay for on the <a href="/feedback" style={{ textDecoration: 'underline' }}>contact page</a>.</span>
        </div>
      </div>
      <div className="m-promise"><span style={{ color: 'var(--mint)', flex: 'none' }}><Icon name="shield" size={18} /></span><span><b style={{ color: 'var(--text)' }}>Always free:</b> your ledger, your encryption, and exporting everything you entered.</span></div>
    </>
  );
}

export function FaqList() {
  return (
    <div className="m-faq">
      {FAQ.map((f, i) => (
        <details key={f.q} open={i === 0}>
          <summary className={f.urdu ? 'm-ur-plain' : undefined} lang={f.urdu ? 'ur' : undefined} dir={f.urdu ? 'rtl' : undefined}>{f.q}</summary>
          <p className={f.urdu ? 'm-ur-plain' : undefined} lang={f.urdu ? 'ur' : undefined} dir={f.urdu ? 'rtl' : undefined}>{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function FinalCta() {
  const cfg = hostConfig();
  return (
    <section className="m-final">
      <div className="m-wrap">
        <div className="m-final-panel">
          {/* The mark draws itself once it scrolls into view (marketing.js adds m-draw). */}
          <LogoMark size={56} markId="mk-final-mark" />
          <h2>Ready to take the first step this month?</h2>
          <p className="m-lede">Sign in with Google, set a vault password, and add your first holding or import a statement.</p>
          <div className="m-cta-row"><GoogleCta cfg={cfg} src="home_final" white>Continue with Google</GoogleCta><a className="m-btn m-btn-ghost" href="/guide">Read the guide</a></div>
        </div>
      </div>
    </section>
  );
}

export function MarketingHome() {
  return (
    <MarketingShell page="home">
      <Hero />
      <Brokers />
      <About />
      <Story />
      <Bento />
      <Calculator />
      <PrivacyDemo />
      <Tour />
      <Devices />
      <section className="m-sec" id="pricing-teaser">
        <div className="m-wrap">
          <div className="m-sec-head m-center m-reveal"><span className="m-kicker">Pricing</span><h2>Free while we build it with you.</h2><p className="m-lede">Every feature is open during early access. A paid plan comes later, and we will tell you well before anything changes.</p></div>
          <Plans />
        </div>
      </section>
      <section className="m-sec" id="faq">
        <div className="m-wrap">
          <div className="m-sec-head m-center m-reveal"><span className="m-kicker">Questions</span><h2>Everything you need to know.</h2></div>
          <FaqList />
        </div>
      </section>
      <FinalCta />
    </MarketingShell>
  );
}
