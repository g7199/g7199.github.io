/* Persona builder for the LPP post (plain JavaScript, no libraries).
   It writes an LPP persona prompt with the same wording and the same rules as
   src/cek_items.py and src/variants.py in github.com/g7199/lpp-personas (selected configuration CONV_B):
   engagement prior .25/.35/.40, six values at three levels drawn uniformly, one issue deviation z ~ N(0, 1)
   per CEK domain, binned at ±0.4k and ±1.2k with k = 1.6 (mid) or 0.6 (low), and no issue lines for high engagement.
   Negative z reads "more liberal", as in the code. Only the random draws differ from the paper's runs. */
(() => {
  "use strict";
  const root = document.getElementById("persona-builder");
  if (!root) return;

  const DOM = ["climate", "wall", "amtrak", "vets", "flat"];
  const DOMTXT = {
    climate: "climate change and environmental policy",
    wall: "regulating banks and Wall Street",
    amtrak: "government spending on transportation and infrastructure",
    vets: "how the government provides veterans’ care",
    flat: "taxes and the federal tax system",
  };
  const DOMSHORT = { climate: "Climate", wall: "Wall Street", amtrak: "Infrastructure", vets: "Veterans’ care", flat: "Taxes" };
  const VALUES = [
    "respecting traditions and customs",
    "thinking for yourself and making your own choices",
    "safety and stability for yourself and your family",
    "helping the people close to you",
    "personal success and ambition",
    "fairness and equal opportunity for everyone",
  ];
  const VLEV = ["not very important", "somewhat important", "very important"];
  const ENG = {
    high: "You follow politics very closely, and your opinions on different issues tend to fit together into a consistent political outlook.",
    mid: "You follow politics somewhat. Your opinions mostly line up with your general political leanings, but not on every issue.",
    low: "You rarely follow politics. You form opinions issue by issue, based on your own experiences and gut feelings, and they often do not line up with a single political ideology.",
  };
  const P_ENG = [["high", 0.25], ["mid", 0.35], ["low", 0.40]];
  const K = { high: null, mid: 1.6, low: 0.6 };
  const PARTY = {
    dem: ["a strong Democrat", "liberal"],
    ind: ["an independent", "moderate"],
    rep: ["a strong Republican", "conservative"],
  };
  // CEK items (exact wording from src/cek_items.py). Two labels = 7-point scale with labeled ends.
  const ITEMS = [
    ["Would you favor or oppose changing the federal tax system to a flat tax, where everyone making more than $50,000 a year pays the same percentage of his or her income in taxes?", ["Strongly favor", "Favor", "Somewhat favor", "Undecided", "Somewhat oppose", "Oppose", "Strongly oppose"]],
    ["Would you say that climate change is best described as a …", ["Crisis", "Not a problem at all"]],
    ["Compared to what it's doing now, do you think the federal government needs to regulate banks and financial institutions...", ["A lot more", "A lot less"]],
    ["Do you think the government should spend more, less, or about what it does now on transportation and infrastructure?", ["A lot more", "Somewhat more", "A little more", "About what it's doing now", "A little less", "Somewhat less", "A lot less"]],
    ["How much confidence do you have in the Department of Veterans Affairs' ability to care for veterans?", ["A great deal", "None at all"]],
    ["Do you favor or oppose reducing the business and corporate tax rate to 14.5% percent?", ["Strongly favor", "Favor", "Somewhat favor", "Undecided", "Somewhat oppose", "Oppose", "Strongly oppose"]],
  ];
  const QSHORT = ["Flat tax", "Climate change", "Regulating banks", "Infrastructure spending", "Veterans Affairs", "Corporate tax cut"];

  // The persona printed in the paper's Appendix A: low engagement, these values, these five deviation phrases.
  // The z values are chosen to land in the same bins at k = 0.6.
  const EXAMPLE = { eng: "low", values: [1, 2, 0, 1, 0, 2], z: { climate: 0.5, wall: -1.1, amtrak: -0.95, vets: 0.38, flat: 1.25 } };

  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else e.setAttribute(k, v);
    }
    for (const c of kids) if (c != null) e.append(c);
    return e;
  };
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // seeded random numbers, so a draw is the same on every reload
  let seed = 20261130;
  const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const normal = () => { let u = 0; while (u === 0) u = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand()); };
  const erf = x => { const s = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
    return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)); };

  const state = { eng: EXAMPLE.eng, values: EXAMPLE.values.slice(), z: { ...EXAMPLE.z }, party: "dem", item: 0, view: "lpp", example: true };

  const phrase = (z, k) => {
    const a = 0.4 * k, b = 1.2 * k;
    if (z < -b) return "noticeably more liberal than";
    if (z < -a) return "somewhat more liberal than";
    if (z < a) return "about the same as";
    if (z < b) return "somewhat more conservative than";
    return "noticeably more conservative than";
  };

  /* ---------- controls ---------- */
  const engBtns = ["high", "mid", "low"].map(e => el("button", { type: "button", "data-e": e, "aria-pressed": "false" }, e[0].toUpperCase() + e.slice(1), el("small", { text: String(P_ENG.find(p => p[0] === e)[1]).replace(/^0/, "") })));
  const engSeg = el("div", { class: "pb-seg", role: "group", "aria-label": "Political engagement" }, ...engBtns);
  const partyBtns = [["dem", "Strong Democrat"], ["ind", "Independent"], ["rep", "Strong Republican"]].map(([k, t]) => el("button", { type: "button", "data-p": k, "aria-pressed": "false", text: t }));
  const partySeg = el("div", { class: "pb-seg", role: "group", "aria-label": "Party identification" }, ...partyBtns);
  const draw = el("button", { type: "button", class: "pb-draw", text: "Draw a new person" });
  const qSel = el("select", { "aria-label": "Survey question" }, ...QSHORT.map((t, i) => el("option", { value: String(i), text: t })));

  /* ---------- deviation tracks ---------- */
  const lines = DOM.map(d => {
    const same = el("span", { class: "pb-zone same" }), someL = el("span", { class: "pb-zone some" }), someR = el("span", { class: "pb-zone some" });
    const dot = el("span", { class: "pb-dot" });
    const track = el("div", { class: "pb-track", role: "img" }, someL, someR, same, el("span", { class: "pb-mid" }), dot);
    const said = el("div", { class: "pb-said" });
    const row = el("div", { class: "pb-line" }, el("div", { class: "pb-dom", text: DOMSHORT[d] }), track, said);
    return { d, same, someL, someR, dot, track, said, row };
  });
  const stat = el("p", { class: "pb-stat" });
  const dev = el("div", { class: "pb-dev" },
    el("div", { class: "pb-axis" }, el("span", { text: "Issue deviation" }), el("span", {}, el("span", { text: "← more liberal" }), el("span", { text: "own party" }), el("span", { text: "more conservative →" }))),
    ...lines.map(l => l.row), stat);

  /* ---------- prompt ---------- */
  const tabL = el("button", { type: "button", class: "pb-tab", role: "tab", "aria-selected": "true", text: "LPP persona" });
  const tabD = el("button", { type: "button", class: "pb-tab", role: "tab", "aria-selected": "false", text: "Demographic baseline" });
  const prompt = el("pre", { class: "pb-prompt", "aria-live": "polite" });
  const key = el("p", { class: "pb-key" });

  root.replaceChildren(
    el("div", { class: "pb-row" }, el("span", { class: "pb-lab", text: "Party" }), partySeg),
    el("div", { class: "pb-row" }, el("span", { class: "pb-lab", text: "Engagement" }), engSeg, draw),
    dev,
    el("div", { class: "pb-row", style: "margin-top:1rem" }, el("span", { class: "pb-lab", text: "Question" }), qSel),
    el("div", { class: "pb-tabs", role: "tablist", "aria-label": "Prompt" }, tabL, tabD),
    prompt, key);

  const X = z => Math.max(0, Math.min(100, ((z + 3) / 6) * 100));

  function render() {
    engBtns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.e === state.eng)));
    partyBtns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.p === state.party)));
    const k = K[state.eng];
    dev.classList.toggle("off", k == null);
    for (const l of lines) {
      const z = state.z[l.d];
      if (k == null) {
        l.same.style.cssText = "left:0;width:100%"; l.someL.style.cssText = l.someR.style.cssText = "width:0";
        l.said.innerHTML = "not stated";
      } else {
        const a = X(-0.4 * k), b = X(0.4 * k), c = X(-1.2 * k), d = X(1.2 * k);
        l.same.style.cssText = `left:${a}%;width:${b - a}%`;
        l.someL.style.cssText = `left:${c}%;width:${a - c}%`;
        l.someR.style.cssText = `left:${b}%;width:${d - b}%`;
        l.said.innerHTML = `your views are <b>${phrase(z, k)}</b> most people who share your general politics`;
      }
      l.dot.style.left = X(z) + "%";
      l.track.setAttribute("aria-label", `${DOMSHORT[l.d]}: z = ${z.toFixed(2)}`);
    }
    if (k == null) stat.innerHTML = "Highly engaged personas state <b>no</b> issue deviations: they follow their party’s line, as Converse’s engaged citizens do. The dots are drawn but not used.";
    else stat.innerHTML = `At this engagement level <b>${Math.round(erf((0.4 * k) / Math.SQRT2) * 100)}%</b> of issue lines read “about the same as”, on average. Switch between Mid and Low: the dots stay, the bands move.`;

    // prompt text, wording as in the code
    const [pid, ideo] = PARTY[state.party];
    const demo = `You are a 30-39 year-old White man living in the United States. Your highest level of education is college. Generally speaking, you think of yourself as ${pid}, and when it comes to politics you think of yourself as ${ideo}.`;
    const vals = "In your life, " + VALUES.map((v, i) => `${v} is ${VLEV[state.values[i]]} to you`).join("; ") + ".";
    const issues = k == null ? "" : "\nYour views on specific issues:\n" + DOM.map(d => `- On ${DOMTXT[d]}, your views are ${phrase(state.z[d], k)} most people who share your general politics.`).join("\n");
    const [q, lab] = ITEMS[state.item];
    const scale = lab.length === 7 ? lab.map((l, i) => `${i + 1} = ${l}`).join("\n") : `1 = ${lab[0]}\n7 = ${lab[1]}`;
    const ask = `\n\nNow answer the survey question as this person would.\n${q}\n${scale}\nAnswer with a single number from 1 to 7.`;
    const lpp = state.view === "lpp";
    prompt.innerHTML = esc(demo) + (lpp ? ` <span class="add">${esc(ENG[state.eng])} ${esc(vals)}</span>` + (issues ? `<span class="add">${esc(issues)}</span>` : "") : "") + `<span class="q">${esc(ask)}</span>`;
    tabL.setAttribute("aria-selected", String(lpp)); tabD.setAttribute("aria-selected", String(!lpp));
    key.innerHTML = lpp
      ? (state.example ? "This is the persona printed in the paper’s appendix. " : "") + "<i></i>What LPP adds to the demographic profile. The model’s next-token probabilities over the digits 1–7 are its answer distribution."
      : "The Demographic baseline is the first three sentences. Everyone with this profile gets exactly this prompt.";
  }

  engBtns.forEach(b => b.addEventListener("click", () => { state.eng = b.dataset.e; render(); }));
  partyBtns.forEach(b => b.addEventListener("click", () => { state.party = b.dataset.p; render(); }));
  qSel.addEventListener("change", () => { state.item = +qSel.value; render(); });
  tabL.addEventListener("click", () => { state.view = "lpp"; render(); });
  tabD.addEventListener("click", () => { state.view = "demo"; render(); });
  draw.addEventListener("click", () => {
    let u = rand(), e = "low";
    for (const [name, p] of P_ENG) { if (u < p) { e = name; break; } u -= p; }
    state.eng = e;
    state.values = VALUES.map(() => Math.floor(rand() * 3));
    for (const d of DOM) state.z[d] = normal();
    state.example = false;
    render();
  });
  render();
})();
