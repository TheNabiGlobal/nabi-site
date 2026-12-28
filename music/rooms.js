(() => {
  "use strict";
  /* Artists, releases, connections and organizations, all from data/db.json with one ID each. */
  const $ = (id) => document.getElementById(id);
  const { esc, gig, upcoming } = window.NABI;
  const LANES = { chh: "Christian hip-hop", crossover: "Crossover and adjacent", gospel: "Gospel and soul", mainstream: "Mainstream, for connections" };
  const PAGE = 48;
  let db = null;
  let A, R, O, byArtist;
  const link = (url) => (/^(https:\/\/|#)/.test(url || "") ? url : "");
  const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
  const fold = (s) => String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const names = (r) => r.artists.map((id) => A[id].name).join(", ") || "Various artists";
  const nameLinks = (r) => r.artists.map((id) => `<a href="#artist/${id}">${esc(A[id].name)}</a>`).join(", ") || "Various artists";
  const place = (x) => (x.place ? [x.place.city, x.place.region].filter(Boolean).join(", ") : "");
  const year = (r) => (r.date || "").slice(0, 4);
  const day = (d) => (d.length > 4 ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : d);
  // Search links, because these services give no public list to match a release to its exact page.
  const listen = (r) => { const q = encodeURIComponent([r.title, r.artists.length ? names(r) : ""].join(" ").trim()); return [["Spotify", `https://open.spotify.com/search/${q}`], ["SoundCloud", `https://soundcloud.com/search?q=${q}`], ["YouTube", `https://www.youtube.com/results?search_query=${q}`]].map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="Find ${esc(r.title)} on ${n}">${n}</a>`).join(""); };
  const youtube = (text) => `https://www.youtube.com/results?search_query=${encodeURIComponent(text)}`;
  const cite = (ids) => `<details class="src"><summary>${plural(ids.length, "source")}</summary><ul>${ids.map((s) => `<li><a href="${esc(db.sources[s].url)}" target="_blank" rel="noopener">${esc(db.sources[s].name)}</a></li>`).join("")}</ul></details>`;

  /* Saved and recent records stay on this device only. */
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(`nabi-${k}`)) || []; } catch { return []; } }, set(k, v) { try { localStorage.setItem(`nabi-${k}`, JSON.stringify(v)); } catch { /* private window */ } } };
  let saved = new Set(store.get("saved"));
  const saveText = (id) => (saved.has(id) ? "Saved to my crate" : "Save to my crate");
  const saveButton = (id) => `<button type="button" class="save" data-save="${id}" aria-pressed="${saved.has(id)}">${saveText(id)}</button>`;

  /* Covers belong to Apple's store listing, so every one leads to its Apple Music link. A painted tile stands in when there is none. */
  const art = new Map(); // Apple Music number -> cover address
  const cover = (x, title, size = 400, eager = false) => (art.has(x?.apple) ? `<img class="cover" src="${esc(art.get(x.apple).replace("/100x100bb.", `/${size}x${size}bb.`))}" width="${size}" height="${size}"${eager ? "" : ' loading="lazy"'} alt="" data-title="${esc(title)}">` : tile(title, x?.apple && `${x.apple}|${size}`));
  function lookUp(ids) {
    window.nabiCovers ||= (data) => {
      for (const x of data.results || []) if (/^https:\/\/[\w.-]+\.mzstatic\.com\/.*\/100x100bb\./.test(x.artworkUrl100 || "")) art.set(String(x.collectionId), x.artworkUrl100);
      for (const spot of document.querySelectorAll("[data-cover]")) { const [id, size] = spot.dataset.cover.split("|"); if (art.has(id)) spot.outerHTML = cover({ apple: id }, spot.textContent, Number(size)); }
    };
    for (let i = 0; i < ids.length; i += 150) {
      const script = document.createElement("script");
      script.src = `https://itunes.apple.com/lookup?id=${ids.slice(i, i + 150).join(",")}&country=us&callback=nabiCovers`;
      script.onload = script.onerror = () => script.remove();
      document.head.append(script);
    }
  }
  document.addEventListener("error", (e) => { if (e.target.matches?.("img.cover")) e.target.outerHTML = tile(e.target.dataset.title); }, true);
  const apple = (x) => `https://music.apple.com/us/album/${x.apple}`;
  const badge = (x, title) => (x?.apple ? `<a class="badge" href="${apple(x)}" target="_blank" rel="noopener"><img src="https://toolbox.marketingtools.apple.com/api/v2/badges/listen-on-apple-music/badge/en-us" width="140" height="40" alt="Listen to ${esc(title)} on Apple Music"></a>` : "");
  const tile = (text, id) => `<span class="tile" aria-hidden="true"${id ? ` data-cover="${esc(id)}"` : ""}><i>${esc(text)}</i></span>`;
  const record = (r) => `<li class="rec"><a href="#song/${r.id}">${cover(r, r.title)}<b>${esc(r.title)}</b></a><span class="facts">${esc(names(r))}</span><span class="facts">${esc([year(r), r.styles[0]].filter(Boolean).join(" · "))}</span>${flips(r)}</li>`;
  const flips = (r) => db.relations.filter((x) => x.kind === "sample" && x.to === r.id).map((x) => `<a class="flip" href="#song/${x.from}">Sampled by ${esc(names(R[x.from]))}</a>`).join("");
  const thumb = (r) => `<a class="thumb" href="#song/${r.id}" tabindex="-1" aria-hidden="true">${cover(r, r.title, 160)}</a>`;
  const row = (r, extra = "") => `<li class="pic">${thumb(r)}<div><a href="#song/${r.id}"><b>${esc(r.title)}</b></a><span>${nameLinks(r)}</span>${extra ? `<em>${esc(extra)}</em>` : ""}</div></li>`;
  /* An artist shows their own photo if they sent one, otherwise a cover from their own music. */
  const pictureOf = (a) => a.cover || [...(byArtist[a.id] || []), ...db.releases.filter((r) => r.producers?.includes(a.id))].filter((r) => r.apple).sort((x, y) => (y.artists[0] === a.id) - (x.artists[0] === a.id) || (y.date || "0").localeCompare(x.date || "0"))[0];
  const face = (a) => {
    const photo = a.member?.photo;
    const n = (byArtist[a.id] || []).length;
    return `<li><a class="face" href="#artist/${a.id}">${photo ? `<img src="../assets/music/artists/${esc(photo.src)}" width="1080" height="1350" loading="lazy" alt="">` : cover(pictureOf(a), a.name)}<b>${esc(a.name)}</b><span>${esc([a.roles.join(", "), place(a)].filter(Boolean).join(" · "))}</span><span>${n ? plural(n, "recording") : LANES[a.lane]}</span></a></li>`;
  };
  const isAlbum = (r) => ["album", "EP", "compilation"].includes(r.type);

  /* A list with a filter form, a count and a Show more button. */
  function shelf(id, { fill = {}, match, draw, noun, empty = "Nothing matches those filters." }) {
    const form = $(`${id}-filters`); const list = $(`${id}-list`); const count = $(`${id}-count`);
    let limit = PAGE;
    for (const [name, [any, values]] of Object.entries(fill)) {
      const tally = new Map(); for (const v of values) if (v) tally.set(v, (tally.get(v) || 0) + 1);
      form.elements[name].innerHTML = `<option value="">${any}</option>${[...tally].sort((a, b) => String(a[0]).localeCompare(b[0])).map(([v, n]) => `<option value="${esc(v)}">${esc(name === "lane" ? LANES[v] : v)} (${n})</option>`).join("")}`;
    }
    const render = () => {
      const f = Object.fromEntries(new FormData(form)); const words = fold(f.q || "").split(/\s+/).filter(Boolean);
      const hits = match(f, (text) => { const t = fold(text); return words.every((w) => t.includes(w)); });
      if (count) count.textContent = plural(hits.length, ...noun);
      list.innerHTML = hits.length ? draw(hits.slice(0, limit)) + (hits.length > limit ? `<p class="more"><button type="button" class="btn" data-more>Show more</button></p>` : "") : `<p>${f.show === "saved" ? "You have not saved any records yet." : empty}</p>`;
    };
    form.addEventListener("input", () => { limit = PAGE; render(); });
    form.addEventListener("submit", (e) => e.preventDefault());
    form.addEventListener("reset", () => setTimeout(() => { limit = PAGE; render(); }));
    list.addEventListener("click", (e) => { if (e.target.closest("[data-more]")) { const at = limit; limit += PAGE; render(); list.querySelectorAll("li")[at]?.querySelector("a")?.focus(); } });
    render();
    return render;
  }

  const connection = (x) => {
    const n = R[x.from], o = R[x.to];
    const side = (r) => `<div class="side">${thumb(r)}<div><a href="#song/${r.id}"><b>${esc(r.title)}</b></a><span>${nameLinks(r)}</span><span class="facts">${esc(year(r))}</span></div></div>`;
    return `<article class="link">${side(o)}<p class="verb">${{ sample: "sampled by", tribute: "named by" }[x.kind] || esc(x.kind)}</p>${side(n)}<div class="proof"><span class="tag">${x.level === "documented" ? "Backed by several sources" : "Reported by one source"}</span>${cite(x.sources)}</div></article>`;
  };

  /* One big box that slides through the newest releases. */
  const slider = (rs) => (rs.length ? `<div class="slider" id="slider" role="group" aria-roledescription="carousel" aria-label="New releases"><div class="track" tabindex="-1">${rs.map((r, i) => `<div class="slide" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${rs.length}"${i ? " inert" : ""}><a class="art" href="${apple(r)}" target="_blank" rel="noopener" aria-label="${esc(r.title)} on Apple Music">${cover(r, r.title, 600, i < 2)}</a>
    <div class="words"><p class="facts">${esc(day(r.date))}</p><h3>${esc(r.title)}</h3><p>${nameLinks(r)}</p><p class="cta">${badge(r, r.title)}<a class="btn" href="#song/${r.id}">About it</a></p><p class="also">${listen(r)}</p></div></div>`).join("")}</div>
    <div class="dots">${rs.map((r, i) => `<button type="button" data-slide="${i}" aria-label="Show ${esc(r.title)}"${i ? "" : ' aria-current="true"'}></button>`).join("")}<button type="button" class="pause" data-pause>Pause</button></div></div>` : "");
  function runSlider(rs) {
    const box = $("slider"), track = box.querySelector(".track"), slides = [...track.children], dots = [...box.querySelectorAll("[data-slide]")], pause = box.querySelector("[data-pause]");
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let at = 0, stopped = calm, held = false, visible = false;
    const mark = (i) => { at = i; slides.forEach((s, n) => { s.inert = n !== i; }); dots.forEach((d, n) => (n === i ? d.setAttribute("aria-current", "true") : d.removeAttribute("aria-current"))); };
    const go = (i) => track.scrollTo({ left: i * track.clientWidth, behavior: calm ? "instant" : "smooth" });
    const label = () => { pause.textContent = stopped ? "Play" : "Pause"; pause.setAttribute("aria-label", stopped ? "Start the slides" : "Pause the slides"); };
    label();
    let settle;
    track.addEventListener("scroll", () => { clearTimeout(settle); settle = setTimeout(() => { if (track.clientWidth) mark(Math.round(track.scrollLeft / track.clientWidth)); }, 90); });
    addEventListener("resize", () => track.scrollTo({ left: at * track.clientWidth, behavior: "instant" }));
    box.addEventListener("click", (e) => {
      const dot = e.target.closest("[data-slide]");
      if (dot) { stopped = true; label(); go(Number(dot.dataset.slide)); }
      if (e.target.closest("[data-pause]")) { stopped = !stopped; label(); }
    });
    track.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") { stopped = true; label(); } });
    box.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") held = true; }); box.addEventListener("pointerleave", () => { held = false; });
    track.addEventListener("focusin", () => { held = true; }); track.addEventListener("focusout", () => { held = false; });
    new IntersectionObserver(([x]) => { visible = x.isIntersecting; }, { threshold: 0.3 }).observe(box);
    setInterval(() => { if (!stopped && !held && visible && !document.hidden) go((at + 1) % slides.length); }, 3000);
  }

  /* The Producer's Crate has two sides: the records, and the songs that sampled them. #roots is the second one. */
  function view(name) {
    const sampled = name === "roots";
    $("dig").hidden = sampled; $("flipped").hidden = !sampled;
    document.querySelector("#room-crate .mural").style.setProperty("--m", `url(../assets/music/murals/${sampled ? "roots" : "crate"}.webp)`);
    for (const [id, on] of [["see-records", !sampled], ["see-sampled", sampled]]) on ? $(id).setAttribute("aria-current", "page") : $(id).removeAttribute("aria-current");
  }
  let redrawCrate = () => {};
  function setup() {
    const chh = db.releases.filter((r) => r.styles.includes("Christian hip-hop"));
    const fresh = chh.filter((r) => r.date.length === 10).sort((a, b) => b.date.localeCompare(a.date));
    const cutoff = fresh.length ? new Date(Date.parse(fresh[0].date) - 45 * 864e5).toISOString().slice(0, 10) : "";
    const recentOnes = fresh.filter((r) => r.date >= cutoff);
    const latest = fresh.filter((r) => r.date === fresh[0]?.date);
    const slides = fresh.filter((r) => r.apple && isAlbum(r)).slice(0, 8), singles = fresh.filter((r) => !isAlbum(r)).slice(0, 30);
    $("hot").innerHTML = latest.length ? `<div class="drops">${slider(slides)}<div class="singles"><h3 id="singles-title">New singles</h3><ul class="rows" tabindex="0" aria-labelledby="singles-title">${singles.map((r) => row(r)).join("")}</ul></div></div>` : "<p>No releases are listed yet.</p>";
    if (slides.length) runSlider(slides);
    shelf("new", { noun: ["release"], match: (f, has) => recentOnes.filter((r) => (!f.type || (f.type === "album") === isAlbum(r)) && has(`${r.title} ${names(r)}`)),
      draw: (hits) => [...new Set(hits.map((r) => r.date))].map((d) => `<h2 class="date">${day(d)}</h2><ul class="rows">${hits.filter((r) => r.date === d).map((r) => row(r, r.type)).join("")}</ul>`).join("") });

    shelf("artist", { noun: ["profile"], fill: { lane: ["Every lane", db.artists.map((a) => a.lane)], role: ["Any role", db.artists.flatMap((a) => a.roles)], region: ["Anywhere", db.artists.map((a) => a.place?.region)] },
      match: (f, has) => db.artists.filter((a) => (!f.lane || a.lane === f.lane) && (!f.role || a.roles.includes(f.role)) && (!f.region || a.place?.region === f.region) && has(`${a.name} ${place(a)} ${a.note}`)),
      draw: (hits) => `<ul class="faces">${hits.map(face).join("")}</ul>`, empty: `No artist by that name yet. <a href="#submissions/claim">Tell us who is missing</a>.` });

    const mainstream = new Set(["Hip-hop", "R&B", "House"]);
    const crate = db.releases.filter((r) => !r.styles.every((s) => mainstream.has(s)));
    const decade = (r) => (year(r) ? `${year(r).slice(0, 3)}0s` : "");
    const label = (r) => O[r.label]?.name || "";
    const sampled = new Set(db.relations.map((x) => x.to));
    crate.sort((x, y) => (sampled.has(y.id) - sampled.has(x.id)) || (Boolean(y.apple) - Boolean(x.apple))); // sampled records lead
    redrawCrate = shelf("crate", { noun: ["record"], fill: { style: ["Every style", crate.flatMap((r) => r.styles)], decade: ["Any decade", crate.map(decade)], label: ["Any label", crate.map(label)] },
      match: (f, has) => {
        const recent = store.get("recent");
        const pool = f.show === "recent" ? recent.map((id) => R[id]).filter(Boolean) : crate;
        return pool.filter((r) => (!f.style || r.styles.includes(f.style)) && (!f.decade || decade(r) === f.decade) && (!f.label || label(r) === f.label)
          && (f.show !== "saved" || saved.has(r.id)) && (f.show !== "linked" || sampled.has(r.id)) && has(`${r.title} ${names(r)} ${label(r)} ${r.styles.join(" ")}`));
      }, draw: (hits) => `<ul class="records">${hits.map(record).join("")}</ul>` });
    $("pull").addEventListener("click", () => { location.hash = `song/${crate[Math.floor(Math.random() * crate.length)].id}`; });

    shelf("roots", { noun: ["connection"], match: (f, has) => db.relations.filter((x) => (!f.level || x.level === f.level) && has([x.from, x.to].map((id) => `${R[id].title} ${names(R[id])}`).join(" "))), draw: (hits) => hits.map(connection).join("") });

    $("members").innerHTML = `<ul class="faces">${db.artists.filter((a) => a.member).map(face).join("")}</ul>`;
    const venues = new Map(upcoming().filter((e) => e.venue).map((e) => [`${e.venue}|${e.town}`, { name: e.venue, kind: "Hosting a show", place: { city: e.town, region: e.state }, note: e.title, url: e.source_url }]));
    const orgs = [...db.orgs, ...venues.values()];
    shelf("org", { noun: ["listing"], fill: { kind: ["Every type", orgs.map((o) => o.kind)] }, match: (f, has) => orgs.filter((o) => (!f.kind || o.kind === f.kind) && has(`${o.name} ${place(o)} ${o.note}`)),
      draw: (hits) => `<ul class="rows two">${hits.map((o) => `<li>${o.id && o.kind === "Record label" ? `<a href="#label/${o.id}"><b>${esc(o.name)}</b></a>` : link(o.url) ? `<a href="${esc(o.url)}" target="_blank" rel="noopener"><b>${esc(o.name)}</b></a>` : `<b>${esc(o.name)}</b>`}<span>${esc([o.kind, place(o)].filter(Boolean).join(" · "))}</span><span>${esc(o.note)}</span></li>`).join("")}</ul>` });
    local();
  }
  function local() {
    if (!db) return;
    $("local-artists").innerHTML = `<ul class="faces">${db.artists.filter((a) => a.place?.region === "FL").sort((a, b) => Boolean(b.member) - Boolean(a.member)).map(face).join("")}</ul>`;
    const towns = new Set(["Orlando", "Kissimmee", "St. Cloud", "Longwood", "Sanford", "Winter Park", "Lakeland", "Clermont", "Apopka", "Winter Garden", "Ocoee", "Altamonte Springs", "Davenport", "Haines City"]);
    const near = upcoming().filter((e) => e.state === "FL" && towns.has(e.town));
    $("local-shows").innerHTML = near.map(gig).join("") || `<p>No local shows are listed right now. <a href="#submissions/event">Add yours</a>.</p>`;
  }

  /* One page each for an artist, a recording and a label. */
  const section = (title, body) => (body ? `<section><h2>${title}</h2>${body}</section>` : "");
  const list = (rs) => `<ul class="rows">${rs.map((r) => row(r, [r.type, r.date && day(r.date)].filter(Boolean).join(", "))).join("")}</ul>`;
  const people = (ids) => (ids.length ? `<ul class="tags">${ids.map((id) => `<li><a href="#artist/${id}">${esc(A[id].name)}</a></li>`).join("")}</ul>` : "");
  function artistPage(a) {
    const mine = [...(byArtist[a.id] || [])].sort((x, y) => (y.date || "0").localeCompare(x.date || "0"));
    const made = db.releases.filter((r) => r.producers?.includes(a.id));
    const partners = [...new Set([...mine, ...made].flatMap((r) => [...r.artists, ...(r.producers || [])]))].filter((id) => id !== a.id);
    const groups = db.artists.filter((g) => g.members?.includes(a.id)).map((g) => g.id);
    const links = db.relations.filter((x) => R[x.from].artists.includes(a.id) || R[x.to].artists.includes(a.id));
    const shows = a.name.length > 3 ? upcoming().filter((e) => fold(e.title).includes(fold(a.name))) : [];
    const m = a.member;
    const pic = m?.photo ? null : pictureOf(a);
    return `<div class="hero${m?.photo ? " withphoto" : pic ? " withphoto withcover" : ""}"><div class="inside">${m?.photo ? `<img src="../assets/music/artists/${esc(m.photo.src)}" width="1080" height="1350" alt="${esc(m.photo.alt)}">` : pic ? `<figure>${cover(pic, pic.title, 600, true)}<figcaption>Cover of ${esc(pic.title)}</figcaption>${badge(pic, pic.title)}</figure>` : ""}<div>
      <h1 tabindex="-1">${esc(a.name)}</h1><p class="lead">${esc(m?.tagline || a.note || LANES[a.lane])}</p>
      <p class="facts">${esc([a.roles.join(", "), place(a), LANES[a.lane]].filter(Boolean).join(" · "))}</p>
      ${m ? m.about.map((p) => `<p>${esc(p)}</p>`).join("") : ""}
      <p class="cta">${m ? `<a class="btn solid" href="mailto:info@thenabiglobal.com?subject=${encodeURIComponent(`Music House: connect with ${a.name}`)}">Work with ${esc(a.name)}</a>` : ""}${a.links.filter((l) => link(l.url)).map((l) => `<a class="btn" href="${esc(l.url)}"${l.url[0] === "#" ? "" : ' target="_blank" rel="noopener"'}>${esc(l.label)}</a>`).join("")}${m ? "" : `<a class="btn" href="${esc(youtube(`${a.name} ${a.lane === "gospel" ? "gospel" : "music"}`))}" target="_blank" rel="noopener">Search YouTube</a>`}</p></div></div></div>
      <div class="inside sections">
      ${section("Gallery", m?.photos?.length ? `<div class="gallery">${m.photos.map((p) => `<img src="../assets/music/artists/${esc(p.src)}" width="1080" height="1350" loading="lazy" alt="${esc(p.alt)}">`).join("")}</div>` : "")}
      ${section("Shows", shows.map(gig).join(""))}
      ${section("Music", mine.length ? list(mine) : "")}
      ${section("Produced", made.length ? list(made) : "")}
      ${section("Members", people(a.members || []))}${section("Part of", people(groups))}
      ${section("Worked with", people(partners))}
      ${section("Songs Sampled", links.map(connection).join(""))}
      ${m ? "" : `<section class="note"><p>This page was put together from public sources${mine.length ? ", so it may be missing music" : ". No music is listed yet"}.</p><p class="cta"><a class="btn" href="#submissions/claim/${encodeURIComponent(a.name.replace(/\//g, " "))}">Claim or fix this page</a></p>${cite(a.sources)}</section>`}</div>`;
  }
  function songPage(r) {
    const links = db.relations.filter((x) => x.from === r.id || x.to === r.id);
    const more = r.artists.flatMap((id) => byArtist[id]).filter((x, i, all) => x.id !== r.id && all.indexOf(x) === i).slice(0, 12);
    const o = O[r.label];
    const like = db.releases.filter((x) => x.id !== r.id && !more.includes(x) && x.styles[0] === r.styles[0] && x.artists.every((id) => !r.artists.includes(id))).slice(0, 6);
    return `<div class="hero"><div class="inside record">${cover(r, r.title, 600, true)}<div><h1 tabindex="-1">${esc(r.title)}</h1><p class="lead">${nameLinks(r)}</p>
      <dl><dt>Type</dt><dd>${esc(r.type[0].toUpperCase() + r.type.slice(1))}</dd>${r.date ? `<dt>Released</dt><dd>${esc(day(r.date))}</dd>` : ""}${o ? `<dt>Label</dt><dd><a href="#label/${o.id}">${esc(o.name)}</a></dd>` : ""}${r.producers ? `<dt>Producer</dt><dd>${r.producers.map((id) => `<a href="#artist/${id}">${esc(A[id].name)}</a>`).join(", ")}</dd>` : ""}<dt>Style</dt><dd>${esc(r.styles.join(", "))}</dd></dl>
      <p class="cta">${badge(r, r.title)}${saveButton(r.id)}</p><p class="also"><span>Find it on</span>${listen(r)}</p></div></div></div>
      <div class="inside sections">${section("Songs Sampled", links.map(connection).join(""))}${section("More from them", more.length ? list(more) : "")}${section("Dig further", like.length ? `<ul class="records six">${like.map(record).join("")}</ul>` : "")}
      <section class="note">${cite(r.sources)}<p class="cta"><a class="btn" href="#submissions/connection/${encodeURIComponent(`${r.title}, ${names(r)}`.replace(/\//g, " "))}">Know what this samples?</a></p></section></div>`;
  }
  function labelPage(o) {
    const out = db.releases.filter((r) => r.label === o.id);
    return `<div class="hero"><div class="inside"><div><h1 tabindex="-1">${esc(o.name)}</h1><p class="lead">${esc(o.note || "Record label")}</p><p class="facts">${esc(place(o))}</p>${link(o.url) ? `<p class="cta"><a class="btn" href="${esc(o.url)}" target="_blank" rel="noopener">Official site</a></p>` : ""}</div></div></div>
      <div class="inside sections">${section("Artists", people([...new Set(out.flatMap((r) => r.artists))]))}${section("Recordings", out.length ? list(out) : "")}<section class="note">${cite(o.sources)}</section></div>`;
  }
  let shown = "";
  function open(name, id, first) {
    if (!db) return;
    const thing = { artist: A, song: R, label: O }[name][id];
    const page = $("page");
    if (shown !== `${name}/${id}`) {
      if (name === "song" && thing) store.set("recent", [id, ...store.get("recent").filter((x) => x !== id)].slice(0, 24));
      page.innerHTML = thing ? { artist: artistPage, song: songPage, label: labelPage }[name](thing) : `<div class="inside"><h1 tabindex="-1">Not in the House yet</h1><p>That page does not exist. <a href="#artists">Search the artists</a>.</p></div>`;
      shown = `${name}/${id}`;
    }
    document.title = `${thing ? thing.name || thing.title : "Not found"} · NABI Music House`;
    scrollTo({ top: 0, behavior: "instant" });
    if (!first) page.querySelector("h1").focus({ preventScroll: true });
  }
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-save]");
    if (!button) return;
    const id = button.dataset.save;
    saved = new Set(store.get("saved").length ? store.get("saved") : saved);
    if (saved.has(id)) saved.delete(id); else saved.add(id);
    store.set("saved", [...saved]);
    for (const b of document.querySelectorAll(`[data-save="${id}"]`)) { b.setAttribute("aria-pressed", String(saved.has(id))); b.textContent = saveText(id); }
  });
  window.addEventListener("nabi:room", ({ detail }) => { if (detail.room === "page") open(detail.name, detail.id); else { shown = ""; if (detail.room === "crate") { view(detail.name); redrawCrate(); } } });
  window.addEventListener("nabi:events", local);
  const eventsReady = new Promise((done) => { window.addEventListener("nabi:events", done, { once: true }); setTimeout(done, 2500); });
  Promise.all([fetch("data/db.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), eventsReady]).then(([data]) => {
    db = data;
    const index = (rows) => Object.fromEntries(rows.map((x) => [x.id, x]));
    A = index(db.artists); R = index(db.releases); O = index(db.orgs); byArtist = {};
    for (const r of db.releases) for (const id of r.artists) (byArtist[id] ||= []).push(r);
    setup();
    lookUp([...new Set([...db.releases, ...db.artists.map((a) => a.cover || {})].map((x) => x.apple).filter(Boolean))]);
    const [name, id] = decodeURIComponent(location.hash.slice(1)).split("/");
    if (["artist", "song", "label"].includes(name)) open(name, id, true);
    view(name);
  }).catch(() => {
    for (const id of ["hot", "new-list", "artist-list", "crate-list", "roots-list", "members", "org-list", "local-artists"]) $(id).innerHTML = "<p>This part did not load. Refresh the page to try again.</p>";
    $("page").innerHTML = `<div class="inside"><h1 tabindex="-1">This page did not load</h1><p>Refresh to try again.</p></div>`;
  });
})();
