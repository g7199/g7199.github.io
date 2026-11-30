// The home page easter egg. The bird on the wall in the portrait is my "co-author"; it glows faintly, and
// poking it opens a small game, Rebuttal. You fly the chough; it answers
// Reviewer 2 with citations on its own. Every answered round raises the score, reject → accept, while the
// comments come thicker. Three hits and the paper is out. Winning shows a line to get in touch.
// No libraries: everything is drawn on a canvas in the site's ink, grays and its one warm signal.
(() => {
  const fig = document.querySelector(".portrait");
  const img = fig && fig.querySelector(".portrait-photo");
  if (!img) return;

  // where the bird sits in the photo, as fractions of the full image; chough-cutout.png is exactly this box
  const BIRD = { x: 267 / 1200, y: 1086 / 1600, w: 58 / 1200, h: 80 / 1600 };

  // ---------- the bird in the photo: a soft glow along its outline, and a button on top ----------

  const glow = document.createElement("img");
  glow.className = "chough-glow";
  glow.src = img.getAttribute("src").replace(/portrait-\d+\.jpg$/, "chough-cutout.png");
  glow.alt = "";
  glow.setAttribute("aria-hidden", "true");
  fig.append(glow);

  const spot = document.createElement("button");
  spot.type = "button";
  spot.className = "chough-spot";
  spot.setAttribute("aria-label", "Poke the co-author on the wall (opens a small game)");
  fig.append(spot);
  spot.addEventListener("click", () => openGame());

  // follow the bird wherever object-fit: cover has cropped the photo
  function place() {
    const W = img.clientWidth, H = img.clientHeight;
    if (!W || !H) return;
    const nw = img.naturalWidth || 1200, nh = img.naturalHeight || 1600;
    const s = Math.max(W / nw, H / nh), dw = nw * s, dh = nh * s;
    const pos = getComputedStyle(img).objectPosition.split(" ").map((v) => parseFloat(v) / 100);
    const ox = img.offsetLeft + (W - dw) * (Number.isFinite(pos[0]) ? pos[0] : 0.5);
    const oy = img.offsetTop + (H - dh) * (Number.isFinite(pos[1]) ? pos[1] : 0.5);
    const x = ox + BIRD.x * dw, y = oy + BIRD.y * dh, w = BIRD.w * dw, h = BIRD.h * dh;
    Object.assign(glow.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
    Object.assign(spot.style, { left: x + w / 2 + "px", top: y + h / 2 + "px" });
  }
  if (img.complete) place();
  img.addEventListener("load", place);
  if ("ResizeObserver" in window) new ResizeObserver(place).observe(img);
  else window.addEventListener("resize", place);

  console.log("%cThere is a co-author on the wall in the photo. It does not like being poked.", "font-family: ui-monospace, Menlo, monospace; color: #474747");

  // ---------- the game ----------

  let game = null;
  function openGame() {
    if (!game) game = makeGame();
    game.open();
  }

  function makeGame() {
    // the knobs: hits Reviewer 2 needs per round, and how many comments you may take
    const HP = [60, 75, 90, 110];
    const LIVES = 3;
    const SCORES = ["reject", "weak reject", "borderline", "weak accept", "accept"];

    const INK = "#111111", INK2 = "#474747", MUTED = "#696969", RULE = "#e2e2e2", RULE2 = "#c4c4c4", SIGNAL = "#d06d00";
    const MONO = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    const SANS = '"Schibsted Grotesk", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const FOE_FONT = "500 12px " + MONO, SHOT_FONT = "600 11px " + MONO;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = () => window.matchMedia("(pointer: coarse)").matches;

    const email = document.querySelector('.contact a[href^="mailto:"]');
    const linkedin = document.querySelector('.contact a[href*="linkedin."]');

    const dlg = document.createElement("dialog");
    dlg.className = "game";
    dlg.setAttribute("aria-labelledby", "game-title");
    dlg.innerHTML =
      '<div class="game-head"><h2 id="game-title">Rebuttal</h2><button type="button" class="game-close">Close</button></div>' +
      '<p class="game-lede">Reviewer 2 has comments. Dodge them; my co-author answers with citations.' +
      " Raise the score from reject to accept. " + LIVES + " hits and the paper is out.</p>" +
      '<canvas class="game-canvas" aria-label="Game area. Reviewer 2 sits at the top and sends comments down; the chough flies below and fires citations up."></canvas>' +
      '<p class="game-hud"><span>score <b class="game-score">1</b>/5 <span class="game-score-name">reject</span></span>' +
      '<span class="game-strikes">hits' + "<i></i>".repeat(LIVES) + '</span><span class="game-time">0:00</span></p>' +
      '<div class="game-end" aria-live="polite" hidden></div>' +
      '<div class="game-foot"><span class="game-keys"></span><button type="button" class="game-btn">Start</button></div>';
    document.body.append(dlg);

    const cv = dlg.querySelector("canvas"), ctx = cv.getContext("2d");
    const $ = (s) => dlg.querySelector(s);
    const scoreEl = $(".game-score"), scoreName = $(".game-score-name"), timeEl = $(".game-time");
    const pips = [...dlg.querySelectorAll(".game-strikes i")];
    const endBox = $(".game-end"), btn = $(".game-btn"), keysEl = $(".game-keys");

    let W = 600, H = 360;
    let state = "ready"; // ready, playing, paused, won, lost
    let t = 0, round = 0, progress = 0, hits = 0, cite = 0, fireIn = 0, banner = null, sweep = 0;
    let shots = [], foes = [], pops = [], emit = [];
    let raf = 0, last = 0, target = null, drag = null, shown = "";
    const keys = { left: false, right: false, up: false, down: false, slow: false };
    const P = { x: 300, y: 300, vx: 0, inv: 0, flap: 0 };
    const PAD = 12;
    const B = { x: 300, y: 16, w: 180, h: 44, flash: 0, phase: 0 };

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const clock = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
    const pick = (a) => a[Math.floor(Math.random() * a.length)];

    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(280, cv.clientWidth || 600);
      H = Math.max(300, cv.clientHeight || 360);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fitReviewer();
      P.x = clamp(P.x, 16, W - 16);
      P.y = clamp(P.y, H * 0.42, H - 22);
    }
    if ("ResizeObserver" in window) new ResizeObserver(() => { size(); draw(); }).observe(cv);

    // ----- Reviewer 2's comments, one pattern per round -----

    function shoot(text, x, y, vx, vy) {
      ctx.font = FOE_FONT;
      foes.push({ text, x, y, vx, vy, w: ctx.measureText(text).width });
    }
    function aimed(text, speed, spread = 0) {
      const a = Math.atan2(P.y - (B.y + B.h), P.x - B.x) + spread;
      shoot(text, B.x, B.y + B.h + 8, Math.cos(a) * speed, Math.sin(a) * speed);
    }
    function fan(text, n, width, speed) {
      for (let i = 0; i < n; i++) aimed(text, speed, (i - (n - 1) / 2) * (width / Math.max(1, n - 1)));
    }
    const ROUNDS = [
      [ // reject → weak reject: single questions, aimed
        { every: 0.7, fn: () => aimed(pick(["typo", "unclear", "why?", "cite me", "grammar", "fig. 3?"]), 185) },
        { every: 2.0, fn: () => fan("minor", 3, 0.55, 145) },
      ],
      [ // weak reject → borderline: fans
        { every: 1.0, fn: () => fan("unclear", 5, 1.0, 150) },
        { every: 1.4, fn: () => aimed("novelty?", 235) },
      ],
      [ // borderline → weak accept: a rain of missing baselines
        { every: 0.34, scale: true, fn: () => shoot("missing baseline", 40 + Math.random() * (W - 80), -8, 0, 130 + Math.random() * 55) },
        { every: 1.2, fn: () => aimed("more ablations", 200) },
      ],
      [ // weak accept → accept: a sweeping stream, and rings
        { every: 0.09, fn: () => {
          if (sweep++ % 11 >= 7) return; // a gap in every stretch of the curve, to slip through
          const a = Math.PI / 2 + Math.sin(t * 1.6) * 1.05;
          shoot("reject", B.x, B.y + B.h + 8, Math.cos(a) * 135, Math.sin(a) * 135);
        } },
        { every: 2.4, fn: () => {
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2 + t;
            shoot("no", B.x, B.y + B.h / 2, Math.cos(a) * 110, Math.sin(a) * 110);
          }
        } },
      ],
    ];
    function startRound(i) {
      round = i;
      progress = 0;
      sweep = 0;
      emit = ROUNDS[i].map((e) => ({ ...e, next: 0.6 + Math.random() * e.every }));
    }

    // ----- state -----

    function reset() {
      t = 0; hits = 0; cite = 0; fireIn = 0; banner = null;
      shots = []; foes = []; pops = [];
      P.x = W / 2; P.y = H - 60; P.inv = 0; target = null; drag = null;
      B.x = W / 2; B.phase = 0; B.flash = 0;
      startRound(0);
      endBox.hidden = true;
    }
    function hint() {
      const move = coarse() ? "drag to fly" : "arrows or mouse to fly · Shift for precise";
      const space = state === "playing" ? "Space to pause" : state === "paused" ? "Space to resume" : "Space to start";
      keysEl.textContent = coarse() ? move : move + " · " + space;
    }
    function pause() {
      state = "paused";
      btn.textContent = "Resume";
      hint();
    }
    function primary() {
      if (state === "playing") pause();
      else if (state === "paused") { state = "playing"; btn.textContent = "Pause"; }
      else { reset(); state = "playing"; btn.textContent = "Pause"; }
      hint();
      hud();
    }
    function finish(won) {
      state = won ? "won" : "lost";
      B.flash = 0;
      const time = clock(t);
      if (won) {
        const subject = encodeURIComponent("Reviewer 2 accepted, in " + time);
        const mail = email ? '<a href="' + email.getAttribute("href").split("?")[0] + "?subject=" + subject + '">by email</a>' : "";
        const li = linkedin ? '<a href="' + linkedin.href + '">on LinkedIn</a>' : "";
        const ways = [mail, li].filter(Boolean).join(" or ");
        endBox.innerHTML =
          '<p><span class="fig-label">Decision</span> <b>Accept.</b> Reviewer 2 raised the score to accept in ' + time +
          (hits ? ", and you took " + hits + " comment" + (hits > 1 ? "s" : "") + " on the way." : " without taking a single comment.") +
          " That almost never happens.</p>" +
          "<p>Tell me your time" + (ways ? " " + ways : "") + ". If you are in Zürich, the coffee is on me.</p>";
        btn.textContent = "Play again";
      } else {
        endBox.innerHTML =
          '<p><span class="fig-label">Decision</span> <b>Reject.</b> The score stopped at ' + (round + 1) + " (" + SCORES[round] +
          "). Reviewer 2 stands by the review.</p><p>Every good paper gets rejected at least once. Resubmit?</p>";
        btn.textContent = "Resubmit";
      }
      endBox.hidden = false;
      hint();
      hud();
    }

    // ----- one step of play -----

    function overlaps(f, r) {
      const cx = f.x, cy = f.y - 4, hw = f.w / 2 - 1, hh = 5;
      const nx = clamp(P.x, cx - hw, cx + hw), ny = clamp(P.y, cy - hh, cy + hh);
      return (P.x - nx) ** 2 + (P.y - ny) ** 2 < r * r;
    }

    function step(dt) {
      t += dt;

      // the chough
      const speed = keys.slow ? 140 : 300;
      const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      const ox = P.x;
      if (kx || ky) {
        const n = Math.hypot(kx, ky);
        P.x += (kx / n) * speed * dt;
        P.y += (ky / n) * speed * dt;
        target = null;
      } else if (target) {
        const dx = target.x - P.x, dy = target.y - P.y, d = Math.hypot(dx, dy);
        const m = Math.min(d, 520 * dt);
        if (d > 0.5) { P.x += (dx / d) * m; P.y += (dy / d) * m; }
      }
      P.x = clamp(P.x, 16, W - 16);
      P.y = clamp(P.y, H * 0.42, H - 22);
      P.vx = (P.x - ox) / Math.max(dt, 1e-3);
      if (P.inv > 0) P.inv = Math.max(0, P.inv - dt);

      // Reviewer 2 paces along the top
      B.phase += dt * (0.6 + round * 0.15);
      B.x = W / 2 + Math.sin(B.phase) * (W / 2 - B.w / 2 - 12);
      if (B.flash > 0) B.flash = Math.max(0, B.flash - dt);

      // citations, on their own
      fireIn -= dt;
      if (fireIn <= 0) {
        cite++;
        shots.push({ x: P.x + 10, y: P.y - 16, text: "[" + cite + "]" });
        fireIn = 0.2;
      }
      for (const s of shots) {
        s.y -= 540 * dt;
        if (!banner && s.y < B.y + B.h && s.y > B.y - 6 && Math.abs(s.x - B.x) < B.w / 2) {
          s.done = true;
          B.flash = 0.08;
          if (++progress >= HP[round]) clearRound();
        } else if (s.y < -20) s.done = true;
      }
      shots = shots.filter((s) => !s.done);

      // comments
      if (!banner) {
        for (const e of emit) {
          e.next -= dt;
          if (e.next <= 0) {
            e.fn();
            e.next += e.every * (e.scale ? 600 / W : 1);
          }
        }
      } else if ((banner.t -= dt) <= 0) {
        banner = null;
      }
      for (const f of foes) {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.y > H + 20 || f.y < -40 || f.x < -120 || f.x > W + 120) f.done = true;
        else if (P.inv <= 0 && state === "playing" && overlaps(f, 5)) {
          f.done = true;
          hits++;
          P.inv = 1.6;
          pops.push({ x: P.x, y: P.y - 20, text: f.text, c: SIGNAL, t: 0 });
          for (const g of foes) if (Math.hypot(g.x - P.x, g.y - P.y) < 70) g.done = true;
          if (hits >= LIVES) finish(false);
        }
      }
      foes = foes.filter((f) => !f.done);
    }

    function clearRound() {
      for (const f of foes) pops.push({ x: f.x, y: f.y, text: f.text, c: RULE2, t: 0 });
      foes = [];
      if (round + 1 >= ROUNDS.length) {
        finish(true);
        return;
      }
      startRound(round + 1);
      banner = { t: 1.6, text: "Score " + (round + 1) + ": " + SCORES[round] };
    }

    function hud() {
      const s = round + "|" + hits + "|" + Math.floor(t) + "|" + state;
      if (s === shown) return;
      shown = s;
      const score = state === "won" ? 5 : round + 1;
      scoreEl.textContent = score;
      scoreName.textContent = SCORES[score - 1];
      pips.forEach((p, i) => p.classList.toggle("on", i < hits));
      timeEl.textContent = clock(t);
    }

    // ----- drawing -----

    function scenery() {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);
      // the sun rays of the photo, very faint
      ctx.strokeStyle = "rgba(17, 17, 17, 0.045)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const a of [-0.55, -0.32, -0.12, 0.05, 0.22, 0.4]) {
        ctx.moveTo(W * 0.62, -30);
        ctx.lineTo(W * 0.62 + Math.sin(a) * H * 2, -30 + Math.cos(a) * H * 2);
      }
      ctx.stroke();
      // the peaks, as one gray line
      const pts = [[0, 0.62], [0.07, 0.56], [0.15, 0.47], [0.21, 0.5], [0.28, 0.57], [0.35, 0.53], [0.41, 0.47], [0.46, 0.49],
        [0.51, 0.44], [0.56, 0.51], [0.63, 0.58], [0.68, 0.47], [0.75, 0.41], [0.82, 0.43], [0.88, 0.39], [0.94, 0.45], [1, 0.47]];
      ctx.strokeStyle = RULE2;
      ctx.lineWidth = 1.25;
      ctx.lineJoin = "round";
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * W, y * H) : ctx.moveTo(x * W, y * H)));
      ctx.stroke();
    }

    // size the box to its text, with even room on every side
    function fitReviewer() {
      ctx.font = "600 12px " + MONO;
      let w = ctx.measureText("Reviewer 2").width;
      ctx.font = "500 11px " + MONO;
      for (const name of SCORES) w = Math.max(w, ctx.measureText("score 5 · " + name).width);
      B.w = Math.ceil(w) + 2 * PAD;
      B.h = 12 + 6 + 11 + 2 * PAD - 2;
    }

    function reviewer() {
      const x = B.x - B.w / 2, y = B.y;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x, y, B.w, B.h);
      ctx.strokeStyle = B.flash > 0 ? SIGNAL : INK;
      ctx.lineWidth = B.flash > 0 ? 2 : 1;
      ctx.strokeRect(x + 0.5, y + 0.5, B.w - 1, B.h - 1);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = INK;
      ctx.font = "600 12px " + MONO;
      ctx.fillText("Reviewer 2", x + PAD, y + PAD + 9);
      ctx.fillStyle = MUTED;
      ctx.font = "500 11px " + MONO;
      const score = state === "won" ? 5 : round + 1;
      ctx.fillText("score " + score + " · " + SCORES[score - 1], x + PAD, y + PAD + 9 + 17);
      // how far this round's answer has come: a thin bar under the box
      const f = state === "won" ? 1 : progress / HP[round];
      ctx.fillStyle = RULE;
      ctx.fillRect(x, y + B.h + 5, B.w, 2);
      ctx.fillStyle = INK;
      ctx.fillRect(x, y + B.h + 5, B.w * f, 2);
    }

    function chough() {
      if (P.inv > 0 && !reduce && Math.floor(P.inv * 12) % 2) return;
      const dir = P.vx < -20 ? -1 : 1;
      const flap = reduce ? 0 : Math.sin(P.flap);
      ctx.save();
      ctx.translate(P.x, P.y);
      ctx.scale(dir, 1);
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.moveTo(-10, -1); ctx.lineTo(-26, 3); ctx.lineTo(-23, 8); ctx.lineTo(-9, 5); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 0, 14, 8.5, -0.1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(11, -7, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = SIGNAL; // the beak, yellow in life
      ctx.beginPath(); ctx.moveTo(17, -9); ctx.lineTo(25, -6.5); ctx.lineTo(17, -4.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(13, -8.5, 1.5, 0, Math.PI * 2); ctx.fill();
      // the wing, beating
      ctx.fillStyle = "#2b2b2b";
      ctx.beginPath();
      ctx.moveTo(-6, -3);
      ctx.quadraticCurveTo(-2, -12 - 9 * flap, 9, -16 - 11 * flap);
      ctx.quadraticCurveTo(5, -6, 6, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function veil(title, sub, hint2) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = INK;
      ctx.font = "700 24px " + SANS;
      ctx.fillText(title, W / 2, H / 2 - 22);
      ctx.fillStyle = INK2;
      ctx.font = "400 15px " + SANS;
      // wrap the line to the canvas on narrow screens
      const lines = [];
      let line = "";
      for (const w of sub.split(" ")) {
        const next = line ? line + " " + w : w;
        if (line && ctx.measureText(next).width > W - 40) { lines.push(line); line = w; }
        else line = next;
      }
      lines.push(line);
      lines.forEach((l, i) => ctx.fillText(l, W / 2, H / 2 + 6 + i * 20));
      if (hint2) {
        ctx.fillStyle = MUTED;
        ctx.font = "500 12px " + MONO;
        ctx.fillText(hint2, W / 2, H / 2 + 36 + (lines.length - 1) * 20);
      }
    }

    function draw() {
      scenery();
      reviewer();
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.font = SHOT_FONT;
      ctx.fillStyle = MUTED;
      for (const s of shots) ctx.fillText(s.text, s.x, s.y);
      ctx.font = FOE_FONT;
      ctx.fillStyle = INK;
      for (const f of foes) ctx.fillText(f.text, f.x, f.y);
      chough();
      for (const p of pops) {
        ctx.globalAlpha = Math.max(0, 1 - p.t / 0.8);
        ctx.fillStyle = p.c;
        ctx.font = FOE_FONT;
        ctx.fillText(p.text, p.x, p.y - 28 * p.t);
      }
      ctx.globalAlpha = 1;
      if (banner && state === "playing") {
        ctx.fillStyle = INK;
        ctx.font = "700 18px " + SANS;
        ctx.fillText(banner.text, W / 2, H * 0.4);
        ctx.fillStyle = MUTED;
        ctx.font = "500 12px " + MONO;
        ctx.fillText("round " + (round + 1) + " of " + ROUNDS.length, W / 2, H * 0.4 + 22);
      }
      const go = coarse() ? "tap to start" : "Space to start";
      if (state === "ready") veil("Rebuttal.", "Raise Reviewer 2's score from reject to accept.", go);
      else if (state === "paused") veil("Paused.", "Reviewer 2 will wait. Reviewer 2 always waits.", coarse() ? "tap to continue" : "Space to continue");
      else if (state === "won") veil("Accept.", "Reviewer 2 changed their mind in " + clock(t) + ".", "");
      else if (state === "lost") veil("Reject.", "The score stopped at " + SCORES[round] + ".", "");
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.04, Math.max(0, (now - last) / 1000));
      last = now;
      if (state === "playing") step(dt);
      P.flap += dt * (state === "playing" ? 16 : 6);
      pops = pops.filter((p) => (p.t += dt) < 0.8);
      hud();
      draw();
    }

    // ----- input -----

    const at = (e) => {
      const r = cv.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    };
    cv.addEventListener("pointerdown", (e) => {
      if (state === "ready" || state === "paused") primary();
      if (e.pointerType === "mouse") target = at(e);
      else drag = { ...at(e), px: P.x, py: P.y };
      try { cv.setPointerCapture(e.pointerId); } catch (_) { /* not supported */ }
    });
    cv.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") target = at(e);
      else if (drag) {
        // on touch the bird moves with the finger but stays clear of it
        const p = at(e);
        target = { x: drag.px + (p.x - drag.x) * 1.3, y: drag.py + (p.y - drag.y) * 1.3 };
      }
    });
    const lift = (e) => { if (e.pointerType !== "mouse") drag = null; };
    cv.addEventListener("pointerup", lift);
    cv.addEventListener("pointercancel", lift);
    cv.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") target = null; });

    const KEYS = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right",
      ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down", Shift: "slow" };
    dlg.addEventListener("keydown", (e) => {
      const k = KEYS[e.key];
      if (k) { keys[k] = true; if (k !== "slow") e.preventDefault(); }
      else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); primary(); }
    });
    dlg.addEventListener("keyup", (e) => {
      const k = KEYS[e.key];
      if (k) keys[k] = false;
    });

    btn.addEventListener("click", primary);
    $(".game-close").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => {
      if (e.target !== dlg) return;
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
    });
    dlg.addEventListener("close", () => {
      cancelAnimationFrame(raf);
      for (const k in keys) keys[k] = false;
      if (state === "playing") pause();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && state === "playing") pause();
    });

    return {
      open() {
        if (!dlg.open) dlg.showModal();
        size();
        if (state === "ready") { P.x = W / 2; P.y = H - 60; B.x = W / 2; }
        hint();
        btn.focus();
        last = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
        if (document.fonts && document.fonts.load) {
          Promise.all([document.fonts.load(FOE_FONT), document.fonts.load("600 12px " + MONO), document.fonts.load("700 24px " + SANS)])
            .then(() => { fitReviewer(); draw(); }, () => {});
        }
      },
    };
  }
})();
