import assert from "node:assert/strict";
import { test } from "node:test";
import { server } from "./util.ts";

test("reports are found in any letter case and their author gets the whole text", async (t) => {
  const keep = { ...process.env };
  process.env.REPORT_CHANNEL = "chan";
  process.env.DISCORD_BOT = "bot-token";
  process.env.REPORT_PING = "9";
  const s = await server();
  t.after(async () => {
    await s.close();
    for (const k of ["REPORT_CHANNEL", "DISCORD_BOT", "REPORT_PING"])
      if (keep[k] === undefined) delete process.env[k];
      else process.env[k] = keep[k];
  });
  const dev = await s.user("9", "dev");
  const member = await s.user("1", "member");
  const text = `Карта не грузится 100% ${"подробности ".repeat(40)}конец`;
  const sent = (await s.call(member, "POST", "/api/report", { text })).json();
  for (const q of ["Карта", "карта", "КАРТА", "НЕ грузится 100%"]) {
    const list = (await s.call(dev, "GET", `/api/reports?q=${encodeURIComponent(q)}`)).json();
    assert.equal(list.length, 1, q);
  }
  assert.equal((await s.call(dev, "GET", "/api/reports?q=100_")).json().length, 0);
  const mine = (await s.call(member, "POST", "/api/reports/check", {})).json();
  assert.equal(mine[0].body, text);
  const guest = (await s.call(null, "POST", "/api/reports/check", { items: [sent] })).json();
  assert.equal(guest[0].body, text);
});
