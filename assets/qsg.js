// No dependencies, no build step. The folding is that of qsg_print/site.py fold().
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const fold = s => String(s || "").replace(/ſ/g, "s").replace(/ß/g, "ss").replace(/æ/gi, "ae").replace(/œ/gi, "oe").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const getJSON = (() => { const c = {}; return u => c[u] || (c[u] = fetch(u).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); })); })();
const de = n => String(n).replace(/\B(?=(\d{3})+$)/g, "'");
const refs = rs => rs.map(([t, h]) => h ? `<a href="${esc(h)}">${esc(t)}</a>` : esc(t)).join(" · ");
const later = (f, ms = 200) => { let t; return () => { clearTimeout(t); t = setTimeout(f, ms); }; };
const failed = el => err => { console.error(err); el.innerHTML = '<p class="todo">Die Daten konnten nicht geladen werden. Bitte die Seite neu laden.</p>'; };

// ---------------------------------------------------------------- years: two thumbs
function dateSlider(host, min, max, onChange) {
  host.innerHTML = `<span>Zeitraum</span><b class="yr-label">${min}</b><div class="rs"><div class="rs-track"></div><div class="rs-fill"></div>
    <input type="range" min="${min}" max="${max}" value="${min}" aria-label="von"><input type="range" min="${min}" max="${max}" value="${max}" aria-label="bis"></div>
    <b class="yr-label">${max}</b><button type="button" class="rs-reset" hidden>alle Jahre</button>`;
  const [a, b] = host.querySelectorAll("input"), [l1, l2] = host.querySelectorAll(".yr-label"), fill = $(".rs-fill", host), reset = $(".rs-reset", host);
  const st = {lo: min, hi: max, active: false};
  const draw = () => {
    let lo = +a.value, hi = +b.value; if (lo > hi) [lo, hi] = [hi, lo];
    Object.assign(st, {lo, hi, active: lo > min || hi < max});
    l1.textContent = lo; l2.textContent = hi; reset.hidden = !st.active;
    fill.style.left = `${(lo - min) / (max - min) * 100}%`; fill.style.width = `${(hi - lo) / (max - min) * 100}%`;
  };
  [a, b].forEach(x => x.addEventListener("input", () => { draw(); onChange(st); }));
  reset.addEventListener("click", () => { a.value = min; b.value = max; draw(); onChange(st); });
  draw();
  return st;
}

// ---------------------------------------------------------------- tables that stand in the page
const hide = (el, by, on) => el.classList.toggle(`x-${by}`, on);
const tidy = tab => {                       // a group heading without rows goes too; the count beside the filter
  const rows = [...tab.tBodies[0].rows], items = rows.filter(r => !r.classList.contains("grp"));
  let grp = null, any = false;
  const close = () => { if (grp) hide(grp, "text", !any); };
  rows.forEach(r => { if (r.classList.contains("grp")) { close(); grp = r; any = false; } else if (!/\bx-/.test(r.className)) any = true; });
  close();
  const n = items.filter(r => !/\bx-/.test(r.className)).length;
  document.querySelectorAll(`[data-count="${tab.id}"]`).forEach(c => { c.textContent = n === items.length ? "" : `${de(n)} von ${de(items.length)} Stücken`; });
};
document.querySelectorAll("[data-yslider]").forEach(host => {
  const tab = document.getElementById(host.dataset.yslider), rows = [...tab.tBodies[0].rows].filter(r => !r.classList.contains("grp"));
  const ys = rows.map(r => +r.dataset.year).filter(Boolean), lo = Math.min(...ys), hi = Math.max(...ys);
  if (lo < hi) dateSlider(host, lo, hi, st => { rows.forEach(r => { const y = +r.dataset.year; hide(r, "year", st.active && !(y >= st.lo && y <= st.hi)); }); tidy(tab); });
});
document.querySelectorAll("input.filter[data-target]").forEach(inp => {
  const tab = document.getElementById(inp.dataset.target), rows = [...tab.tBodies[0].rows].filter(r => !r.classList.contains("grp"));
  let texts;
  inp.addEventListener("input", later(() => {
    texts ||= rows.map(r => fold(r.textContent));
    const ts = fold(inp.value).split(/\s+/).filter(Boolean);
    rows.forEach((r, k) => hide(r, "text", !ts.every(t => texts[k].includes(t)))); tidy(tab);
  }, 120));
});

// ---------------------------------------------------------------- page browser: v/<VOL>/p.html#<pdf page>[:<line>]
const pager = $("#pager");
if (pager) getJSON("pages.json").then(({pages: P}) => {
  const at = new Map(P.map((p, k) => [p.i, k])), q = fold(new URLSearchParams(location.search).get("q"));
  const show = () => {
    const [i, line] = location.hash.slice(1).split(":"), k = at.get(+i) ?? 0, p = P[k], prev = P[k - 1], next = P[k + 1];
    pager.innerHTML = `<div class="pbar">${prev ? `<a href="#${prev.i}">← vorige</a>` : ""} <b>${p.n ? `S. ${esc(p.n)}` : "ohne Seitenzahl"}</b>
      <span class="meta">Blatt ${k + 1} von ${P.length}</span> ${next ? `<a href="#${next.i}">nächste →</a>` : ""}
      ${p.v ? `<a href="${esc(p.v)}" target="_blank" rel="noopener">Scan ↗</a>` : '<span class="meta">(Blatt aus einem anderen Exemplar ergänzt)</span>'}
      <input size="6" placeholder="Seite" aria-label="Zu einer Seite" id="goto"></div>
      ${p.d.length ? `<p class="starts">Hier beginnt: ${p.d.map(([key, no, t]) => `<a href="d/${esc(key)}.html">${no ? `Nr. ${esc(no)}` : ""} ${esc(t)}</a>`).join(" · ")}</p>` : ""}
      ${p.h ? `<p class="hdr">${esc(p.h)}</p>` : ""}${p.b.join("") || '<p class="meta">Auf dieser Seite steht kein Text.</p>'}`;
    $("#goto").addEventListener("change", ev => {
      const hit = P.find(x => String(x.n) === ev.target.value.trim());
      if (hit) location.hash = hit.i; else { ev.target.value = ""; ev.target.placeholder = "nicht da"; }
    });
    let el = null;
    if (line) {                             // the printed number stands at every fifth line: the nearest one above, then count
      const ls = [...pager.querySelectorAll(".ab.TEXT .l, .ab.HEADING .l")];
      let best = null;
      ls.forEach((l, j) => { const n = +$(".ln", l)?.textContent; if (n && (!best || Math.abs(n - line) < Math.abs(best[1] - line))) best = [j, n]; });
      el = best && Math.abs(best[1] - line) < 8 ? ls[best[0] + (line - best[1])] : null;
    } else if (q) el = [...pager.querySelectorAll(".l")].find(l => fold(l.textContent).includes(q));
    if (el) { el.classList.add("hit"); el.scrollIntoView({block: "center"}); } else window.scrollTo(0, 0);
  };
  window.addEventListener("hashchange", show); show();
}).catch(failed(pager));

// ---------------------------------------------------------------- page of a piece
const piece = $("#piece");
if (piece) {
  $("#pgo").addEventListener("change", async ev => {
    const el = ev.target, q = el.value.trim().toLowerCase(), idx = await getJSON("../d.json");
    const hit = idx.find(x => x[1].toLowerCase() === q) || idx.find(x => x[0].toLowerCase() === q);
    if (hit) location.href = `${encodeURIComponent(hit[0])}.html`; else { el.value = ""; el.placeholder = "nicht da"; }
  });
  piece.addEventListener("click", ev => {
    const a = ev.target.closest("a.fn"), li = a && document.getElementById(a.dataset.fn);
    if (!li) return;
    piece.querySelectorAll(".fnl li.on").forEach(x => x.classList.remove("on"));
    li.classList.add("on"); li.scrollIntoView({block: "center", behavior: "smooth"});
  });
}

// ---------------------------------------------------------------- all pieces: [volume, key, no, date, year, place, title, regest, kind]
const dtab = $("#dtab");
if (dtab) getJSON("stuecke.json").then(rows => {
  const vols = Object.entries(window.VOLS), ys = rows.map(r => r[4]).filter(Boolean), q = $("#dq"), kind = $("#dk"), vol = $("#dv"), more = $("#dmore");
  let st = null, max = 200;
  rows.forEach(r => { r.f = fold([vols[r[0]][1], r[2], r[3], r[5], r[6], r[7]].join(" ")); });
  const draw = () => {
    const ts = fold(q.value).split(/\s+/).filter(Boolean);
    const hit = rows.filter(r => (!kind.value || r[8] === kind.value) && (!vol.value || r[0] === +vol.value) && (!st?.active || r[4] >= st.lo && r[4] <= st.hi) && ts.every(t => r.f.includes(t)));
    $("#dn").textContent = `${de(hit.length)} ${hit.length === 1 ? "Stück" : "Stücke"}${hit.length > max ? `, die ersten ${de(max)}` : ""}`;
    more.hidden = hit.length <= max;
    dtab.tBodies[0].innerHTML = hit.slice(0, max).map(r => `<tr><td class="no">${esc(vols[r[0]][1])}${r[2] ? `, ${esc(r[2])}` : ""}</td><td class="dt">${esc(r[3])}</td><td class="pl">${esc(r[5])}</td>` +
      `<td><a href="../v/${vols[r[0]][0]}/d/${esc(r[1])}.html">${esc(r[6])}</a>${r[7] ? `<span class="rg">${esc(r[7])}</span>` : ""}</td></tr>`).join("");
  };
  const fresh = () => { max = 200; draw(); };
  st = dateSlider($("#dyears"), Math.min(...ys), Math.max(...ys), later(fresh, 60));
  q.addEventListener("input", later(fresh)); kind.addEventListener("change", fresh); vol.addEventListener("change", fresh);
  more.addEventListener("click", () => { max += 500; draw(); });
  $("#dform").addEventListener("submit", ev => ev.preventDefault());
  draw();
}).catch(failed($("#dn")));

// ---------------------------------------------------------------- letters above a register
function letterRow(box, pick) {
  box.addEventListener("click", ev => { const b = ev.target.closest("button"); if (b) pick(b.dataset.l); });
  return l => box.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.l === l));
}

// ---------------------------------------------------------------- printed registers: [[register, label, level, path, refs, pdf], …]
const rform = $("#rform");
if (rform) (() => {
  const sel = $("#rvol"), q = $("#rq"), all = $("#rall"), res = $("#rres");
  let letter = "", turn = 0;
  const load = v => getJSON(`data/${v}.json`).then(rows => { if (!rows[0].f) rows.forEach(x => { x.v = v; x.f = fold(`${x[3]} ${x[1]}`); }); return rows; });
  async function run() {
    const me = ++turn, vols = all.checked ? [...sel.options].map(o => o.value) : [sel.value], ts = fold(q.value).split(/\s+/).filter(Boolean);
    mark(letter);
    const rows = (await Promise.all(vols.map(load))).flat();
    if (me !== turn) return;
    if (!ts.length && !letter) { res.innerHTML = '<p class="meta">Stichwort eingeben oder einen Buchstaben wählen.</p>'; return; }
    const hit = rows.filter(x => ts.length ? ts.every(t => x.f.includes(t)) : x.f.trimStart().startsWith(letter)), max = 600;
    let sec = "";
    res.innerHTML = `<p class="meta">${de(hit.length)} ${hit.length === 1 ? "Eintrag" : "Einträge"}${hit.length > max ? `, die ersten ${max}` : ""}</p>` + (hit.length ? '<ul class="sreg">' + hit.slice(0, max).map(x => {
      const s = `${VOLS[x.v]} · ${x[0]}`, h = s !== sec ? `<li><div class="row sec">${esc(s)}</div></li>` : "";
      sec = s;
      return `${h}<li><div class="row${x[2] ? " sub" : ""}">${x[2] && x[3] ? `<span class="m">${esc(x[3])} › </span>` : ""}<b>${esc(x[1])}</b> ${refs(x[4])} <a class="src" href="../v/${x.v}/p.html#${x[5]}" title="Registerseite">¶</a></div></li>`;
    }).join("") + "</ul>" : "");
  }
  const go = () => run().catch(failed(res)), mark = letterRow($("#rlet"), l => { letter = l; q.value = ""; go(); });
  rform.addEventListener("submit", ev => { ev.preventDefault(); letter = ""; go(); });
  q.addEventListener("input", later(() => { letter = ""; go(); }));
  sel.addEventListener("change", go); all.addEventListener("change", go);
  const p = new URLSearchParams(location.search);
  if (p.get("vol")) sel.value = p.get("vol");
  if (p.get("q")) q.value = p.get("q"); else letter = "a";
  go();
})();

// ---------------------------------------------------------------- joint register
// idx.json {vols, dirs, rows: [id, label, type, shard, vols, refs, spellings, see, 0 | 1 linked | 2 HLS]}
// data/<shard>.json {id: [[[volume, register, pdf, head, refs, [[sub, refs, pdf], …]], …], links, same, rel]}
const gform = $("#gform");
if (gform) (async () => {
  const q = $("#gq"), type = $("#gtype"), many = $("#gmany"), linked = $("#glink"), res = $("#gres"), NAME = {p: "Person", o: "Ort", f: "Familie", n: "", w: "Wort"};
  let letter = "", only = /^#[a-z][0-9a-f]{8}$/.test(location.hash) ? location.hash.slice(1) : "";
  const idx = await getJSON("idx.json"), by = new Map(idx.rows.map(r => [r[0], r]));
  idx.rows.forEach(r => { r.h = fold(r[1]); r.f = fold([r[1], ...r[6]].join(" ")); });
  const body = ([mem, links, same, rel]) => {
    const src = (v, p) => ` <a class="src" href="../v/${idx.dirs[v]}/p.html#${p}" title="Registerseite">¶</a>`;
    return (links.length ? `<p class="lks">${rel === "Ort" ? "Der Ort: " : ""}${links.map(([t, u, p]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${p ? "wohl " : ""}${esc(t)}</a>`).join(" · ")}</p>` : "") +
      (same.length ? `<p class="lks">Auch unter: ${same.map(([i, l, vs]) => `<a href="#${i}" data-go="${i}">${esc(l)}</a> <span class="m">(${esc(vs.join(", "))})</span>`).join(" · ")}</p>` : "") +
      mem.map(([v, reg, p, head, rs, subs]) => `<h3>${esc(idx.vols[v])} · ${esc(reg)}</h3><div>${esc(head)} ${refs(rs)}${src(v, p)}</div>` +
        (subs.length ? `<ul>${subs.map(([s, x, sp]) => `<li>${esc(s)} ${refs(x)}${sp !== p ? src(v, sp) : ""}</li>`).join("")}</ul>` : "")).join("");
  };
  const row = r => {
    const [id, label, t, , vs, n, vars, see, lk] = r;
    if (see) return `<li id="${id}"><div class="row"><b>${esc(label)}</b> s. <a href="#" data-see="${esc(see)}">${esc(see)}</a> <span class="m">${esc(vs.map(v => idx.vols[v]).join(", "))}</span></div></li>`;
    return `<li id="${id}"><details><summary><b>${esc(label)}</b> <span class="m">${NAME[t] ? `${NAME[t]} · ` : ""}${vs.map(v => esc(idx.vols[v])).join(", ")} · ${n} ${n === 1 ? "Stelle" : "Stellen"}</span>` +
      `${lk ? ` <span class="hls">${lk > 1 ? "HLS" : "verknüpft"}</span>` : ""}${vars.length ? `<br><span class="m">${esc(vars.join(", "))}</span>` : ""}</summary><div class="body"></div></details></li>`;
  };
  function run() {
    const ts = fold(q.value).split(/\s+/).filter(Boolean), full = ts.join(" ");
    mark(letter);
    let hit = [];
    if (only) hit = by.has(only) ? [[by.get(only), 0]] : [];
    else if (ts.length || letter) for (const r of idx.rows) {
      if (type.value && r[2] !== type.value || many.checked && r[4].length < 2 || linked.checked && !r[8]) continue;
      if (ts.length ? ts.every(t => r.f.includes(t)) : r[3] === letter) hit.push([r, r.h === full ? 0 : r.h.startsWith(full) ? 1 : r.h.includes(full) ? 2 : 3]);
    }
    if (ts.length) hit.sort((a, b) => a[1] - b[1] || b[0][4].length - a[0][4].length || b[0][5] - a[0][5]);
    if (!only && !ts.length && !letter) { res.innerHTML = '<p class="meta">Namen eingeben oder einen Buchstaben wählen.</p>'; return; }
    const max = ts.length ? 300 : 1500;
    res.innerHTML = `<p class="meta">${de(hit.length)} ${hit.length === 1 ? "Eintrag" : "Einträge"}${hit.length > max ? `, die ersten ${de(max)}` : ""}</p>` +
      (hit.length ? `<ul class="sreg">${hit.slice(0, max).map(([r]) => row(r)).join("")}</ul>` : "");
    if (hit.length === 1) $("details", res)?.setAttribute("open", "");
  }
  res.addEventListener("toggle", async ev => {           // toggle does not bubble: caught on the way down
    const d = ev.target, b = $(".body", d), id = d.parentNode.id;
    if (!d.open || b.innerHTML) return;
    b.textContent = "…";
    history.replaceState(null, "", `#${id}`);
    getJSON(`data/${by.get(id)[3]}.json`).then(x => { b.innerHTML = body(x[id]); }).catch(failed(b));
  }, true);
  res.addEventListener("click", ev => {
    const s = ev.target.closest("[data-see]");
    if (s) { ev.preventDefault(); q.value = s.dataset.see.split(/[,;(]/)[0].trim(); fresh(); }
  });
  const fresh = () => { only = letter = ""; run(); }, change = () => { only = ""; run(); };
  const mark = letterRow($("#glet"), l => { letter = l; only = ""; q.value = ""; run(); });
  gform.addEventListener("submit", ev => { ev.preventDefault(); fresh(); });
  q.addEventListener("input", later(fresh));
  [type, many, linked].forEach(x => x.addEventListener("change", change));
  window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (by.has(h)) { only = h; q.value = letter = ""; run(); window.scrollTo(0, 0); } });
  const p = new URLSearchParams(location.search);
  if (p.get("q") && !only) q.value = p.get("q");
  run();
})().catch(failed($("#gres")));

// ---------------------------------------------------------------- full text
// pages.json {vols, from, n, chunk, pages: per volume [pdf, printed, key of the piece, its label]}, w/<xx>.json {word: page numbers, as steps}, t/<VOL>/<n>.json texts
const qform = $("#qform");
if (qform) (() => {
  const q = $("#q"), sel = $("#qvol"), res = $("#qres"), STEP = 40;
  let turn = 0;
  const parse = s => { const w = [], ph = []; fold(s).replace(/"([^"]+)"|([^\s"]+)/g, (_, a, b) => { if (a) ph.push(a.trim()); w.push(...(a || b).split(/[^a-z0-9]+/)); }); return {words: [...new Set(w.filter(x => x.length > 2))], phrases: ph}; };
  async function pagesOf(word) {
    const d = await getJSON(`w/${word.slice(0, 2)}.json`).catch(() => ({})), out = new Set();
    for (const [w, steps] of Object.entries(d)) if (w.startsWith(word)) { let n = 0; for (const s of steps) out.add(n += s); }
    return out;
  }
  async function run() {
    const me = ++turn, {words, phrases} = parse(q.value), p = new URLSearchParams();
    if (q.value) p.set("q", q.value); if (sel.value) p.set("vol", sel.value);
    history.replaceState(null, "", `?${p}`);
    if (!words.length) { res.innerHTML = q.value ? '<p class="meta">Bitte mindestens ein Wort mit drei Buchstaben eingeben.</p>' : ""; return; }
    res.innerHTML = '<p class="meta">sucht …</p>';
    const M = await getJSON("pages.json"), sets = (await Promise.all(words.map(pagesOf))).sort((a, b) => a.size - b.size);
    const vk = n => { let k = M.vols.length - 1; while (M.from[k] > n) k--; return k; };
    const text = async n => { const k = vk(n), j = n - M.from[k]; return (await getJSON(`t/${M.vols[k]}/${Math.floor(j / M.chunk)}.json`))[j % M.chunk]; };
    let hit = [...sets[0]].filter(n => sets.every(s => s.has(n)) && (!sel.value || M.vols[vk(n)] === sel.value)).sort((a, b) => a - b), note = "";
    if (phrases.length) {
      const CAP = 1500;
      if (hit.length > CAP) { note = ` (Wortfolge nur auf den ersten ${de(CAP)} möglichen Seiten geprüft; bitte einen Band wählen)`; hit = hit.slice(0, CAP); }
      const ok = await Promise.all(hit.map(async n => { const f = fold(await text(n)); return phrases.every(x => f.includes(x)); }));
      hit = hit.filter((_, k) => ok[k]);
    }
    if (me !== turn) return;
    const find = phrases[0] || words[0];
    const kwic = t => {                    // the folded text is shorter or longer than the text: walk along to find the place
      const f = fold(t), m = new RegExp(`(?:^|[^a-z0-9])(${find.replace(/[^a-z0-9 ]/g, ".")})`).exec(f), s = m ? m.index + m[0].length - m[1].length : 0;
      const at = n => { let i = 0; for (let x = 0; i < t.length && x < n; i++) x += fold(t[i]).length; while (i < t.length && !fold(t[i]).length) i++; return i; };
      const a = at(s), b = m ? at(s + m[1].length) : a, x = Math.max(0, a - 110), y = Math.min(t.length, b + 130);
      return `${x ? "… " : ""}${esc(t.slice(x, a))}<mark>${esc(t.slice(a, b))}</mark>${esc(t.slice(b, y))}${y < t.length ? " …" : ""}`;
    };
    res.innerHTML = `<p class="meta">${de(hit.length)} ${hit.length === 1 ? "Seite" : "Seiten"}${note}</p><ul class="hits"></ul><p><button type="button" id="qmore">mehr anzeigen</button></p>`;
    const list = $(".hits", res), more = $("#qmore");
    let shown = 0;
    const add = async () => {
      const part = hit.slice(shown, shown += STEP), ts = await Promise.all(part.map(text));
      if (me !== turn) return;
      list.insertAdjacentHTML("beforeend", part.map((n, j) => {
        const k = vk(n), [i, s, key, lab] = M.pages[k][n - M.from[k]], v = M.vols[k];
        return `<li><div class="src"><a href="../v/${v}/p.html?q=${encodeURIComponent(find)}#${i}">${esc(VOLS[v])}, ${s ? `S. ${esc(s)}` : `Blatt ${+i + 1}`}</a>${key ? ` · <a href="../v/${v}/d/${esc(key)}.html">${esc(lab)}</a>` : ""}</div><div class="kwic">${kwic(ts[j])}</div></li>`;
      }).join(""));
      more.hidden = shown >= hit.length;
    };
    more.addEventListener("click", add);
    await add();
  }
  const go = () => run().catch(failed(res));
  qform.addEventListener("submit", ev => { ev.preventDefault(); go(); });
  sel.addEventListener("change", go);
  const p = new URLSearchParams(location.search);
  if (p.get("vol")) sel.value = p.get("vol");
  if (p.get("q")) { q.value = p.get("q"); go(); }
})();

// ---------------------------------------------------------------- Barth: to a number ([[first number, "VOL/d/KEY"], …])
document.querySelectorAll("input.bgo").forEach(el => el.addEventListener("change", async () => {
  const n = parseInt(el.value.replace(/\D/g, ""), 10), root = el.dataset.root;
  const rs = Number.isFinite(n) ? await getJSON(root + "s/barth.json") : [];
  let hit = rs[0];
  for (const r of rs) { if (r[0] <= n) hit = r; else break; }
  if (hit) location.href = `${root}v/${hit[1]}.html#n${n}`; else { el.value = ""; el.placeholder = "nicht da"; }
}));
