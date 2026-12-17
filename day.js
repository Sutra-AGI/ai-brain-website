/* AI Brain — Day Mode preview interactions (CSP-strict, zero sync reflows). */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Navbar & Mobile Drawer ---------- */
  function initNav() {
    const nav = $('#nav');
    const btn = $('#menuBtn');
    const panel = $('#mobilePanel');
    if (!nav || !btn || !panel) return;

    let ticking = false;
    const syncScroll = () => {
      ticking = false;
      nav.classList.toggle('scrolled', window.scrollY > 12);
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(syncScroll);
    };

    if ('IntersectionObserver' in window) {
      const hero = $('#top');
      if (hero) {
        const sentinel = document.createElement('div');
        sentinel.setAttribute('aria-hidden', 'true');
        sentinel.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:12px;pointer-events:none;opacity:0;';
        document.body.prepend(sentinel);
        new IntersectionObserver(([entry]) => {
          nav.classList.toggle('scrolled', !entry.isIntersecting);
        }).observe(sentinel);
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });

    const outside = () => [$('main'), $('.footer')].filter(Boolean);
    const setOpen = (open, restoreFocus = true) => {
      const isOpen = nav.classList.contains('open');
      if (open === isOpen) return;
      nav.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      panel.inert = !open;
      outside().forEach(el => { el.inert = open; });
      document.body.style.overflow = open ? 'hidden' : '';
      if (open) {
        $('a', panel)?.focus();
      } else if (restoreFocus) {
        btn.focus({ preventScroll: true });
      }
    };

    btn.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
    $$('a', panel).forEach(link => link.addEventListener('click', () => setOpen(false, false)));
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && nav.classList.contains('open')) setOpen(false);
    });
    window.matchMedia('(min-width: 1025px)').addEventListener('change', e => {
      if (e.matches) setOpen(false, false);
    });
  }

  /* ---------- Daylight Hero Hypergraph Canvas ---------- */
  function initGraph() {
    const canvas = $('#graph');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let nodes = [];
    let pulses = [];
    let raf = 0;
    let visible = true;
    const mouse = { x: -9999, y: -9999 };

    function build(cw, ch) {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.round(cw || 0);
      h = Math.round(ch || 0);
      if (!w || !h) return;

      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.round(Math.min(96, Math.max(36, (w * h) / 15000)));
      const bias = w > 900 ? 0.44 : 0;
      nodes = Array.from({ length: count }, () => ({
        x: (bias + Math.random() * (1 - bias)) * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.16,
        vy: (Math.random() - 0.5) * 0.16,
        r: Math.random() < 0.16 ? 2.7 : 1.4,
        hot: Math.random() < 0.16
      }));
      pulses = [];
    }

    const maxDist = () => Math.min(175, Math.max(105, w / 9));

    function frame() {
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      const link = maxDist();
      const link2 = link * link;

      for (const n of nodes) {
        if (!reduceMotion) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 0 || n.x > w) n.vx *= -1;
          if (n.y < 0 || n.y > h) n.vy *= -1;
          const dx = n.x - mouse.x;
          const dy = n.y - mouse.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 22000) {
            n.x += dx * 0.005;
            n.y += dy * 0.005;
          }
        }
      }

      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > link2) continue;
          const t = 1 - d2 / link2;
          const hot = a.hot && b.hot;
          ctx.strokeStyle = hot
            ? `rgba(39,100,0,${(0.36 * t).toFixed(3)})`
            : `rgba(13,17,23,${(0.14 * t).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          if (!reduceMotion && pulses.length < 12 && Math.random() < 0.00032) {
            pulses.push({ a, b, t: 0 });
          }
        }
      }

      for (const n of nodes) {
        if (n.hot && n.r > 2) {
          ctx.fillStyle = 'rgba(168,235,18,0.28)';
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r * 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = n.hot ? '#276400' : 'rgba(13,17,23,0.42)';
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }

      pulses = pulses.filter(p => (p.t += 0.018) < 1);
      for (const p of pulses) {
        const x = p.a.x + (p.b.x - p.a.x) * p.t;
        const y = p.a.y + (p.b.y - p.a.y) * p.t;
        ctx.fillStyle = `rgba(39,100,0,${(0.9 - p.t * 0.5).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduceMotion && visible) {
        raf = requestAnimationFrame(frame);
      }
    }

    const start = () => {
      if (!w || !h) return;
      cancelAnimationFrame(raf);
      if (reduceMotion) {
        frame();
      } else {
        raf = requestAnimationFrame(frame);
      }
    };

    let resizeTimer = 0;
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(entries => {
        const cr = entries[0]?.contentRect;
        if (!cr || cr.width < 1 || cr.height < 1) return;
        const nw = Math.round(cr.width);
        const nh = Math.round(cr.height);
        const ndpr = Math.min(window.devicePixelRatio || 1, 2);
        if (nw === w && nh === h && ndpr === dpr) return;
        clearTimeout(resizeTimer);
        if (!w) {
          build(nw, nh);
          start();
        } else {
          resizeTimer = setTimeout(() => {
            build(nw, nh);
            start();
          }, 150);
        }
      }).observe(canvas);
    }

    const hero = canvas.parentElement;
    if (hero) {
      hero.addEventListener('pointermove', e => {
        const r = canvas.getBoundingClientRect();
        mouse.x = e.clientX - r.left;
        mouse.y = e.clientY - r.top;
      }, { passive: true });
      hero.addEventListener('pointerleave', () => {
        mouse.x = mouse.y = -9999;
      });
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) start();
      }).observe(canvas);
    }

    document.addEventListener('visibilitychange', () => {
      visible = !document.hidden;
      if (visible) start();
    });
  }

  /* ---------- Hero Live Recall Console ---------- */
  const SCENES = [
    {
      q: 'What did we decide about auth last sprint?',
      path: ['project:api-gateway', 'decision:JWT-rotation', 'note:sec-review'],
      hit: 1,
      out: 'Rotate JWT signing keys every 24h; refresh tokens stay 30 days. Agreed in the 12 Sep security review.',
      meta: '↳ recalled from 3 sessions',
      ms: 9,
      hops: 3
    },
    {
      q: 'Which customer asked for SSO?',
      path: ['crm:acme-corp', 'call:2026-10-02', 'request:SAML-SSO'],
      hit: 2,
      out: 'Acme Corp asked for SAML SSO on the 2 Oct call — priority P1 for the Q4 enterprise tier.',
      meta: '↳ linked across CRM + call notes',
      ms: 12,
      hops: 3
    },
    {
      q: 'Why did the flaky test fail before?',
      path: ['repo:core', 'test:graph_sync', 'fix:race-condition', 'pr:#412'],
      hit: 2,
      out: 'A race in graph_sync when two agents wrote the same node. Fixed with a version check in PR #412.',
      meta: '↳ coding agent memory · 4 hops',
      ms: 11,
      hops: 4
    }
  ];

  function initConsole() {
    const q = $('#cxQuery');
    if (!q) return;
    const path = $('#cxPath');
    const out = $('#cxOut');
    const lat = $('#cxLatency');
    const hops = $('#cxHops');
    const nodes = $('#cxNodes');
    const spark = $('#cxSpark');
    if (!path || !out || !lat || !hops || !nodes || !spark) return;

    spark.innerHTML = Array.from({ length: 28 }, () => '<i></i>').join('');
    const bars = $$('i', spark);
    const jiggle = () => bars.forEach(b => {
      b.style.height = `${Math.round(18 + Math.random() * 82)}%`;
    });
    jiggle();

    let nodeCount = 2418;
    let timers = [];
    let onScreen = true;
    let paused = false;
    let nextScene = 0;

    const later = (fn, ms) => timers.push(setTimeout(fn, ms));

    function play(i, immediate = false) {
      const s = SCENES[i % SCENES.length];
      const isHi = document.documentElement.lang === 'hi';
      timers.forEach(clearTimeout);
      timers = [];

      q.textContent = '';
      out.classList.remove('on', 'pending');
      path.innerHTML = s.path
        .map((p, k) => `<span class="hop-step">${k ? '<span class="hop">→</span>' : ''}<span class="node-chip">${p}</span></span>`)
        .join('');

      const chips = $$('.node-chip', path);
      const arrows = $$('.hop', path);

      if (immediate || reduceMotion) {
        q.textContent = s.q;
        chips.forEach(c => c.classList.add('on'));
        arrows.forEach(a => a.classList.add('on'));
        chips[s.hit]?.classList.add('hit');
        out.innerHTML = `${s.out}<small>${s.meta}</small>`;
        out.classList.add('on');
        lat.textContent = isHi ? 'उदाहरण' : 'demo';
        hops.textContent = String(s.hops);
        if (!reduceMotion) {
          later(() => {
            if (onScreen && !document.hidden) play(i + 1);
            else { paused = true; nextScene = i + 1; }
          }, 4200);
        }
        return;
      }

      out.innerHTML = isHi
        ? 'हाइपरग्राफ़ संदर्भ खोजा जा रहा है…<small>↳ मेमोरी नोड्स स्कैन हो रहे हैं…</small>'
        : 'Retrieving associative hypergraph context…<small>↳ scanning memory nodes…</small>';
      out.classList.add('pending');

      let t = 0;
      [...s.q].forEach((ch, k) => {
        t = 120 + k * 12;
        later(() => { q.textContent += ch; }, t);
      });
      t += 160;

      chips.forEach((c, k) => {
        later(() => {
          if (arrows[k - 1]) arrows[k - 1].classList.add('on');
          c.classList.add('on');
          jiggle();
        }, t + k * 160);
      });

      t += chips.length * 160 + 140;
      later(() => { chips[s.hit]?.classList.add('hit'); }, t);
      later(() => {
        out.classList.remove('pending');
        out.innerHTML = `${s.out}<small>${s.meta}</small>`;
        out.classList.add('on');
        lat.textContent = isHi ? 'उदाहरण' : 'demo';
        hops.textContent = String(s.hops);
        nodeCount += 1 + Math.floor(Math.random() * 3);
        nodes.textContent = nodeCount.toLocaleString('en-US');
      }, t + 160);

      later(() => {
        if (onScreen && !document.hidden) play(i + 1);
        else { paused = true; nextScene = i + 1; }
      }, t + 4200);
    }

    const resume = () => {
      if (paused && onScreen && !document.hidden) {
        paused = false;
        play(nextScene);
      }
    };

    const consoleEl = q.closest('.console');
    if (consoleEl && 'IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        resume();
      }).observe(consoleEl);
    }
    document.addEventListener('visibilitychange', resume);

    play(0, true);
  }

  /* ---------- Card Pointer Spotlight ---------- */
  function initSpotlight() {
    if (reduceMotion) return;
    $$('.card').forEach(card => {
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - r.left}px`);
        card.style.setProperty('--my', `${e.clientY - r.top}px`);
      }, { passive: true });
    });
  }

  /* ---------- Interactive Agents Switcher ---------- */
  const AGENTS = [
    { id: 'research', name: 'Research Agent', tag: 'Deep-scan investigator',
      desc: 'Searches literature, synthesises datasets and writes structured executive reports.',
      features: ['Paper discovery & citation extraction', 'Multi-document cross-referencing', 'Live web & database crawling'],
      file: 'research_agent.sh',
      log: [['k', '$ aibrain run research --mode=deep_scan'], ['s', '> recalling 214 related memories…'], ['c', '[+] 38 papers analysed'], ['c', '[+] 112 entity nodes linked to graph'], ['ok', '✓ executive synthesis ready (2.4s)']] },
    { id: 'coding', name: 'Coding Agent', tag: 'Software synthesis',
      desc: 'Refactors multi-file codebases, writes tests and keeps lint clean — with memory of every prior change.',
      features: ['Codebase-wide awareness', 'Unit test generation & execution', 'Static analysis compliance'],
      file: 'coding_agent.sh',
      log: [['k', '$ aibrain run coding --task="refactor graph storage"'], ['s', '> loading project memory: 1,284 commits'], ['c', '[+] interfaces standardised'], ['c', '[+] 146 tests passed'], ['ok', '✓ build verified, 0 lint errors']] },
    { id: 'strategy', name: 'Strategy Agent', tag: 'Tactical risk advisor',
      desc: 'Models scenarios, drafts OKRs and assesses operational risk against everything the org already knows.',
      features: ['Scenario modelling & risk matrix', 'Milestone & priority tracking', 'Competitive intelligence'],
      file: 'strategy_agent.sh',
      log: [['k', '$ aibrain run strategy --target="infra scaling"'], ['s', '> recalling Q1–Q3 decisions…'], ['c', '[+] allocation model computed'], ['c', '[+] ROI projection: 3 scenarios'], ['ok', '✓ roadmap generated']] },
    { id: 'knowledge', name: 'Knowledge Agent', tag: 'Hypergraph sync',
      desc: 'Indexes concepts in real time, disambiguates entities and links unstructured data into the graph.',
      features: ['Semantic indexing & embeddings', 'Schema alignment & graph expansion', 'Sub-second relational lookup'],
      file: 'knowledge_agent.sh',
      log: [['k', '$ aibrain run knowledge --action=sync'], ['s', '> embedding 3,920 new points…'], ['c', '[+] 41 entities merged'], ['c', '[+] clustering complete'], ['ok', '✓ knowledge mesh synchronised']] },
    { id: 'automation', name: 'Automation Agent', tag: 'CI/CD & cloud triggers',
      desc: 'Connects webhooks, triggers pipelines and monitors cloud health around the clock.',
      features: ['Event-driven pipelines', 'Self-healing monitoring', 'Cloud trigger management'],
      file: 'automation_agent.sh',
      log: [['k', '$ aibrain run automation --pipeline=prod_deploy'], ['s', '> running pre-flight checks…'], ['c', '[+] SSL valid · CDN cache primed'], ['c', '[+] 0 regressions vs last deploy'], ['ok', '✓ pipeline completed']] }
  ];

  function initAgents() {
    const list = $('#agentList');
    if (!list) return;
    let typer = 0;
    const btns = $$('.agent-btn', list);
    function show(i, instant) {
      const a = AGENTS[i];
      if (!a) return;
      btns.forEach((b, j) => { b.setAttribute('aria-selected', String(i === j)); b.tabIndex = i === j ? 0 : -1; });
      $('#agentPanel').setAttribute('aria-labelledby', `tab-${a.id}`);
      $('#agentName').textContent = a.name;
      $('#agentDesc').textContent = a.desc;
      $('#agentFeatures').innerHTML = a.features.map(f => `<li>${f}</li>`).join('');
      $('#agentFile').textContent = a.file;
      const pre = $('#agentTerm');
      clearTimeout(typer);
      const render = n => a.log.slice(0, n).map(([c, t]) => `<span class="t-${c}">${t}</span>`).join('\n');
      if (reduceMotion || instant) { pre.innerHTML = render(a.log.length) + ' <span class="caret"></span>'; return; }
      let n = 0;
      const step = () => {
        pre.innerHTML = render(n) + (n < a.log.length ? '\n<span class="caret"></span>' : ' <span class="caret"></span>');
        if (n++ < a.log.length) typer = setTimeout(step, n === 1 ? 150 : 420);
      };
      step();
    }
    list.addEventListener('click', e => { const b = e.target.closest('.agent-btn'); if (b) show(+b.dataset.i); });
    list.addEventListener('keydown', e => {
      const cur = btns.findIndex(b => b.getAttribute('aria-selected') === 'true');
      const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      const next = (cur + dir + btns.length) % btns.length;
      show(next); btns[next].focus();
    });
    show(0, true);
  }

  /* ---------- SDK Language Tabs + Copy ---------- */
  const SDK = {
    py: `# Pre-release API preview (package not published yet)\nimport aibrainstartup\n\nclient = aibrainstartup.Client(api_key="sk_live_...")\n\n# Recall long-term context for this user\nctx = client.memory.recall(user_id="usr_42", query="current sprint")\n\n# Run an agent that remembers\nres = client.agents.run(\n    agent="coding",\n    prompt="Fix the flaky test",\n    context=ctx,\n)\nprint(res.output)`,
    ts: `// Pre-release API preview (package not published yet)\nimport { AIBrain } from "@aibrainstartup/sdk";\n\nconst brain = new AIBrain({ apiKey: process.env.AIBRAIN_KEY });\n\n// Recall long-term context for this user\nconst ctx = await brain.memory.recall({\n  userId: "usr_42",\n  query: "current sprint",\n});\n\n// Run an agent that remembers\nconst res = await brain.agents.run({\n  agent: "coding",\n  prompt: "Fix the flaky test",\n  context: ctx,\n});\nconsole.log(res.output);`
  };
  const escHtml = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function initSdk() {
    const pre = $('#sdkCode');
    if (!pre) return;
    let lang = 'py';
    const render = () => {
      pre.innerHTML = escHtml(SDK[lang])
        .replace(/(#.*|\/\/.*)$/gm, '<span class="t-c">$1</span>')
        .replace(/(&quot;[^&]*?&quot;)/g, '<span class="t-s">$1</span>')
        .replace(/\b(import|from|const|await|new|print)\b/g, '<span class="t-k">$1</span>');
    };
    $$('.sdk-tabs button').forEach(b => b.addEventListener('click', () => {
      lang = b.dataset.lang;
      $$('.sdk-tabs button').forEach(x => x.setAttribute('aria-selected', String(x === b)));
      render();
    }));
    const copyBtn = $('#copyBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async e => {
        try { await navigator.clipboard.writeText(SDK[lang]); e.target.textContent = 'copied'; }
        catch { e.target.textContent = 'press ⌘C'; }
        setTimeout(() => { e.target.textContent = 'copy'; }, 1600);
      });
    }
    render();
  }

  /* ---------- Cost Estimator ---------- */
  function initCalc() {
    const f = $('#cFiles'), q = $('#cQueries'), d = $('#cDevs'), price = $('#cPrice'), saving = $('#cSaving');
    if (!f || !q || !d) return;
    const fmt = n => n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}K` : String(Math.round(n));
    const fill = el => el.style.setProperty('--p', `${((el.value - el.min) / (el.max - el.min)) * 100}%`);
    const calc = () => {
      [f, q, d, price, saving].forEach(fill);
      const files = +f.value, prompts = +q.value, devs = +d.value;
      $('#oFiles').textContent = files;
      $('#oQueries').textContent = prompts;
      $('#oDevs').textContent = devs;
      const tokens = files * 850 * prompts * 30 * devs;
      const eff = +saving.value;
      $('#oPrice').textContent = '$' + price.value;
      $('#oSaving').textContent = eff + '%';
      $('#rTokens').textContent = fmt(tokens);
      $('#rEff').textContent = `${eff.toFixed(1)}%`;
      $('#rCost').textContent = '$' + Math.round(tokens * (eff / 100) * +price.value / 1e6).toLocaleString('en-US');
    };
    [f, q, d, price, saving].forEach(el => el.addEventListener('input', calc));
    calc();
  }

  /* ---------- Live Memory Simulator ---------- */
  function initDemo() {
    const chat = $('#chat'), form = $('#chatForm'), input = $('#chatInput');
    if (!chat || !form || !input) return;
    const memories = [];
    const add = (cls, text, mem) => {
      const el = document.createElement('div');
      el.className = `msg ${cls}`;
      el.textContent = text;
      if (mem) { const m = document.createElement('span'); m.className = 'mem'; m.textContent = mem; el.appendChild(m); }
      chat.appendChild(el);
      if (chat.childElementCount > 1) requestAnimationFrame(() => { chat.scrollTop = chat.scrollHeight; });
      return el;
    };
    const setCount = () => { $('#memCount').textContent = `${memories.length} ${memories.length === 1 ? 'memory' : 'memories'}`; };
    function reply(text) {
      const t = text.toLowerCase();
      if (/remember|know about me|who am i|recall/.test(t)) {
        if (!memories.length) return ["I don't have anything about you yet. Tell me something — a name, a project, a preference — and ask again.", null];
        return [`Here's what I remember:\n• ${memories.join('\n• ')}`, `↳ recalled ${memories.length} node${memories.length > 1 ? 's' : ''}`];
      }
      if (/persistent|memory work|how does.*memory/.test(t)) return ['Every exchange is embedded and written into a hypergraph as linked nodes — people, projects, decisions. At query time I traverse the graph to pull only what\'s relevant.', '↳ graph traversal · 3 hops'];
      if (/claude|anthropic|mcp|cloud|scale/.test(t)) return ['AI Brain connects directly to Anthropic\'s first-party Claude API (api.anthropic.com) via Model Context Protocol (MCP) and Prompt Caching, routing through cloud-agnostic stateless containers and C++20 hypergraph storage with zero cloud vendor lock-in.', null];
      if (/agent/.test(t) && t.includes('?')) return ['Five specialists — research, coding, strategy, knowledge and automation — all sharing one memory graph.', null];
      if (/^(hi|hello|hey|namaste)\b/.test(t)) return ['Hi! Tell me something about yourself, then ask me what I remember.', null];
      const fact = text.trim().replace(/[.!]+$/, '');
      memories.push(fact.length > 90 ? `${fact.slice(0, 90)}…` : fact);
      setCount();
      return ['Got it — stored that in long-term memory. Ask me "what do you remember?" any time.', '↳ +1 node written to graph'];
    }
    const send = text => {
      const trimmed = text.trim();
      if (!trimmed) return;
      add('user', trimmed);
      const typing = add('ai typing', '');
      typing.innerHTML = '<i></i><i></i><i></i>';
      setTimeout(() => {
        typing.remove();
        const [msg, mem] = reply(trimmed);
        add('ai', msg, mem);
      }, reduceMotion ? 0 : 650);
    };
    form.addEventListener('submit', e => { e.preventDefault(); send(input.value); input.value = ''; });
    $$('#suggest button').forEach(b => b.addEventListener('click', () => send(b.textContent)));
    add('ai', "Hi, I'm AI Brain (Day Mode). Tell me something about you or your project — I'll remember it.");
    setCount();
  }

  /* ---------- Waitlist Form ---------- */
  const LOADED_AT = Date.now();
  function initWaitlist() {
    const form = $('#wlForm');
    if (!form) return;
    const ok = $('#wlOk'), email = $('#wlEmail'), role = $('#wlRole');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim());
      email.setAttribute('aria-invalid', String(!valid));
      role.setAttribute('aria-invalid', String(!role.value));
      if (!valid) { email.focus(); ok.textContent = 'Please enter a valid email address.'; ok.classList.add('show'); return; }
      if (!role.value) { role.focus(); ok.textContent = 'Please choose your role.'; ok.classList.add('show'); return; }
      const btn = form.querySelector('button[type=submit]');
      const label = btn.textContent;
      btn.disabled = true; btn.textContent = 'Sending…';
      try {
        const wait = Math.max(0, 1600 - (Date.now() - LOADED_AT));
        if (wait > 0) await new Promise(r => setTimeout(r, wait));
        const res = await fetch('/api/waitlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.value.trim(),
            role: role.value,
            company: $('#wlCompany')?.value || '',
            source: 'day-preview',
            elapsed: Date.now() - LOADED_AT,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.ok) throw new Error(body.error || 'failed');
        ok.textContent = `You're on the list. We'll be in touch at ${email.value.trim()}.`;
        form.reset();
      } catch {
        ok.textContent = 'Something went wrong on our side. Please email team@aibrainstartup.com and we’ll add you manually.';
      } finally {
        ok.classList.add('show');
        btn.disabled = false;
        btn.textContent = label;
      }
    });
  }

  /* ---------- Init (sliced to prevent long main-thread tasks) ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const yearEl = $('#year');
    if (yearEl) {
      const yr = String(new Date().getFullYear());
      if (yearEl.textContent !== yr) yearEl.textContent = yr;
    }

    const run = list => list.forEach(fn => {
      try { fn(); } catch (err) { console.error('[AI Brain Day]', fn.name, err); }
    });
    run([initNav, initConsole]);
    setTimeout(() => {
      run([initGraph, initSpotlight]);
      setTimeout(() => run([initAgents, initSdk, initCalc, initDemo, initWaitlist]), 0);
    }, 0);
  });
})();
