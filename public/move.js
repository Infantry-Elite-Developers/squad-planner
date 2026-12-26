(() => {
  const from = "https://elite.myftp.org";
  const to = "https://elitehub.ru";
  const mark = "#move=";
  const own = (box) =>
    Object.keys(box)
      .filter((k) => k.startsWith("sqp:"))
      .map((k) => [k, box.getItem(k)])
      .sort((a, b) => a[1].length - b[1].length);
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
      if (document.referrer !== from + "/" || localStorage.getItem("sqp:moved")) return;
      for (const [box, list] of [
        [localStorage, pack.local],
        [sessionStorage, pack.session],
      ])
        for (const [k, v] of list)
          if (k.startsWith("sqp:") && box.getItem(k) === null) box.setItem(k, v);
      localStorage.setItem("sqp:moved", "1");
    }
  } catch {
    if (location.origin === from)
      location.replace(to + "/" + location.search + location.hash);
  }
})();
