(function () {
  const app = document.getElementById("app"), live = document.getElementById("live");
  const route = document.getElementById("route"), sky = document.getElementById("sky"), deck = document.getElementById("deck");
  const SAVE = "forge-run", OLD_SAVE = "null-void-dive";
  const num = n => Math.round(n).toLocaleString("en-US");
  const far = n => `${num(n)} light-years`;
  let game = null, timer = 0;

  // Small element builder; text always goes in as text, never as HTML.
  function el(tag, props = {}, ...kids) {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids.flat().filter(k => k != null && k !== false));
    return n;
  }
  // `over` is lettering on the picture; `node` goes in the dashboard.
  const show = (name, node, over) => { document.body.dataset.screen = name; sky.replaceChildren(...(over ? [over] : [])); app.replaceChildren(node); scrollTo(0, 0); };
  const say = text => { live.textContent = text; };

  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  // The game used to be called Null Void Dive: keep that best score, since scoring is the same.
  const load = () => read(SAVE) || { best: (read(OLD_SAVE) || {}).best || 0 };
  const store = data => { try { localStorage.setItem(SAVE, JSON.stringify(data)); } catch { /* private mode: play on without saving */ } };

  // The route from Bellwood to the Forge, drawn to scale, with the ship seen from above
  route.insertAdjacentHTML("beforeend", `<svg id="marker" viewBox="-4 -4 68 60"><path d="M64 26 46 20 34 19 46 -1 38 0 20 16 4 17 0 10 -3 11 0 26 -3 41 0 42 4 35 20 36 38 52 46 53 34 33 46 32Z" fill="#e8702a" stroke="#0d1424" stroke-width="4" stroke-linejoin="round"/><path d="M52 26 40 22.5 30 23 30 29 40 29.500Z" fill="#ffbe4f"/></svg>`);
  const stops = FR.STOPS.map((p, i) => {
    const s = el("div", { className: "stop" + (i ? i > 2 ? " late" : "" : " first") }, el("span", { textContent: p.name.replace(/^the /, "") }));
    s.style.setProperty("--at", p.from / FR.MAX);
    route.append(s);
    return s;
  });
  let counter = null; // the number that ticks up in flight
  function setRoute(d) {
    if (counter) counter.set(Math.max(0, d - counter.from));
    route.style.setProperty("--ship", Math.min(1, d / FR.MAX));
    const here = FR.STOPS.indexOf(FR.stopAt(d));
    stops.forEach((s, i) => { s.classList.toggle("here", i === here); s.classList.toggle("past", i < here); });
  }

  const tierOf = d => (d ? FR.levelOf(d).tier : "none");
  const levelName = d => (d ? FR.levelOf(d).name : "");

  /* ---------- start ---------- */
  function home() {
    stopClock(); game = null; counter = null; Scene.flyTo(0);
    const today = FR.dateKey(), save = load(), done = save.daily && save.daily.date === today ? save.daily : null;
    Scene.ready(false);
    show("start", el("div", { className: "start rise" },
      el("div", {},
        el("p", { className: "lead", textContent: "Any right answer moves your ship. A rare one sends it much further." }),
        // Not a question in the game, so it gives nothing away.
        el("div", { className: "sample" }, el("p", { textContent: "Name a smoothie flavour" }),
          el("dl", {}, [["Strawberry", 40], ["Gooseberry", 890]].map(([name, d]) => {
            const fill = el("i"); fill.style.setProperty("--d", d / (100 * FR.PER_POINT));
            return el("div", { className: "tier-" + tierOf(d) }, el("dt", { textContent: name }), el("dd", {}, el("span", { className: "way" }, fill), el("span", { className: "num", textContent: "+" + num(d) }), el("span", { className: "level", textContent: levelName(d) })));
          }))),
        el("p", { className: "about", textContent: `${FR.ROUNDS} questions, ${FR.SECONDS} seconds each, on the original series, Alien Force, Ultimate Alien and Omniverse.` }),
        save.best ? el("p", { className: "best", textContent: `Your furthest run: ${far(save.best)}` }) : null),
      el("div", { className: "row" },
        done
          ? el("button", { className: "main", textContent: "See today's result", onclick: () => { game = { ...done, daily: true }; Scene.flyTo(done.distance, null, true); results(); } })
          : el("button", { className: "main", textContent: "Play today's run", onclick: () => begin(true) }),
        el("button", { className: "quiet", textContent: "Play a random run", onclick: () => begin(false) }))),
      el("h1", { className: "logo" }, el("span", { textContent: "Forge" }), " ", el("span", { textContent: "Run" })));
  }

  function begin(daily) {
    const date = FR.dateKey(), data = load(), seen = data.seen || [];
    const questions = daily ? FR.daily(date) : FR.run("random" + Date.now() + Math.random(), [...FR.upcoming(date), ...seen]);
    if (!daily) store({ ...data, seen: [...questions.map(q => q.id), ...seen].slice(0, 15 * FR.ROUNDS) }); // no repeats for fifteen random runs
    game = { daily, date, questions, log: [], used: new Set(), distance: 0 };
    game.max = game.questions.reduce((sum, q) => sum + FR.rarest(q, 1)[0].score * FR.PER_POINT, 0);
    counter = null; Scene.flyTo(0); Scene.ready(true);
    ask();
  }

  /* ---------- question ---------- */
  // The clock is a fuel gauge: the needle falls from full to empty.
  function gauge() {
    const box = document.createElement("div"), at = (s, r) => { const a = Math.PI * (1 - s / FR.SECONDS); return `${(100 + r * Math.cos(a)).toFixed(1)} ${(100 - r * Math.sin(a)).toFixed(1)}`; };
    const ticks = Array.from({ length: 26 }, (_, i) => `<path class="tick" d="M${at(i, 86)}L${at(i, i % 5 ? 79 : 70)}"/>`).join("");
    box.innerHTML = `<svg class="gauge" viewBox="4 4 192 160" role="timer" aria-label="Seconds left">
      <path class="face" d="M8 108V100A92 92 0 0 1 192 100V108Z"/><path class="danger" d="M${at(0, 80)}A80 80 0 0 1 ${at(5, 80)}"/>${ticks}
      <g class="needle"><path d="M22 100 100 93V107Z"/></g><circle class="hub" cx="100" cy="100" r="10"/><text x="100" y="161">25</text></svg>`;
    return box.firstElementChild;
  }
  function stopClock() { clearInterval(timer); timer = 0; }

  function ask() {
    Scene.gates(false);
    const n = game.log.length, q = game.questions[n], face = gauge();
    const input = el("input", { type: "text", autocomplete: "off", spellcheck: false, maxLength: 80, placeholder: "Type an answer" });
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("aria-label", q.text);
    const note = el("p", { className: "note" });
    note.setAttribute("role", "status");
    const form = el("form", {}, input, el("button", { className: "main", textContent: n ? "Boost" : "Launch" }));
    form.onsubmit = e => {
      e.preventDefault();
      if (!timer) return;
      const r = FR.guess(q, input.value, game.used);
      if (r.status === "ok") return finish(q, r);
      note.textContent = {
        empty: "Type an answer first.",
        example: `${r.name} is the example. Try another.`,
        used: `You already used ${r.name} in this run. Try another.`,
        unsuitable: `${r.name} is real, but doesn't fit this question.`,
        unknown: `"${input.value.trim()}" isn't on our list. Try another.`
      }[r.status];
      form.classList.remove("no"); void form.offsetWidth; form.classList.add("no");
      input.select();
    };
    show("ask", el("section", { className: "ask rise" }, el("div", { className: "asked" }, el("h2", { textContent: q.text }), el("p", { className: "example" }, "For example, ", el("b", { textContent: q.example }), " (already taken)")), face,
      el("div", { className: "controls" }, form,
        el("div", { className: "under" }, el("p", { className: "count", textContent: `Question ${n + 1} of ${FR.ROUNDS}` }), note,
          el("button", { className: "link", type: "button", textContent: "Skip", onclick: () => finish(q, null) })))));
    input.focus({ preventScroll: true });

    const ends = performance.now() + FR.SECONDS * 1000, needle = face.querySelector(".needle"), secs = face.querySelector("text");
    stopClock();
    const beat = () => {
      const left = Math.max(0, ends - performance.now()), s = Math.ceil(left / 1000);
      needle.style.transform = `rotate(${(180 * left) / (FR.SECONDS * 1000)}deg)`;
      secs.textContent = s;
      face.classList.toggle("low", s <= 5);
      if (!left) finish(q, null, true);
    };
    timer = setInterval(beat, 100); beat();
  }

  /* ---------- the flight after each answer ---------- */
  function finish(q, r, late) {
    stopClock();
    const before = FR.stopAt(game.distance);
    game.log.push({ id: q.id, q: q.text, a: r ? r.name : null, d: r ? r.flown : 0 });
    if (r) { game.used.add(r.key); game.distance += r.flown; }
    const last = game.log.length === FR.ROUNDS, stop = FR.stopAt(game.distance);
    if (last) save();
    const best = FR.rarest(q, 3, r && r.name);
    const head = r ? r.name : late ? "Time's up" : "Skipped";
    const sum = r ? `You're ${far(game.distance)} out.` : game.distance ? `You stay ${far(game.distance)} out.` : "You're still on the ground in Bellwood.";
    const passed = r && stop !== before ? `You've reached ${stop.name}, ${stop.about}.` : "";
    const next = el("button", { className: "main", textContent: last ? "See your result" : "Next question", onclick: () => (last ? results() : ask()) });
    // How close it came to the next rarity level, when it nearly made it.
    const above = r && FR.LEVELS[FR.LEVELS.indexOf(FR.levelOf(r.flown)) + 1];
    const near = above && above.from - r.flown <= 60 ? `Only ${far(above.from - r.flown)} short of ${above.name}.` : "";
    const total = el("p", { className: "gain" }), badge = el("p", { className: "badge" });
    const over = el("div", { className: "readout" + (head.length > 13 ? " long" : "") }, el("h2", { textContent: head }), r ? [total, badge] : null);
    const count = d => { // the level on the badge changes as the ship passes each gate
      total.textContent = "+" + far(d);
      const level = FR.levelOf(d);
      if (badge.textContent === level.name) return;
      badge.textContent = level.name; over.classList.remove(...FR.LEVELS.map(l => "tier-" + l.tier));
      badge.classList.remove("pop"); void badge.offsetWidth; badge.classList.add("pop"); over.classList.add("tier-" + level.tier);
    };
    const land = () => {
      counter = null;
      badge.classList.remove("pop"); // it only pops when the level changes
      if (r) count(r.flown);
      show("landed", el("section", { className: "landed rise" },
        el("div", {}, el("p", { className: "sum", textContent: sum }), near ? el("p", { className: "passed", textContent: near }) : null, passed ? el("p", { className: "passed", textContent: passed }) : null),
        el("div", {}, el("p", { className: "hint" }, "Some of the rarest answers to ", el("b", { textContent: `“${q.text}”` })),
          el("ul", { className: "rare" }, best.map(b => el("li", { className: "tier-" + tierOf(b.score * FR.PER_POINT) }, el("span", { textContent: b.name }), el("span", { className: "num", textContent: "+" + num(b.score * FR.PER_POINT) }))))),
        next), over);
      say(`${head}. ${r ? `${far(r.flown)}, ${levelName(r.flown)}. ` : ""}${sum} ${near} ${passed}`);
      next.focus({ preventScroll: true });
    };
    if (!r) return land();
    const skip = el("button", { className: "link", type: "button", textContent: "Skip the flight", onclick: () => Scene.flyTo(game.distance, land, true) });
    show("flight", el("div", { className: "skip" }, skip), over);
    skip.focus({ preventScroll: true });
    count(0); counter = { set: count, from: game.distance - r.flown };
    Scene.flyTo(game.distance, land);
  }

  function save() {
    const data = load();
    data.best = Math.max(data.best || 0, game.distance);
    if (game.daily) data.daily = { date: game.date, distance: game.distance, max: game.max, log: game.log };
    store(data);
  }

  /* ---------- result ---------- */
  function shareText() {
    const mark = { none: "⚫", low: "🔵", mid: "🟢", high: "🟠", top: "🟡" };
    return `Forge Run${game.daily ? " " + game.date : ""}: ${far(game.distance)}, reached ${FR.stopAt(game.distance).name}\n${game.log.map(x => mark[tierOf(x.d)]).join("")}`;
  }

  const range = level => {
    const next = FR.LEVELS[FR.LEVELS.indexOf(level) + 1];
    return !next ? `+${num(level.from)} and up` : level.from ? `+${num(level.from)} to +${num(next.from - FR.PER_POINT)}` : `under +${num(next.from)}`;
  };
  // Every accepted answer to one question, rarest first, with a search box.
  function allAnswers(leg, q) {
    const title = el("h2", { id: "asked", textContent: q.text }), list = el("div", { className: "groups" });
    const close = el("button", { className: "quiet", type: "button", textContent: "Close", onclick: () => box.close() });
    const find = el("input", { type: "text", autocomplete: "off", spellcheck: false, maxLength: 80, placeholder: "Check an answer" });
    find.setAttribute("aria-label", "Check an answer");
    const none = el("p", { className: "none" }); none.setAttribute("role", "status");
    const box = el("dialog", { className: "all" }, el("div", { className: "sheet" },
      el("header", {}, el("div", {}, title, el("p", { textContent: leg.a ? `You said ${leg.a}, worth +${num(leg.d)}.` : "You didn't answer this one." })), close),
      find, none, list));
    box.setAttribute("aria-labelledby", "asked");
    const fill = () => {
      const groups = FR.answers(q, find.value), text = find.value.trim();
      none.textContent = groups.length ? "" : `"${text}" isn't an answer to this one.`;
      list.replaceChildren(...groups.map(({ level, items }) => el("section", { className: "tier-" + level.tier },
        el("h3", {}, level.name, el("span", { textContent: " " + range(level) })),
        el("ul", {}, items.map(i => {
          const tag = i.name === leg.a ? "your answer" : i.name === q.example ? "the example" : i.nickname ? "by another name" : "";
          return el("li", { className: i.name === leg.a ? "mine" : "" }, el("span", {}, i.name, tag ? el("small", { textContent: ` (${tag})` }) : null), el("span", { className: "num", textContent: "+" + num(i.flown) }));
        })))));
      list.scrollTop = 0;
    };
    find.oninput = fill; fill();
    box.onclick = e => { if (e.target === box) box.close(); }; // a click outside the sheet
    box.onclose = () => box.remove();
    document.body.append(box); box.showModal(); close.focus({ preventScroll: true });
  }

  function results() {
    Scene.gates(false);
    const stop = FR.stopAt(game.distance);
    const copy = el("button", { className: "main", textContent: "Copy result" });
    copy.onclick = async () => {
      const text = shareText();
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch {
        const t = el("textarea", { value: text }); document.body.append(t); t.select();
        try { ok = document.execCommand("copy"); } catch { ok = false; } t.remove();
      }
      copy.textContent = ok ? "Copied" : "Copying is blocked here";
      say(copy.textContent);
      setTimeout(() => (copy.textContent = "Copy result"), 2000);
    };
    counter = null;
    show("end", el("section", { className: "end rise" },
      el("header", {}, el("h1", { textContent: game.distance >= FR.STOPS[1].from ? `You reached ${stop.name}` : game.distance ? "You left Bellwood behind" : "You never left Bellwood" }),
        el("p", { className: "total" }, el("b", { textContent: far(game.distance) }), ` out of a possible ${num(game.max)}`)),
      el("ol", { className: "log" }, game.log.map(x => {
        const fill = el("i"); fill.style.setProperty("--d", x.d / (100 * FR.PER_POINT));
        const q = FR.QUESTIONS.find(q => q.id === x.id || q.text === x.q); // runs saved before ids were kept have only the text
        return el("li", { className: "tier-" + tierOf(x.d) }, el("div", { className: "bar" }, fill), el("span", { className: "num", textContent: x.d ? "+" + num(x.d) : "0" }), el("span", { className: "level", textContent: levelName(x.d) }),
          el("b", { textContent: x.a || "No answer" }), el("span", { className: "q", textContent: x.q }),
          q ? el("button", { className: "link", type: "button", textContent: `See all ${q.items.length} answers`, onclick: () => allAnswers(x, q) }) : null);
      })),
      el("div", { className: "row" }, copy,
        el("button", { className: "quiet", textContent: "Play a random run", onclick: () => begin(false) }),
        el("button", { className: "quiet", textContent: "Back to start", onclick: home }),
        el("p", { className: "fine", textContent: "Distances are our estimate of how rare each answer is, not player statistics. Unofficial fan game with original artwork." }))));
    copy.focus({ preventScroll: true });
  }

  new ResizeObserver(() => Scene.inset(Math.min(deck.offsetHeight, innerHeight * 0.6))).observe(deck);
  Scene.begin(setRoute);
  home();
})();
