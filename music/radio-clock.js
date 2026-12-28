/* The station clock. Given the time, it answers one question: which second of which track is on right now?
   Everyone who asks at the same moment gets the same answer, so there is no server and nothing to keep running. */
(() => {
  "use strict";
  const DAY = 86400;
  const clock = (text) => { const [h, m] = String(text).split(":").map(Number); return h * 3600 + (m || 0) * 60; };
  const dayNumber = (text) => Date.parse(text + "T00:00:00Z") / (DAY * 1000);

  function make(data) {
    const tracks = data?.tracks || {};
    const every = data?.spotsEvery || 4;
    const zone = new Intl.DateTimeFormat("en-US", { timeZone: data?.timezone || "America/New_York", hourCycle: "h23", weekday: "short", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    const shows = (data?.shows || []).map((s, index) => ({ ...s, index, from: clock(s.start), to: clock(s.end) || DAY }));
    const real = (id) => tracks[id]?.src && tracks[id].seconds > 0;
    // A track with a release date stays out of every show until that day.
    const usable = (list, date) => (list || []).flat().filter((id) => real(id) && (!tracks[id].release || dayNumber(tracks[id].release) <= date));

    function local(ms) {
      const p = Object.fromEntries(zone.formatToParts(ms).map((x) => [x.type, x.value]));
      return { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), date: Date.UTC(+p.year, p.month - 1, +p.day) / (DAY * 1000), second: +p.hour * 3600 + +p.minute * 60 + +p.second + (((ms % 1000) + 1000) % 1000) / 1000 };
    }
    const on = (s, day, date) => (!s.days || s.days.includes(day)) && (!s.needsTracks || usable(s.tracks, date).length > 0);
    // A show that runs past midnight belongs to the day it started.
    function slot(ms) {
      const t = local(ms);
      for (const s of shows) {
        if (s.from < s.to) { if (on(s, t.day, t.date) && t.second >= s.from && t.second < s.to) return cut({ show: s, date: t.date, into: t.second - s.from, left: s.to - t.second }, t); }
        else if (on(s, t.day, t.date) && t.second >= s.from) return cut({ show: s, date: t.date, into: t.second - s.from, left: DAY - t.second + s.to }, t);
        else if (on(s, (t.day + 6) % 7, t.date - 1) && t.second < s.to) return cut({ show: s, date: t.date - 1, into: DAY - s.from + t.second, left: s.to - t.second }, t);
      }
      return cut({ show: null, date: t.date, into: t.second, left: DAY - t.second }, t);
    }
    // A show listed higher takes over the moment it starts.
    function cut(found, t) {
      const higher = shows.filter((s) => (!found.show || s.index < found.show.index) && on(s, t.day, t.date) && s.from > t.second).map((s) => s.from - t.second);
      return { ...found, left: Math.min(found.left, ...higher) };
    }
    // Same seed, same order, on every listener's phone.
    function mix(list, seed) {
      let x = (seed ^ 0x9e3779b9) >>> 0;
      const next = () => { x = (x + 0x6d2b79f5) >>> 0; let r = Math.imul(x ^ (x >>> 15), 1 | x); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
      return out;
    }
    // Commercials: only from their first day, and only in shows that end before the event starts.
    function spotsFor(s) {
      const ends = s.date * DAY + (s.show ? (s.show.to > s.show.from ? s.show.to : s.show.to + DAY) : DAY);
      return (data?.spots || []).filter((p) => real(p.id) && (!p.from || dayNumber(p.from) <= s.date) && (!p.until || ends <= Date.parse(p.until + ":00Z") / 1000)).map((p) => p.id);
    }

    function at(ms) {
      const s = slot(ms);
      let into = s.into;
      const play = (id) => ({ id, ...tracks[id], offset: into, left: Math.min(tracks[id].seconds - into, s.left), show: s.show });
      // A feature plays once from the top: a teaching or a podcast. "rotate" takes the next one each day.
      let feature = usable(s.show?.tracks, s.date);
      if (s.show?.order === "rotate") { // parts in their own brackets play together: ["part-1", "part-2"]
        const sets = s.show.tracks.map((x) => usable([x], s.date)).filter((x) => x.length);
        feature = sets.length ? sets[(s.date + (s.show.shift || 0)) % sets.length] : [];
      }
      if (s.show?.order === "rotate" || s.show?.order === "listed") {
        for (const id of feature) { if (into < tracks[id].seconds) return play(id); into -= tracks[id].seconds; }
        feature = [];
      }
      const music = feature.length ? feature : usable(data?.rotation, s.date);
      if (!music.length) return null;
      const spots = spotsFor(s);
      let last = null;
      let aired = 0;
      for (let pass = 0; ; pass++) {
        const list = mix(music, s.date * 1009 + (s.show ? s.show.index + 1 : 0) * 97 + pass);
        if (last && list.length > 2 && list[0] === last) [list[0], list[1]] = [list[1], list[0]]; // no track twice in a row
        last = list.at(-1);
        for (let i = 0; i < list.length; i++) {
          if (into < tracks[list[i]].seconds) return play(list[i]);
          into -= tracks[list[i]].seconds;
          if (spots.length && (i + 1) % every === 0) {
            const id = spots[(s.date + aired++) % spots.length];
            if (into < tracks[id].seconds) return play(id);
            into -= tracks[id].seconds;
          }
        }
      }
    }
    const ready = data?.onAir !== false && ((data?.rotation || []).some(real) || shows.some((s) => (s.tracks || []).flat().some(real)));
    return { ready, at, slot, shows, today: (ms) => { const { day, date } = local(ms); return shows.filter((s) => on(s, day, date)).sort((a, b) => a.from - b.from); } };
  }

  window.NABI_CLOCK = { make };
})();
