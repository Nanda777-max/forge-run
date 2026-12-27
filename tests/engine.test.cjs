// Run with: node --test tests/
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");

const code = ["data-aliens.js", "data-episodes.js", "data-questions.js", "engine.js"]
  .map(f => fs.readFileSync(path.join(__dirname, "..", f), "utf8")).join("\n");
const FR = vm.runInNewContext(code + "\nFR;");
const q = id => FR.QUESTIONS.find(x => x.id === id);
const ask = (id, text, used) => FR.judge(q(id), text, used);

test("every question has enough valid, sanely scored answers", () => {
  for (const x of FR.QUESTIONS) {
    assert.ok(x.items.length >= 8, `${x.id} has only ${x.items.length}`);
    for (const i of x.items) assert.ok(i.score >= 1 && i.score <= 100 && i.keys.length, `${x.id}: ${i.name}`);
    assert.equal(new Set(x.items.map(i => i.name)).size, x.items.length, `${x.id} has duplicate names`);
  }
});

test("no spelling points at two different answers in one question", () => {
  for (const x of FR.QUESTIONS) {
    const seen = new Map();
    for (const i of x.items) for (const k of i.keys) {
      assert.ok(!seen.has(k), `${x.id}: "${k}" is both ${seen.get(k)} and ${i.name}`);
      seen.set(k, i.name);
    }
  }
});

test("every listed answer is accepted as itself", () => {
  for (const x of FR.QUESTIONS) for (const i of x.items) for (const k of i.keys) {
    const r = FR.judge(x, k);
    assert.equal(r.status, "ok", `${x.id}: ${k}`);
    assert.equal(r.name, i.name, `${x.id}: ${k}`);
  }
});

test("spelling, case, spacing, accents and small typos are forgiven", () => {
  for (const [id, typed, name] of [
    ["os-alien", "  four ARMS ", "Four Arms"], ["os-alien", "gray matter", "Grey Matter"],
    ["os-alien", "benwolf", "Blitzwolfer"], ["os-alien", "heatblsat", "Heatblast"],
    ["af-alien", "humongousaur", "Humungousaur"], ["ua-alien", "jury rigg", "Juryrigg"],
    ["ov-alien", "worst", "The Worst"], ["ov-alien", "kickin hawk", "Kickin' Hawk"],
    ["planets", "Poiana Lüncas", "Poiana Luncas"], ["os-villain", "animo", "Dr. Animo"],
    ["af-episode", "war of the worlds part 2", "War of the Worlds"], ["ov-villain", "psychobos", "Dr. Psychobos"]
  ]) assert.equal(ask(id, typed).name, name, typed);
});

test("wrong, unsuitable, empty and repeated answers are told apart", () => {
  assert.equal(ask("os-alien", "pikachu").status, "unknown");
  assert.equal(ask("os-alien", " ?! ").status, "empty");
  assert.equal(ask("os-alien", "swampfire").status, "unsuitable");
  assert.equal(ask("letter-s", "heatblast").status, "unsuitable");
  assert.equal(ask("wielders", "ben 24").status, "unknown");
  const first = ask("any-alien", "toepick");
  assert.equal(first.status, "ok");
  assert.equal(ask("ov-alien", "toepick", new Set([first.key])).status, "used");
});

test("letter questions only accept a name that starts with that letter", () => {
  assert.equal(ask("letter-b", "benmummy").status, "ok");
  assert.equal(ask("letter-b", "snare-oh").status, "unsuitable");
  assert.equal(ask("letter-s", "snare-oh").status, "ok");
});

test("suggested answers to letter questions start with that letter", () => {
  for (const x of FR.QUESTIONS.filter(x => x.starts)) {
    for (const i of FR.rarest(x, 99)) assert.ok(x.starts.includes(FR.norm(i.name)[0]), `${x.id}: ${i.name}`);
  }
});

test("Ben 23's names only count in the question about Ben 23", () => {
  const his = new Set(q("ben23").items.map(i => i.name));
  assert.ok(his.has("Muck Amuck"));
  for (const x of FR.QUESTIONS) if (x.id !== "ben23") {
    for (const i of x.items) assert.ok(!(x.domain === "alien" && his.has(i.name)), `${x.id} includes ${i.name}`);
  }
  assert.equal(ask("shape", "goop").status, "ok");
  assert.equal(ask("shape", "muck amuck").status, "unsuitable");
  assert.equal(ask("ben23", "muck amuck").status, "ok");
  assert.equal(ask("ben23", "goop").status, "unsuitable");
});

test("nothing from the 2016 reboot is accepted", () => {
  const reboot = ["Weatherheads", "Clocktopus", "L.I.Z.A.", "Medusa Canon", "Sonitrain", "Eye of Wotan", "Titan Gauntlets", "Bruxa Puppet", "Adrenaland", "Okefenokee Swamp",
    "Greekin' Out", "Pancake Palace", "Twilight Falls", "Tiny Town Mini Putt", "Mammal Peaks", "Paris", "Rome", "Grand Canyon", "Hoover Dam", "Ben X", "Beast of Manchester", "The Mechanic",
    "Travis Willingham", "Keith David", "Max Mittelman", "Gunnar Sizemore", "Power Trip", "Versus the Universe", "Overflow", "Shock Rock", "Slapback", "Gax", "Surge", "Antitrix"].map(FR.norm);
  for (const x of FR.QUESTIONS) for (const i of x.items) for (const k of i.keys) assert.ok(!reboot.includes(k), `${x.id} accepts ${i.name}`);
});

test("random runs don't repeat a question for five runs", () => {
  for (const s of ["os", "af", "ua", "ov"]) assert.ok(FR.QUESTIONS.filter(x => x.show === s).length >= 14, s);
  for (let player = 0; player < 100; player++) {
    let seen = [];
    for (let n = 0; n < 12; n++) {
      const ids = FR.run(`p${player}r${n}`, seen).map(x => x.id);
      assert.ok(!ids.some(id => seen.includes(id)), `repeated: ${ids.filter(id => seen.includes(id))}`);
      seen = [...ids, ...seen].slice(0, 5 * FR.ROUNDS);
    }
  }
});

test("right answers that players found missing now count", () => {
  assert.equal(ask("ua-villain", "Merlinisapien").name, "Prisoner 775");
  for (const [id, typed] of [["ua-villain", "prisoner 775"], ["ua-new-villain", "merlinisapien"], ["villains", "merlinisapien"], ["ov-villain", "the rooters"], ["ov-villain", "incurseans"], ["species", "lenopan"], ["species", "detrovites"], ["plumbers", "servantis"]])
    assert.equal(ask(id, typed).status, "ok", `${id}: ${typed}`);
});

test("Eon and Ultimate Ben are human, so they aren't aliens", () => {
  for (const x of FR.QUESTIONS.filter(x => x.domain === "alien" && x.id !== "ultimates")) for (const i of x.items) assert.ok(!["Eon", "Ultimate Ben"].includes(i.name), `${x.id}: ${i.name}`);
  for (const x of FR.QUESTIONS.filter(x => x.domain === "species")) assert.ok(!x.items.some(i => i.name === "Chronian"), x.id);
  assert.equal(ask("ultimates", "ultimate ben").status, "ok");
  assert.equal(ask("ua-villain", "eon").status, "ok");
});

test("rarer answers fly further", () => {
  assert.ok(ask("os-alien", "spitter").flown > ask("os-alien", "heatblast").flown);
});

test("a run is repeatable, covers all four series and never repeats a kind", () => {
  const ids = s => FR.run(s).map(x => x.id).join();
  assert.equal(ids("2026-12-27"), ids("2026-12-27"));
  const seen = new Set(), orders = new Set();
  for (let d = 0; d < 2000; d++) {
    const run = FR.run("day" + d);
    assert.equal(run.length, 7);
    assert.equal(new Set(run.map(x => x.kind)).size, 7);
    for (const s of ["os", "af", "ua", "ov"]) assert.ok(run.some(x => x.show === s));
    run.forEach(x => seen.add(x.id));
    orders.add(run.map(x => x.id).join());
  }
  assert.equal(seen.size, FR.QUESTIONS.length, "some questions never come up");
  assert.ok(orders.size > 1900);
});

test("stops follow distance", () => {
  assert.equal(FR.stopAt(0).name, "Bellwood");
  assert.equal(FR.stopAt(2600).name, "Primus");
  assert.equal(FR.stopAt(FR.MAX).name, "the Forge of Creation");
});

test("the newer kinds of question accept what they should", () => {
  for (const [id, typed, status] of [
    ["os-ten", "xlr8", "ok"], ["os-ten", "cannonbolt", "unsuitable"], ["af-ten", "goop", "ok"],
    ["short", "rath", "ok"], ["short", "heatblast", "unsuitable"],
    ["title-one", "fame", "ok"], ["title-one", "hero time", "unsuitable"], ["title-ben", "ben again", "ok"],
    ["villains-back", "vilgax", "ok"], ["villains-back", "maltruant", "unsuitable"],
    ["planets-p", "petropia", "ok"], ["planets-p", "khoros", "unsuitable"],
    ["vehicles", "rust bucket", "ok"], ["gadgets", "omnitrix", "ok"], ["voices", "tara strong", "ok"], ["games", "cosmic destruction", "ok"],
    ["os-season1", "tourist trap", "ok"], ["os-season1", "ken 10", "unsuitable"], ["os-season4", "ken 10", "ok"], ["af-after", "primus", "ok"], ["af-war", "primus", "unsuitable"],
    ["ua-late", "simian says", "ok"], ["ua-early", "simian says", "unsuitable"], ["ov-new-villain", "malware", "ok"], ["ov-new-villain", "vilgax", "unsuitable"],
    ["os-place", "mt rushmore", "ok"], ["os-place", "undertown", "unsuitable"], ["dimaggio", "rath", "ok"], ["dimaggio", "swampfire", "unsuitable"],
    ["two-words", "big chill", "ok"], ["two-words", "ultimate big chill", "unsuitable"], ["double-letter", "goop", "ok"], ["double-letter", "rath", "unsuitable"],
    ["long-name", "humungousaur", "ok"], ["long-name", "swampfire", "unsuitable"], ["title-long", "and then there were 10", "unsuitable"], ["animo", "giant frog", "ok"]
  ]) assert.equal(ask(id, typed).status, status, `${id}: ${typed}`);
});
