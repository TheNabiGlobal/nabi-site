(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const settings = window.NABI_MUSIC || {};
  const api = String(settings.api || "").replace(/\/$/, "");
  const EMAIL = settings.email || "info@thenabiglobal.com";
  const UNKNOWN = "__unknown";
  const LABELS = { available: "Ready to license", "clearance-pending": "Clearance pending", "exclusive-granted": "Exclusively licensed" };
  const FORMATS = { mp3: "MP3", wav: "WAV", stems: "Stems" };
  const TEMPOS = { slow: ["Under 90", (n) => n < 90], mid: ["90 to 119", (n) => n >= 90 && n < 120], fast: ["120 and up", (n) => n >= 120] };
  const dialog = $("detail");
  const form = $("filters");
  let catalog = { beats: [], tiers: [] };
  let volume = "";

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (cents) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
  // Anything unfamiliar is treated as pending, never as for sale.
  const stateOf = (beat) => (Object.hasOwn(LABELS, beat.state) ? beat.state : "clearance-pending");
  const tiersOf = (beat) => (stateOf(beat) === "available" ? catalog.tiers.filter((t) => (beat.tiers || []).includes(t.id)) : []);
  const cover = (letter) => `../assets/music/volume-${letter === "#" ? "hash" : letter.toLowerCase()}.jpg`;
  const known = (list, unknown) => (list.length ? list.join(", ") : unknown);

  function options(name, any, entries, hideIfSingle) {
    const select = form.elements[name];
    select.innerHTML = `<option value="">${any}</option>` + entries.map(([value, label, n]) => `<option value="${esc(value)}">${esc(label)} (${n})</option>`).join("");
    if (hideIfSingle) select.closest("label").hidden = entries.length < 2;
  }
  function tally(key) {
    const counts = new Map(); let unknown = 0;
    for (const beat of catalog.beats) { if (!beat[key].length) unknown += 1; for (const value of beat[key]) counts.set(value, (counts.get(value) || 0) + 1); }
    const entries = [...counts].sort((a, b) => a[0].localeCompare(b[0])).map(([value, n]) => [value, FORMATS[value] || value, n]);
    if (unknown) entries.push([UNKNOWN, key === "formats" ? "Not verified yet" : "Unknown", unknown]);
    return entries;
  }

  function setup() {
    const counts = new Map();
    for (const beat of catalog.beats) counts.set(beat.volume, (counts.get(beat.volume) || 0) + 1);
    $("shelf").innerHTML = `<button type="button" class="spine all" data-volume="" aria-pressed="true" aria-label="All volumes, ${catalog.beats.length} beats">All<small>${catalog.beats.length}</small></button>`
      + [...counts].map(([letter, n]) => `<button type="button" class="spine" style="--n:${n}" data-volume="${esc(letter)}" aria-pressed="false" aria-label="Volume ${letter === "#" ? "number sign" : esc(letter)}, ${n} ${n === 1 ? "beat" : "beats"}">${esc(letter)}<small>${n}</small></button>`).join("");
    options("genre", "Any genre", tally("genres"));
    options("mood", "Any mood", tally("moods"));
    options("format", "Any format", tally("formats"), true);
    const bpms = catalog.beats.map((beat) => beat.bpm);
    const tempo = Object.entries(TEMPOS).map(([id, [label, fits]]) => [id, label, bpms.filter((n) => n && fits(n)).length]).filter(([, , n]) => n);
    const noBpm = bpms.filter((n) => !n).length;
    options("bpm", "Any BPM", noBpm ? [...tempo, [UNKNOWN, "Unknown", noBpm]] : tempo);
    options("state", "Any status", Object.entries(LABELS).map(([id, label]) => [id, label, catalog.beats.filter((beat) => stateOf(beat) === id).length]).filter(([, , n]) => n), true);
    $("tiers").innerHTML = catalog.tiers.map((t) => `<tr><th scope="row">${esc(t.name)}</th><td>${money(t.cents)}</td><td>${t.id === "stems" ? "WAV and available track stems" : `${esc(t.format)} file`}. Up to ${esc(t.limits)}.</td></tr>`).join("")
      + `<tr><th scope="row">Exclusive License</th><td>From $500</td><td>Negotiated in writing. Earlier licenses on the beat are disclosed to you and stay valid.</td></tr>`;
  }

  function matches(beat) {
    const f = form.elements;
    const q = f.q.value.trim().toLowerCase();
    const listFits = (values, wanted) => !wanted || (wanted === UNKNOWN ? !values.length : values.includes(wanted));
    return (!volume || beat.volume === volume)
      && (!q || `${beat.title} ${beat.id}`.toLowerCase().includes(q))
      && listFits(beat.genres, f.genre.value) && listFits(beat.moods, f.mood.value) && listFits(beat.formats, f.format.value)
      && (!f.bpm.value || (f.bpm.value === UNKNOWN ? !beat.bpm : Boolean(beat.bpm) && TEMPOS[f.bpm.value][1](beat.bpm)))
      && (!f.state.value || stateOf(beat) === f.state.value);
  }

  function draw() {
    const shown = catalog.beats.filter(matches);
    for (const spine of $("shelf").children) spine.setAttribute("aria-pressed", String(spine.dataset.volume === volume));
    $("count").textContent = `${shown.length} ${shown.length === 1 ? "beat" : "beats"}${volume ? ` in Volume ${volume}` : ""}`;
    const groups = new Map();
    for (const beat of shown) groups.set(beat.volume, [...(groups.get(beat.volume) || []), beat]);
    $("results").innerHTML = [...groups].map(([letter, beats]) => `<section class="volume" aria-labelledby="v-${letter === "#" ? "hash" : esc(letter)}">
      <img src="${cover(letter)}" width="560" height="560" loading="lazy" alt="">
      <div><h3 id="v-${letter === "#" ? "hash" : esc(letter)}">Volume ${esc(letter)}</h3></div>
      <ul class="beats">${beats.map((beat) => `<li><button type="button" data-beat="${esc(beat.id)}"><b>${esc(beat.title)}</b>
        <span class="facts">${esc([known(beat.genres, "Genre unknown"), beat.bpm ? `${beat.bpm} BPM` : "BPM unknown", ...beat.moods].join(" · "))}</span>
        <span class="tag ${stateOf(beat)}">${tiersOf(beat).length ? `From ${money(Math.min(...tiersOf(beat).map((t) => t.cents)))}` : LABELS[stateOf(beat)]}</span></button></li>`).join("")}</ul></section>`).join("")
      || `<div class="empty"><p>No beats match those filters.</p><button type="button" class="btn" data-clear>Clear filters</button></div>`;
  }

  const inquiryForm = (beat) => `<form id="inquiry" novalidate>
    <label>Your name <input name="name" autocomplete="name" required maxlength="120"></label>
    <label>Email <input name="email" type="email" autocomplete="email" required maxlength="200"></label>
    <label class="full">Artist or label (optional) <input name="artist" autocomplete="organization" maxlength="160"></label>
    <label class="full">License you want <select name="license" required><option value="">Choose one</option>${catalog.tiers.map((t) => `<option>${esc(t.name)}</option>`).join("")}<option>Exclusive License</option><option>Not sure yet</option></select></label>
    <label class="full">How will you use the beat? <textarea name="usage" rows="3" required maxlength="1000"></textarea></label>
    <label>Who will lead any sample clearance? <select name="clearanceLead" required><option value="">Choose one</option><option>Me</option><option>My label</option><option>To be agreed</option></select></label>
    <label>Who will pay for it? <select name="clearancePayer" required><option value="">Choose one</option><option>Me</option><option>My label</option><option>To be agreed</option></select></label>
    <label class="full">Anything else? (optional) <textarea name="message" rows="2" maxlength="2000"></textarea></label>
    <label class="trap" aria-hidden="true">Website <input name="website" tabindex="-1" autocomplete="off"></label>
    <p class="msg full" role="status" id="i-msg"></p>
    <p class="full"><button class="btn solid" type="submit">${api ? "Send inquiry" : "Write the email"}</button></p>
    ${api ? "" : `<p class="full">This opens your email app with the details filled in. Nothing is sent until you press Send there.</p>`}
  </form>`;

  const checkoutForm = (beat, tiers) => `<form id="checkout" novalidate>
    <fieldset class="full"><legend>Choose your license</legend>${tiers.map((t, i) => `<label class="choice"><input type="radio" name="tier" value="${esc(t.id)}"${i ? "" : " checked"}><span><b>${esc(t.name)}, ${money(t.cents)}</b><small>Up to ${esc(t.limits)}.</small><a href="${esc(api)}/agreement/${esc(t.id)}" target="_blank" rel="noopener">Read this agreement (PDF)</a></span></label>`).join("")}</fieldset>
    <label>Name on the license <input name="name" autocomplete="name" required maxlength="120"></label>
    <label>Email for delivery <input name="email" type="email" autocomplete="email" required maxlength="200"></label>
    <label class="check full"><input type="checkbox" name="acceptAgreement" required><span>I have read and accept the agreement for the license I chose, version ${esc(catalog.agreementVersion)}.</span></label>
    <label class="check full"><input type="checkbox" name="acceptSpecialTerms" required><span>I accept this special term: ${esc(catalog.specialTerms)}</span></label>
    <p class="msg full" role="status" id="c-msg"></p>
    <p class="full"><button class="btn solid" type="submit">Continue to payment</button></p></form>`;

  function open(beat) {
    const state = stateOf(beat);
    const tiers = tiersOf(beat);
    let action;
    if (state === "exclusive-granted") action = `<p class="state">Exclusively licensed</p><p>This beat is no longer offered to anyone else.</p>`;
    else if (tiers.length && api) action = `<h3>License this beat</h3>${checkoutForm(beat, tiers)}<h3>Want it exclusively?</h3><p>Exclusive licenses start at $500 and are agreed in writing. <button type="button" class="btn" data-ask>Ask about an exclusive</button></p><div id="ask"></div>`;
    else if (tiers.length) action = `<p class="state">Cleared, but online checkout is not open yet</p>${inquiryForm(beat)}`;
    else action = `<p class="state">Licensing inquiry: clearance pending</p><p>This beat is not on sale yet, and there is no preview until its rights are cleared. Tell us what you have in mind.</p>${inquiryForm(beat)}`;
    $("d-body").innerHTML = `<img src="${cover(beat.volume)}" width="560" height="560" alt="Cover of the NABI Beat Encyclopedia, Volume ${esc(beat.volume)}"><div>
      <h2 id="d-title" tabindex="-1">${esc(beat.title)}</h2>
      <dl><dt>Beat ID</dt><dd>${esc(beat.id)}</dd><dt>Volume</dt><dd>${esc(beat.volume)}</dd><dt>Genre</dt><dd>${esc(known(beat.genres, "Unknown"))}</dd><dt>BPM</dt><dd>${beat.bpm || "Unknown"}</dd><dt>Mood</dt><dd>${esc(known(beat.moods, "Unknown"))}</dd><dt>Formats</dt><dd>${esc(known(beat.formats.map((f) => FORMATS[f] || f), "Not verified yet"))}</dd></dl>
      <div class="action">${action}</div></div>`;
    dialog.dataset.beat = beat.id;
    if (!dialog.querySelector(".close")) dialog.insertAdjacentHTML("afterbegin", `<button type="button" class="close" aria-label="Close">×</button>`);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    $("d-title").focus({ preventScroll: true });
  }

  function route() {
    const beat = catalog.beats.find((b) => b.id === location.hash.slice(1));
    if (beat) open(beat); else if (dialog.open) dialog.close();
  }

  function check(target, message) {
    let first = null;
    for (const field of target.elements) {
      if (!field.willValidate) continue;
      const bad = !field.checkValidity() || (field.required && field.type !== "checkbox" && !field.value.trim());
      field.setAttribute("aria-invalid", String(bad));
      if (bad && !first) first = field;
    }
    if (!first) return true;
    message.className = "msg bad full";
    message.textContent = first.type === "checkbox" ? "Please accept both terms to continue." : first.type === "email" && first.value ? "That email address does not look right." : "Please fill in the marked fields.";
    first.focus();
    return false;
  }
  const PROBLEMS = {
    not_available: "This license is not available right now. Nothing was charged.", unknown_beat: "This beat is no longer listed.", too_many_requests: "Too many tries. Please wait a few minutes.",
    email_required: "That email address does not look right.", agreement_required: "Please accept both terms to continue."
  };
  async function post(path, body) {
    const response = await fetch(api + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(PROBLEMS[result.error] || "");
    return result;
  }

  async function sendInquiry(target) {
    const message = $("i-msg");
    if (!check(target, message)) return;
    const beat = catalog.beats.find((b) => b.id === dialog.dataset.beat);
    const data = Object.fromEntries(new FormData(target));
    message.className = "msg full";
    if (!api) {
      const lines = [`Beat: ${beat.title} (${beat.id})`, `Name: ${data.name}`, `Artist or label: ${data.artist || "not given"}`, `Email: ${data.email}`, `License wanted: ${data.license}`,
        `Intended use: ${data.usage}`, `Who will lead sample clearance: ${data.clearanceLead}`, `Who will pay for clearance: ${data.clearancePayer}`, ...(data.message ? ["", data.message] : [])];
      location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(`Beat inquiry: ${beat.title} (${beat.id})`)}&body=${encodeURIComponent(lines.join("\r\n"))}`;
      message.textContent = `Your email app should be open now. If it is not, write to ${EMAIL} and mention ${beat.id}.`;
      return;
    }
    const button = target.querySelector("[type=submit]"); button.disabled = true;
    try { await post("/inquiry", { beatId: beat.id, ...data }); target.innerHTML = `<p class="msg full" role="status" tabindex="-1">Your inquiry was sent. We will reply to ${esc(data.email)}.</p>`; target.firstChild.focus(); }
    catch (error) { message.className = "msg bad full"; message.textContent = error.message || `That did not go through. Please try again or write to ${EMAIL}.`; button.disabled = false; }
  }

  async function startCheckout(target) {
    const message = $("c-msg");
    if (!check(target, message)) return;
    const f = target.elements;
    const button = target.querySelector("[type=submit]"); button.disabled = true;
    message.className = "msg full"; message.textContent = "Opening secure payment…";
    try {
      const { url } = await post("/checkout", { beatId: dialog.dataset.beat, tier: f.tier.value, name: f.name.value, email: f.email.value, acceptAgreement: f.acceptAgreement.checked, acceptSpecialTerms: f.acceptSpecialTerms.checked, agreementVersion: catalog.agreementVersion });
      if (new URL(url).hostname !== "checkout.stripe.com") throw new Error("");
      location.href = url;
    } catch (error) { message.className = "msg bad full"; message.textContent = error.message || "Payment could not be opened. Nothing was charged. Please try again."; button.disabled = false; }
  }

  $("shelf").addEventListener("click", (event) => { const spine = event.target.closest("[data-volume]"); if (spine) { volume = spine.dataset.volume; draw(); } });
  form.addEventListener("input", draw);
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("reset", () => setTimeout(() => { volume = ""; draw(); }));
  $("results").addEventListener("click", (event) => {
    if (event.target.closest("[data-clear]")) { form.reset(); form.elements.q.focus(); }
    const row = event.target.closest("[data-beat]");
    if (row) location.hash = row.dataset.beat;
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || event.target.closest(".close")) dialog.close();
    if (event.target.closest("[data-ask]")) { $("ask").innerHTML = inquiryForm(); $("inquiry").elements.license.value = "Exclusive License"; $("inquiry").elements.name.focus(); }
  });
  dialog.addEventListener("input", (event) => {
    event.target.removeAttribute("aria-invalid");
    const message = event.target.closest("form")?.querySelector(".msg.bad"); if (message) message.textContent = "";
  });
  dialog.addEventListener("submit", (event) => { event.preventDefault(); if (event.target.id === "inquiry") sendInquiry(event.target); else if (event.target.id === "checkout") startCheckout(event.target); });
  dialog.addEventListener("close", () => {
    const id = dialog.dataset.beat;
    if (location.hash.slice(1) === id) history.replaceState(null, "", location.pathname + location.search);
    document.querySelector(`[data-beat="${CSS.escape(id || "")}"]:not(dialog)`)?.focus({ preventScroll: true });
  });
  addEventListener("hashchange", route);

  fetch("catalog.json").then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then((data) => {
    catalog = data; setup(); draw(); route();
    if (new URLSearchParams(location.search).get("order") === "received") { $("notice").hidden = false; $("notice").textContent = "Thank you. Once your payment is confirmed, your license and files will arrive by email."; }
  }).catch(() => { $("count").textContent = `The catalog did not load. Please refresh, or write to ${EMAIL}.`; });
})();
