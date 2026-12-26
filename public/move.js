(() => {
  const from = "https://elite.myftp.org";
  const to = "https://elitehub.ru";
  const mark = "#move=";
  const own = (box) =>
    Object.keys(box)
      .filter((k) => k.startsWith("sqp:"))
      .map((k) => [k, box.getItem(k)])
      .sort((a, b) => a[1].length - b[1].length);
  const done = "2";
  const parse = (text) => {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  };
  const empty = (plan) =>
    !["plans", "lines", "zones"].some((k) => Object.values(plan?.[k] ?? {}).some((l) => l.length));
  try {
    if (location.origin === from) {
      const pack = { hash: location.hash, local: [], session: own(sessionStorage) };
      const link = () =>
        to + "/" + location.search + mark + encodeURIComponent(JSON.stringify(pack));
      let url = link();
      for (const item of own(localStorage)) {
        pack.local.push(item);
        const next = link();
        if (next.length > 1000000) break;
        url = next;
      }
      document.documentElement.style.visibility = "hidden";
      location.replace(url);
    } else if (location.hash.startsWith(mark)) {
      const pack = JSON.parse(decodeURIComponent(location.hash.slice(mark.length)));
      history.replaceState(null, "", location.pathname + location.search + pack.hash);
      if (document.referrer !== from + "/" || localStorage.getItem("sqp:moved") === done)
        return;
      const plan = pack.local.find(([k]) => k === "sqp:v1")?.[1];
      const old = parse(plan ?? null);
      const now = parse(localStorage.getItem("sqp:v1"));
      if (!empty(old) && (empty(now) || now.owner !== old.owner))
        localStorage.setItem("sqp:moved:" + (old.owner || "guest"), plan);
      for (const [box, list] of [
        [localStorage, pack.local],
        [sessionStorage, pack.session],
      ])
        for (const [k, v] of list)
          if (k.startsWith("sqp:") && box.getItem(k) === null) box.setItem(k, v);
      localStorage.setItem("sqp:moved", done);
    }
  } catch {
    if (location.origin === from)
      location.replace(to + "/" + location.search + location.hash);
  }
})();
