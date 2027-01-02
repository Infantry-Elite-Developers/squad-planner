import assert from "node:assert/strict";
import { test } from "node:test";
import { plan, server } from "./util.ts";

test("a removed member needs a new invitation, and the owner can clear what they left", async (t) => {
  const { call, close, user } = await server();
  t.after(close);
  const admin = await user("777", "Admin", []);
  const owner = await user("100", "Owner", []);
  const member = await user("200", "Member", []);
  const other = await user("300", "Other", []);
  const path = "/api/organizations/applications";
  const { id } = (
    await call(owner, "POST", path, { name: "Alpha", description: "Community" })
  ).json();
  await call(admin, "PATCH", `${path}/${id}`, { status: "approved" });
  const mine = (await call(owner, "GET", "/api/organizations")).json();
  assert.equal(mine.application.reviewer, undefined);
  const org = mine.organizations[0].id;
  const { token } = (await call(owner, "POST", `/api/organizations/${org}/link`)).json();
  const link = `/api/organizations/links/${token}`;
  for (const who of [member, other]) assert.equal((await call(who, "POST", link)).statusCode, 200);
  const made = (
    await call(member, "POST", "/api/tactics", { name: "Left", plan: plan(), organization: org })
  ).json();
  const tactic = `/api/tactics/${made.id}`;
  assert.equal((await call(other, "DELETE", tactic)).statusCode, 403);
  await call(owner, "DELETE", `/api/organizations/${org}/members/200`);
  assert.equal((await call(member, "POST", link)).statusCode, 404);
  assert.equal((await call(member, "GET", tactic)).statusCode, 404);
  assert.equal((await call(owner, "PATCH", tactic, { name: "Mine" })).statusCode, 403);
  assert.equal((await call(owner, "DELETE", tactic)).statusCode, 204);
  assert.equal((await call(other, "GET", tactic)).statusCode, 404);
  assert.equal((await call(owner, "GET", "/api/trash")).json()[0].name, "Left");
  assert.equal((await call(other, "GET", "/api/trash")).json().length, 0);
  assert.equal((await call(owner, "POST", `${tactic}/restore`)).statusCode, 200);
  assert.equal((await call(other, "GET", tactic)).statusCode, 200);
  const again = (await call(owner, "POST", `/api/organizations/${org}/link`)).json().token;
  assert.equal((await call(member, "POST", `/api/organizations/links/${again}`)).statusCode, 200);
});
