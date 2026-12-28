(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const settings = window.NABI_MUSIC || {};
  const radio = settings.radio || {};
  const EMAIL = settings.email || "info@thenabiglobal.com";
  const https = (value) => { try { return new URL(value).protocol === "https:"; } catch { return false; } };
  const station = window.NABI_CLOCK ? NABI_CLOCK.make(window.NABI_RADIO) : { ready: false };
  const byClock = !https(radio.stream) && station.ready;
  const hasStream = https(radio.stream) || byClock;
  // "Live" is kept for a real live stream. A timed program says "Listen Now".
  const LISTEN = byClock ? "Listen Now" : "Listen Live";

  /* The map. Statuses are plain facts: change one only when the room really changes. */
  const ROOMS = [
    ["radio", "NABI Radio", hasStream ? "Open" : "Coming soon", "Radio"],
    ["new", "Hot & New", "Latest drops", "New"],
    ["beats", "Beat Store", "Open for inquiries", "Store"],
    ["artists", "Artist Encyclopedia", "Look anyone up", "Artists"],
    ["crate", "Producer’s Crate", "Records and samples", "Producer’s Crate"],
    ["radar", "Artist Event Radar", "Florida shows", "Events"],
    ["network", "Artist Network", "Sign-ups open", "Network"],
    ["spotlight", "Local Spotlight", "Central Florida", "Local"],
    ["submissions", "Music Submissions", "Open", "Submissions"]
  ];
  $("tree").innerHTML = ROOMS.map(([id, name, status]) => `<li><a href="#${id}"><b>${esc(name)}</b><span>${esc(status)}</span></a></li>`).join("");
  $("walls").innerHTML = ROOMS.map(([id, name, status]) => `<li><a href="#${id}"><img src="../assets/music/murals/${id}.webp" width="1600" height="900" loading="lazy" alt=""><b>${esc(name)}</b><span>${esc(status)}</span></a></li>`).join("");
  $("rooms-nav").innerHTML = ROOMS.map(([id, , , short]) => `<a href="#${id}">${short}</a>`).join("");
  $("cta-radio").innerHTML = hasStream ? LISTEN : "Listen Live <small>soon</small>";

  /* Rooms. The page never reloads, so the radio keeps playing from room to room. */
  let current = "";
  function route(first) {
    const [name, detail, extra] = decodeURIComponent(location.hash.slice(1)).split("/");
    if (name === "main") return;
    const beat = /^NABI-BE-\d+$/.test(name);
    const room = beat ? "beats" : name === "roots" ? "crate" : name === "events" ? "radar" : ["artist", "song", "label"].includes(name) ? "page" : ROOMS.some(([id]) => id === name) ? name : "home";
    if (room !== current) {
      current = room;
      for (const el of all(".room")) el.hidden = el.id !== `room-${room}`;
      document.body.dataset.room = room;
      const title = $(`room-${room}`).dataset.title;
      document.title = room === "home" ? title : `${title} · NABI Music House`;
      const lit = room === "page" ? { artist: "artists", song: "crate", label: "crate" }[name] : room;
      for (const link of all("#rooms-nav a")) {
        const here = link.hash === `#${lit}`;
        if (here) { link.setAttribute("aria-current", "page"); link.parentNode.scrollLeft = link.offsetLeft - 40; } else link.removeAttribute("aria-current");
      }
      scrollTo({ top: 0, behavior: "instant" });
      if (first !== true && !beat) $(`room-${room}`).querySelector("h1").focus({ preventScroll: true });
    }
    if (room === "submissions") { choose(TYPES[detail] ? detail : chosen); prefill(extra); }
    window.dispatchEvent(new CustomEvent("nabi:room", { detail: { room, name, id: detail } }));
    if ($("visual").open) $("visual").close();
  }
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href^='#']");
    if (!link) return;
    if (link.classList.contains("skip")) { event.preventDefault(); $("main").focus(); }
    if (link.dataset.scroll) { event.preventDefault(); $(link.dataset.scroll).scrollIntoView(); }
    if ($("visual").open && link.hash.slice(1) === current) $("visual").close();
  });
  addEventListener("hashchange", route);

  /* Radio. It says "On air" only while sound is really coming through. */
  const audio = new Audio();
  audio.preload = "none";
  let mode = hasStream ? "ready" : "off";
  let track = "";
  let wanted = false;
  function paint() {
    const text = { off: "Not on the air yet", ready: "Press play to listen", loading: "Connecting…", live: track || "On air", error: "The stream is not answering. Try again soon." }[mode];
    for (const el of all("[data-now]")) if (el.textContent !== text) el.textContent = text;
    for (const button of all("[data-play]")) {
      const small = button.classList.contains("play");
      button.disabled = !hasStream;
      if (!small) { button.hidden = !hasStream; button.textContent = wanted ? "Stop" : LISTEN; }
      else button.setAttribute("aria-label", !hasStream ? "NABI Radio is not on the air yet" : wanted ? "Stop NABI Radio" : "Play NABI Radio");
    }
    document.body.dataset.radio = mode;
  }
  async function toggle() {
    if (!hasStream) return;
    wanted = !wanted;
    if (!wanted) { clearTimeout(turn); lead = 0; misses = 0; audio.pause(); audio.removeAttribute("src"); audio.load(); mode = "ready"; return paint(); }
    mode = "loading"; paint();
    if (byClock) return tune();
    audio.src = radio.stream;
    try { await audio.play(); } catch { if (wanted) { wanted = false; mode = "error"; paint(); } }
  }
  /* Timed programs: join the track at the second the clock says, then keep following the clock. */
  let ahead = 0; // how far this device's own clock is off, in milliseconds
  let turn = 0;
  let onNow = null;
  let lead = 0; // how far a skipped file has pushed this listener ahead
  let misses = 0;
  const now = () => Date.now() + ahead + lead;
  async function tune(from = now()) {
    clearTimeout(turn);
    let on = station.at(from);
    if (on && on.left < 1.5) on = station.at(from + on.left * 1000 + 50); // too close to the end to bother
    if (!on) { wanted = false; mode = "error"; return paint(); }
    onNow = on;
    const start = Date.now();
    track = [on.title, on.by].filter(Boolean).join(", ");
    const spot = () => Math.min(on.offset + (Date.now() - start) / 1000, on.seconds - 0.5);
    audio.onloadedmetadata = () => { if (onNow === on && Math.abs(audio.currentTime - spot()) > 1.5) audio.currentTime = spot(); };
    audio.src = on.src + (on.offset > 1 ? "#t=" + on.offset.toFixed(1) : "");
    turn = setTimeout(() => { if (wanted) tune(); }, on.left * 1000 + 400);
    showProgram();
    try { await audio.play(); misses = 0; } catch { if (wanted && onNow === on) missed(on); }
  }
  // One bad file should not take the station off the air: go to the next track.
  function missed(on) {
    if (++misses > 3) { clearTimeout(turn); wanted = false; misses = 0; mode = "error"; return paint(); }
    lead += on.left * 1000 + 50;
    tune();
  }
  audio.addEventListener("ended", () => { if (wanted && byClock) tune(now() + 50); });
  audio.addEventListener("playing", () => { mode = "live"; paint(); });
  audio.addEventListener("waiting", () => { if (wanted) { mode = "loading"; paint(); } });
  audio.addEventListener("error", () => { if (wanted && !byClock) { wanted = false; mode = "error"; paint(); } });
  audio.volume = 0.8;
  $("volume").addEventListener("input", (event) => { audio.volume = Number(event.target.value); });
  document.querySelector(".vol").hidden = !hasStream;
  for (const button of all("[data-play]")) button.addEventListener("click", toggle);
  async function nowPlaying() {
    try {
      const data = await (await fetch(radio.nowPlaying, { cache: "no-store" })).json();
      const song = (Array.isArray(data) ? data[0] : data)?.now_playing?.song;
      track = song ? [song.title, song.artist].filter(Boolean).join(", ") : "";
    } catch { track = ""; }
    paint();
  }
  if (hasStream && https(radio.nowPlaying)) { nowPlaying(); setInterval(() => { if (!document.hidden) nowPlaying(); }, 20000); }
  $("radio-line").textContent = hasStream ? "Independent Christian hip-hop, beat premieres and teaching." : "Independent Christian hip-hop, beat premieres and teaching. The station is being built and is not on the air yet.";
  const shows = (radio.schedule || []).filter((s) => s.day && s.time && s.show);
  const hour = (t) => new Date(Date.UTC(2000, 0, 1, 0, 0, t)).toLocaleTimeString("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
  function showProgram() {
    if (!byClock) {
      $("schedule").innerHTML = shows.length ? `<ul class="shows">${shows.map((s) => `<li><b>${esc(s.show)}</b><span>${esc(s.day)}, ${esc(s.time)}</span></li>`).join("")}</ul>` : "<p>The first schedule will be posted here when the station opens.</p>";
      return;
    }
    const playing = station.slot(now()).show;
    $("schedule").innerHTML = `<p>Today, Eastern time. Press play and you join whatever is on.</p><ul class="shows">${station.today(now()).map((s) => `<li${playing && playing.index === s.index ? ' class="on" aria-current="true"' : ""}><b>${esc(s.name)}</b>${s.about ? `<span class="about">${esc(s.about)}</span> ` : ""}<span>${playing && playing.index === s.index ? "On now, " : ""}${hour(s.from)} to ${hour(s.to % 86400)}</span></li>`).join("")}</ul>`;
  }
  showProgram();
  if (byClock) {
    setInterval(() => { if (!document.hidden) showProgram(); }, 30000);
    // If this device's clock is wrong, use the web server's.
    fetch("radio-schedule.js", { method: "HEAD", cache: "no-store" }).then((r) => {
      const served = Date.parse(r.headers.get("date")) + Number(r.headers.get("age") || 0) * 1000;
      if (Math.abs(served - Date.now()) > 90000) { ahead = served - Date.now(); showProgram(); if (wanted) tune(); }
    }).catch(() => {});
  }
  paint();

  const visual = $("visual");
  for (const button of all("[data-visual]")) button.addEventListener("click", () => {
    visual.showModal();
    visual.requestFullscreen?.().catch(() => {});
  });
  $("visual-close").addEventListener("click", () => visual.close());
  visual.addEventListener("close", () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && visual.open) visual.close(); });

  /* Forms. Each one writes an email the visitor can read before sending. */
  const ROLES = ["Recording artist", "Producer", "DJ", "Radio station", "Record label", "Publicist", "Booking agent", "Church", "Event promoter", "Venue", "Videographer", "Recording studio", "Sponsor", "Other"];
  const F = {
    name: { label: "Your name", auto: "name" }, email: { label: "Email", type: "email", auto: "email" },
    stage: { label: "Artist, group or business name", optional: true, auto: "organization" }, place: { label: "City and state" },
    role: { label: "I am a", options: ROLES }, link: { label: "Link to your music or page", type: "url", optional: true, hint: "https://" },
    note: { label: "Tell us more", area: true, optional: true },
    who: { label: "Name on the profile or record" }, proof: { label: "A public page that shows this", type: "url", hint: "https://" }
  };
  const TYPES = {
    music: { name: "Music", subject: "Music submission", fields: { name: F.name, email: F.email, stage: F.stage, title: { label: "Song title" }, link: { ...F.link, label: "Link to the song", optional: false }, clean: { label: "Is it free of explicit lyrics?", options: ["Yes", "No"] }, own: { label: "Do you own it, samples included?", options: ["Yes", "It has samples I have not cleared", "Someone else owns part of it"] }, note: F.note } },
    event: { name: "An event", subject: "Event submission", fields: { name: F.name, email: F.email, title: { label: "Event name" }, when: { label: "Date and start time" }, place: { label: "Venue, city and state" }, link: { ...F.link, label: "Event page or tickets", optional: false }, note: F.note } },
    interview: { name: "Interview request", subject: "Interview request", fields: { name: F.name, email: F.email, stage: F.stage, link: F.link, note: { ...F.note, label: "What would you talk about?", optional: false } } },
    advertise: { name: "Advertise or sponsor", subject: "Advertising inquiry", fields: { name: F.name, email: F.email, stage: { ...F.stage, label: "Business or ministry", optional: false }, note: { ...F.note, label: "What would you like to promote?", optional: false } } },
    collaborate: { name: "Collaborate", subject: "Collaboration", fields: { name: F.name, email: F.email, role: F.role, link: F.link, note: { ...F.note, label: "What do you have in mind?", optional: false } } },
    claim: { name: "Claim or fix a profile", subject: "Profile claim or correction", fields: { name: F.name, email: F.email, who: F.who, claim: { label: "I want to", options: ["Claim this profile as mine", "Fix something", "Add missing music", "Take this profile down"] }, proof: F.proof, note: { ...F.note, label: "What should change?", optional: false } } },
    connection: { name: "Suggest a connection", subject: "Songs Sampled suggestion", fields: { name: F.name, email: F.email, newer: { label: "Newer song and artist" }, older: { label: "Older record and artist" }, kind: { label: "How are they linked?", options: ["Sample", "Interpolation", "Cover", "Remix", "Influence", "Same producer or players"] }, proof: F.proof, note: F.note } }
  };
  const FORMS = {
    network: { subject: "Join the Artist Network", photo: true, fields: { name: F.name, email: F.email, stage: { ...F.stage, label: "Name for your page", optional: false }, role: F.role, place: F.place, styles: { label: "Your style", optional: true }, link: { ...F.link, label: "Your website or main page" }, song: { ...F.link, label: "A song or video to show" },
      open: { label: "Open to", checks: ["Collabs", "Features", "Shows", "Church events", "Interviews", "Studio work"] }, note: { ...F.note, label: "A few lines about you", optional: false },
      adult: { label: "I am 18 or older, or my parent or guardian is signing me up.", consent: true }, publish: { label: "You may show my name, photo, links and these details on a public page. I can ask for it to come down anytime.", consent: true } } }
  };
  let count = 0;
  function build(host, spec) {
    const field = ([key, f]) => {
      if (f.consent) return `<label class="check full"><input type="checkbox" name="${key}" value="Yes" required><span>${esc(f.label)}</span></label>`;
      if (f.checks) return `<fieldset class="full picks"><legend>${esc(f.label)} (optional)</legend>${f.checks.map((c) => `<label class="check"><input type="checkbox" name="${key}" value="${esc(c)}"><span>${esc(c)}</span></label>`).join("")}</fieldset>`;
      const extra = f.optional ? "" : " required";
      const label = `${esc(f.label)}${f.optional ? " (optional)" : ""}`;
      const control = f.options ? `<select name="${key}"${extra}><option value="">Choose one</option>${f.options.map((o) => `<option>${esc(o)}</option>`).join("")}</select>`
        : f.area ? `<textarea name="${key}" rows="4" maxlength="1200"${extra}></textarea>`
        : `<input name="${key}" type="${f.type || "text"}" maxlength="300"${f.auto ? ` autocomplete="${f.auto}"` : ""}${f.hint ? ` placeholder="${f.hint}"` : ""}${extra}>`;
      return `<label${f.area ? ' class="full"' : ""}>${label} ${control}</label>`;
    };
    const id = `msg-${count += 1}`;
    host.innerHTML = `<form class="card" novalidate>${Object.entries(spec.fields).map(field).join("")}<p class="msg full" role="status" id="${id}"></p><p class="full"><button class="btn solid" type="submit">Write the email</button></p><p class="full fine">This opens your email app with everything filled in. Nothing is sent until you press Send there.${spec.photo ? " Attach your photo to that email." : ""}</p></form>`;
    const form = host.firstChild;
    const message = $(id);
    form.addEventListener("input", (event) => { event.target.removeAttribute("aria-invalid"); message.textContent = ""; });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const controls = [...form.elements].filter((c) => c.name);
      const bad = controls.filter((c) => !c.checkValidity() || (c.required && !c.value.trim()));
      for (const c of controls) c.setAttribute("aria-invalid", String(bad.includes(c)));
      if (bad.length) {
        message.className = "msg bad full";
        message.textContent = bad[0].type === "checkbox" ? "Please tick both boxes so we can put your page up." : bad[0].value.trim() ? (bad[0].type === "url" ? "Links need to start with https://" : "That email address does not look right.") : "Please fill in the marked fields.";
        return bad[0].focus();
      }
      const data = new FormData(form);
      const lines = Object.entries(spec.fields).map(([k, f]) => [f.label.replace(/[?.]$/, ""), data.getAll(k).map((v) => v.trim()).filter(Boolean).join(", ")]).filter(([, v]) => v).map(([l, v]) => `${l}: ${v}`);
      if (spec.photo) lines.push("", "My photo is attached.");
      location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(`Music House: ${spec.subject}`)}&body=${encodeURIComponent(lines.join("\r\n"))}`;
      message.className = "msg full";
      message.textContent = `Your email app should be open now. If it is not, write to ${EMAIL}.`;
    });
  }
  for (const [name, spec] of Object.entries(FORMS)) build(document.querySelector(`[data-form=${name}]`), spec);
  let chosen = "";
  $("choices").innerHTML = Object.entries(TYPES).map(([id, t]) => `<a class="btn" href="#submissions/${id}">${t.name}</a>`).join("");
  function choose(type) {
    const next = type || "music";
    if (next === chosen) return;
    chosen = next;
    for (const link of all("#choices a")) { if (link.hash === `#submissions/${chosen}`) link.setAttribute("aria-current", "true"); else link.removeAttribute("aria-current"); }
    build(document.querySelector("[data-form=submissions]"), TYPES[chosen]);
  }

  function prefill(text) {
    const box = document.querySelector("[data-form=submissions] [name=who]") || document.querySelector("[data-form=submissions] [name=newer]");
    if (box && text && !box.value) box.value = text;
  }

  /* Events come from the Artist Event Radar: its own event list, saved as events.json. Past, canceled and unconfirmed ones never show. */
  const filters = $("radar-filters");
  let events = [];
  const time = (value) => { const t = Date.parse(value); return Number.isNaN(t) ? null : t; };
  const upcoming = (e) => {
    const start = time(e.start_at);
    if (start === null || !e.title || !e.town || !e.state || (e.status && e.status !== "publisher-listed") || !/^https?:\/\//i.test(e.source_url || "")) return false;
    return (time(e.expires_at) ?? time(e.end_at) ?? start + 864e5) > Date.now();
  };
  const miles = (a, b) => { const r = Math.PI / 180, x = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 7918 * Math.asin(Math.sqrt(x)); };
  const at = (e) => (Number.isFinite(e.latitude) && Number.isFinite(e.longitude) ? [e.latitude, e.longitude] : null);
  const ZONES = { "America/Chicago": "AL AR IA IL KS LA MN MO MS ND NE OK SD TN TX WI", "America/Denver": "CO ID MT NM UT WY", "America/Phoenix": "AZ", "America/Los_Angeles": "CA NV OR WA", "America/Anchorage": "AK", "Pacific/Honolulu": "HI" };
  const zone = (state) => Object.keys(ZONES).find((z) => ZONES[z].split(" ").includes(state)) || "America/New_York";
  const gig = (e) => {
    const d = new Date(e.start_at); const show = (o) => d.toLocaleString("en-US", { timeZone: zone(e.state), ...o });
    return `<article class="gig"><div class="when"><b>${show({ month: "short", day: "numeric" })}</b><span>${show({ weekday: "short" })}, ${show({ hour: "numeric", minute: "2-digit" })}</span></div><div><h3>${esc(e.title)}</h3><p>${esc([e.category, e.venue, `${e.town}, ${e.state}`].filter(Boolean).join(" · "))}</p></div><a class="btn" href="${esc(e.source_url)}" target="_blank" rel="noopener">See the listing</a></article>`;
  };
  const place = (e) => `${e.town}, ${e.state}`;
  function fill(name, any, values) { const s = filters.elements[name]; const old = s.value; const list = [...new Set(values.filter(Boolean))].sort(); s.innerHTML = `<option value="">${any}</option>${list.map((v) => `<option>${esc(v)}</option>`).join("")}`; if (list.includes(old)) s.value = old; }
  function drawEvents() {
    const live = events.filter(upcoming).sort((a, b) => time(a.start_at) - time(b.start_at));
    filters.hidden = !live.length;
    if (!live.length) { $("radar-count").textContent = ""; $("radar-list").innerHTML = `<p>Nothing is listed right now. <a href="#submissions/event">Add yours early</a>.</p>`; return; }
    const f = Object.fromEntries(new FormData(filters));
    fill("state", "Any state", live.map((e) => e.state));
    const inState = live.filter((e) => !f.state || e.state === f.state);
    fill("county", "Any county", inState.map((e) => e.county));
    fill("town", "Any city", inState.filter((e) => !filters.elements.county.value || e.county === filters.elements.county.value).map((e) => e.town));
    fill("near", "Anywhere", live.filter(at).map(place));
    fill("category", "Any type", live.map((e) => e.category));
    const v = Object.fromEntries(new FormData(filters));
    const center = v.near && at(live.find((e) => place(e) === v.near && at(e)));
    const shown = live.filter((e) => (!v.state || e.state === v.state) && (!v.county || e.county === v.county) && (!v.town || e.town === v.town) && (!v.category || e.category === v.category)
      && (!v.q || `${e.title} ${e.venue || ""} ${e.organizer || ""}`.toLowerCase().includes(v.q.trim().toLowerCase())) && (!center || (at(e) && miles(center, at(e)) <= Number(v.miles))));
    $("radar-count").textContent = `${shown.length} ${shown.length === 1 ? "event" : "events"}`;
    $("radar-list").innerHTML = shown.map(gig).join("") || "<p>Nothing matches those filters.</p>";
  }
  filters.addEventListener("input", drawEvents);
  filters.addEventListener("submit", (event) => event.preventDefault());
  filters.addEventListener("reset", () => setTimeout(drawEvents));
  drawEvents();
  fetch("events.json", { cache: "no-cache" }).then((r) => r.json()).then((data) => {
    events = Array.isArray(data) ? data : data.events || []; drawEvents();
    const checked = Math.max(...events.map((e) => time(e.last_verified) || 0));
    if (checked > 0) $("radar-note").textContent = `Public listings, last checked ${new Date(checked).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}. Confirm with the organizer before you go. Distances are from the town center.`;
    window.dispatchEvent(new Event("nabi:events"));
  }).catch(() => {});
  setInterval(drawEvents, 600000);

  window.NABI = { esc, gig, upcoming: () => events.filter(upcoming).sort((a, b) => time(a.start_at) - time(b.start_at)) };
  route(true);
})();
