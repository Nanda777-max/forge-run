// Game rules with no page code, so they can be tested in Node.
var FR = (function () {
  const ROUNDS = 7;
  const SECONDS = 25;
  const PER_POINT = 10; // a score of 1 to 100 becomes 10 to 1,000 light-years

  const STOPS = [
    { from: 0, name: "Bellwood", about: "Ben's home town" },
    { from: 1200, name: "the Chimeran Hammer", about: "Vilgax's warship" },
    { from: 2600, name: "Primus", about: "the planet that stores the Omnitrix's DNA" },
    { from: 4200, name: "Anur Transyl", about: "the spooky home of Frankenstrike and Whampire" },
    { from: 5600, name: "the Forge of Creation", about: "where Alien X's species comes from" }
  ];
  const MAX = ROUNDS * 100 * PER_POINT;
  // How rare one answer is, by the light-years it's worth.
  const LEVELS = [
    { from: 0, name: "Sidekick", tier: "low" },
    { from: 300, name: "Hero", tier: "mid" },
    { from: 600, name: "Ultimate", tier: "high" },
    { from: 800, name: "Master Control", tier: "top" }
  ];

  const norm = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

  // Every spelling that should count as this answer.
  function keysFor(names) {
    const keys = new Set();
    for (const n of names) {
      keys.add(norm(n));
      const short = n.replace(/^(the|dr\.?|mr\.?|sir|magister|proctor)\s+/i, "");
      if (short !== n) keys.add(norm(short));
    }
    keys.delete("");
    return [...keys];
  }

  const parseList = str => str.split(";").map(e => {
    const m = e.trim().match(/^(.*?) (\d+)(?:=(.*))?$/);
    if (!m) throw new Error("Bad list entry: " + e);
    return { name: m[1], score: +m[2], keys: keysFor([m[1], ...(m[3] ? m[3].split(",") : [])]) };
  });

  const alienItem = a => ({ name: a.name, score: a.score, keys: keysFor([a.name, ...a.aka]), alien: a });
  const allAliens = FR_ALIENS.map(alienItem);

  function speciesItems() {
    const bySpecies = new Map();
    for (const a of FR_ALIENS) {
      if (!a.species) continue;
      const score = Math.min(98, a.score + 20);
      if (!bySpecies.has(a.species) || bySpecies.get(a.species) > score) bySpecies.set(a.species, score);
    }
    const plural = n => [n, n + "s"];
    return [...bySpecies].map(([name, score]) => ({ name, score, keys: keysFor(plural(name)) }))
      .concat(parseList(FR_LISTS.extraSpecies).map(i => ({ ...i, keys: [...new Set(i.keys.flatMap(k => [k, k + "s"]))] })));
  }

  // One or more lists joined; someone in several lists keeps their easiest score.
  function listItems(names, inAtLeast = 1) {
    const all = new Map();
    for (const n of names.split(" ")) for (const i of parseList(FR_LISTS[n])) {
      const was = all.get(i.name);
      all.set(i.name, was
        ? { ...was, score: Math.min(was.score, i.score), keys: [...new Set([...was.keys, ...i.keys])], lists: was.lists + 1 }
        : { ...i, lists: 1 });
    }
    return [...all.values()].filter(i => i.lists >= inAtLeast);
  }

  function build(q) {
    let items, domain;
    if (q.aliens) {
      const f = q.aliens, named = f.names && f.names.split(";");
      domain = "alien";
      const lost = (named || []).find(n => !allAliens.some(i => i.name === n));
      if (lost) throw new Error(`${q.id}: no alien called ${lost}`);
      items = allAliens.filter(({ name, alien: a }) =>
        (!named || named.includes(name)) &&
        (!q.most || norm(name).length <= q.most) &&
        // Ben 23's names are the same aliens renamed, so they only count when a question asks for them.
        (a.group !== "hero" || f.group === "hero") &&
        // Ultimate Ben is an ultimate form, but he's human, not an alien.
        (!a.human || f.group === "ultimate") &&
        (!f.show || (a.show === f.show && a.group !== "nemetrix")) &&
        (!f.group || a.group === f.group) &&
        (!f.power || a.powers.includes(f.power)));
    } else if (q.episodes) {
      domain = "episode";
      let titles = q.episodes.split(" ").flatMap(s => FR_EPISODES[s]);
      if (q.between) {
        const [from, to] = q.between.map(t => titles.findIndex(([name]) => name === t));
        if (from < 0 || to < from) throw new Error(`${q.id}: bad stretch of episodes`);
        titles = titles.slice(from, to + 1);
      }
      items = titles.map(([name, score]) => ({ name, score, keys: keysFor([name]) }));
    } else if (q.species) {
      domain = "species";
      items = speciesItems();
    } else {
      domain = q.domain || (q.list === "planets" ? "planet" : "character");
      items = listItems(q.list, q.inAtLeast);
    }
    if (q.only) {
      const wanted = q.only.split(";"), lost = wanted.find(n => !items.some(i => i.name === n));
      if (lost) throw new Error(`${q.id}: no answer called ${lost}`);
      items = items.filter(i => wanted.includes(i.name));
    }
    if (q.titled) items = items.filter(i => q.titled.test(i.name));
    if (q.starts) {
      items = items.map(i => ({ ...i, keys: i.keys.filter(k => q.starts.includes(k[0])) })).filter(i => i.keys.length);
    }
    // The example shown with the question: the easiest answer, unless `like` names a clearer one.
    const example = q.like || items.filter(i => fits(q, i)).reduce((a, b) => (b.score < a.score ? b : a)).name;
    if (!items.some(i => i.name === example)) throw new Error(`${q.id}: the example ${example} isn't an answer`);
    return { ...q, domain, items, example };
  }
  // In letter questions a nickname can count while the usual name starts with something else.
  function fits(q, item) { return !q.starts || q.starts.includes(norm(item.name)[0]); }

  const QUESTIONS = [...FR_QUESTIONS, ...FR_MORE_QUESTIONS].map(build);

  // Real names per domain, so a real but unsuitable answer gets a useful reply.
  const known = {};
  for (const q of QUESTIONS) {
    const m = (known[q.domain] ??= new Map());
    for (const i of q.items) for (const k of i.keys) if (!m.has(k)) m.set(k, i.name);
  }
  for (const i of allAliens) for (const k of i.keys) if (!known.alien.has(k)) known.alien.set(k, i.name);

  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev2 = [], prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) {
        const same = a[i - 1] === b[j - 1];
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (same ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prev2[j - 2] + 1);
      }
      prev2 = prev; prev = row;
    }
    return prev[b.length];
  }
  const allowance = len => (len < 5 ? 0 : len < 9 ? 1 : len < 14 ? 2 : 3);
  const digits = s => s.replace(/\D/g, "");

  // status: "ok" | "used" | "unsuitable" | "unknown" | "empty"
  function judge(q, text, used) {
    const typed = norm(text);
    if (!typed) return { status: "empty" };
    const tries = [typed];
    if (/^the/.test(typed) && typed.length > 6) tries.push(typed.slice(3));
    if (q.domain === "episode") tries.push(typed.replace(/part(1|2|one|two)$/, ""));
    let hit = null;
    for (const t of tries) hit ??= q.items.find(i => i.keys.includes(t)) || null;
    if (!hit) {
      for (const t of tries) if (known[q.domain].has(t)) return { status: "unsuitable", name: known[q.domain].get(t) };
      let best = Infinity, tie = false;
      for (const i of q.items) for (const k of i.keys) {
        const max = Math.min(allowance(typed.length), allowance(k.length));
        if (!max || digits(k) !== digits(typed)) continue;
        const d = distance(typed, k, max);
        if (d > max) continue;
        if (d < best) { best = d; hit = i; tie = false; } else if (d === best && i !== hit) tie = true;
      }
      if (tie) hit = null;
    }
    if (!hit) return { status: "unknown" };
    if (used && used.has(q.domain + ":" + hit.name)) return { status: "used", name: hit.name };
    return { status: "ok", name: hit.name, score: hit.score, flown: hit.score * PER_POINT, key: q.domain + ":" + hit.name };
  }

  // A guess during a run: like judge, but the example on screen is already taken.
  function guess(q, text, used) {
    const r = judge(q, text, used);
    return r.status === "ok" && r.name === q.example ? { status: "example", name: r.name } : r;
  }

  function rng(seedText) {
    let h = 1779033703;
    for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 3432918353), h = (h << 13) | (h >>> 19);
    return () => {
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rand) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  const SLOTS = ["os", "af", "ua", "ov", "all", "all", "all"];

  // Today's run is dealt from a deck per series. A dealt question goes to the bottom, so it can't come back until
  // the rest of its deck has been dealt. Every day since DAY_ONE is dealt in order, so everyone gets the same runs.
  const DAY_ONE = Date.UTC(2026, 11, 28);
  const decks = {}, days = [];
  for (const batch of [FR_MORE_QUESTIONS, FR_QUESTIONS]) { // new questions first
    const ids = new Set(batch.map(q => q.id));
    const order = QUESTIONS.filter(q => ids.has(q.id)).map(q => [rng(q.id)(), q]).sort((a, b) => a[0] - b[0]);
    for (const [, q] of order) (decks[q.show] ??= []).push(q);
  }
  function dayNumber(date) {
    const [y, m, d] = date.split("-");
    return Math.max(0, Math.round((Date.UTC(y, m - 1, d) - DAY_ONE) / 864e5));
  }
  function dealt(day) {
    while (days.length <= day) {
      const kinds = {}, count = q => kinds[q.kind] || 0;
      days.push(SLOTS.map(show => {
        // Look a few cards down for a kind today doesn't have yet. Two of a kind at most.
        const deck = decks[show], q = deck.slice(0, 5).find(q => !count(q)) || deck.find(q => count(q) < 2);
        deck.splice(deck.indexOf(q), 1); deck.push(q);
        kinds[q.kind] = count(q) + 1;
        return q;
      }));
    }
    return days[day];
  }
  const daily = date => shuffle(dealt(dayNumber(date)), rng(date));
  // Question ids in today's run and the runs of the next two weeks, which random runs stay away from.
  const upcoming = date => Array.from({ length: 15 }, (_, i) => dealt(dayNumber(date) + i).map(q => q.id)).flat();

  // A random run: one question from each series plus three general ones, never two of the same kind.
  // skip: question ids to leave out where possible.
  function run(seedText, skip = []) {
    const rand = rng(seedText), kinds = new Set(), picked = [];
    const take = show => {
      const open = shuffle(QUESTIONS.filter(q => q.show === show && !kinds.has(q.kind)), rand);
      const q = open.find(q => !skip.includes(q.id)) || open[0];
      kinds.add(q.kind); picked.push(q);
    };
    SLOTS.forEach(take);
    return shuffle(picked, rand);
  }

  const dateKey = (d = new Date()) =>
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const stopAt = distance => STOPS.reduce((p, x) => (distance >= x.from ? x : p));
  const levelOf = flown => LEVELS.reduce((l, x) => (flown >= x.from ? x : l));
  // Every accepted answer in groups, rarest level first. `find` keeps those with that text in any accepted
  // spelling, or failing that the answer the game would take it for, typos and all.
  function answers(q, find = "") {
    const want = norm(find);
    let some = q.items.filter(i => !want || norm(i.name).includes(want) || i.keys.some(k => k.includes(want)));
    if (!some.length) { const r = judge(q, find); some = q.items.filter(i => r.status === "ok" && i.name === r.name); }
    const all = some
      .map(i => ({ name: i.name, flown: i.score * PER_POINT, nickname: !fits(q, i) }))
      .sort((a, b) => b.flown - a.flown || a.name.localeCompare(b.name));
    return LEVELS.map(level => ({ level, items: all.filter(i => levelOf(i.flown) === level) })).filter(g => g.items.length).reverse();
  }
  const rarest = (q, n, not) => q.items
    .filter(i => i.name !== not && fits(q, i)) // nicknames count, but make odd hints
    .sort((a, b) => b.score - a.score).slice(0, n);

  return { ROUNDS, SECONDS, PER_POINT, MAX, STOPS, LEVELS, QUESTIONS, norm, judge, guess, run, daily, upcoming, dateKey, stopAt, levelOf, rarest, answers };
})();
