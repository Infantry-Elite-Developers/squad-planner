import assert from "node:assert/strict";
import { test } from "node:test";
import { plan, sent, server } from "./util.ts";

test("organization applications and membership isolate tactics", async (t) => {
  process.env.DISCORD_BOT = "test-bot";
  process.env.ORGANIZATION_CHANNEL = "test-organizations";
  const { call, close, user } = await server();
  t.after(close);
  const admin = await user("777", "Admin");
  const owner = await user("100", "Owner", []);
  const member = await user("200", "Member", []);
  const outsider = await user("300", "Outsider", []);
  const applications = "/api/organizations/applications";
  const form = { name: "Alpha", description: "Squad community" };
  assert.equal((await call(null, "POST", applications, form)).statusCode, 401);
  const submitted = await call(owner, "POST", applications, form);
  assert.equal(submitted.statusCode, 201);
  assert.equal(submitted.json().notified, true);
  assert.ok(sent.at(-1)?.url.endsWith("/test-organizations/messages"));
  assert.equal((await call(owner, "POST", applications, form)).statusCode, 409);
  assert.equal((await call(owner, "GET", applications)).statusCode, 403);
  const review = applications + "/" + submitted.json().id;
  assert.equal((await call(owner, "PATCH", review, { status: "approved" })).statusCode, 403);
  assert.equal((await call(admin, "PATCH", review, { status: "approved" })).statusCode, 200);
  assert.equal((await call(admin, "PATCH", review, { status: "rejected" })).statusCode, 409);
  assert.equal((await call(owner, "POST", applications, form)).statusCode, 409);
  const org = (await call(owner, "GET", "/api/organizations")).json().organizations[0];
  const clan = (await call(admin, "GET", "/api/organizations")).json().organizations[0];
  assert.equal(clan.id, "clan");
  const path = `/api/organizations/${org.id}/members/200`;
  assert.equal((await call(outsider, "PUT", path)).statusCode, 404);
  assert.equal((await call(owner, "PUT", path)).statusCode, 200);
  const invitations = `/api/organizations/${org.id}/invitations`;
  assert.equal((await call(outsider, "PATCH", invitations, {})).statusCode, 404);
  assert.equal((await call(member, "GET", "/api/organizations")).json().invitations[0].id, org.id);
  assert.equal((await call(member, "PATCH", invitations, {})).statusCode, 204);
  assert.equal((await call(member, "GET", "/api/organizations/all")).statusCode, 403);
  assert.equal(
    (await call(admin, "GET", "/api/organizations/all"))
      .json()
      .find((item: { id: string }) => item.id === org.id).members.length,
    2,
  );
  assert.equal((await call(owner, "GET", `/api/organizations/${org.id}/users`)).statusCode, 200);
  const second = (await call(member, "POST", applications, { ...form, name: "Beta" })).json();
  assert.equal(
    (await call(admin, "PATCH", applications + "/" + second.id, { status: "rejected" })).statusCode,
    200,
  );
  const retry = (await call(member, "POST", applications, { ...form, name: "Beta" })).json();
  assert.equal(
    (await call(admin, "PATCH", applications + "/" + retry.id, { status: "approved" })).statusCode,
    200,
  );
  assert.equal((await call(member, "GET", "/api/organizations")).json().organizations.length, 2);
  const body = { name: "Internal tactic", plan: plan(), organization: org.id, vis: "public" };
  assert.equal((await call(outsider, "POST", "/api/tactics", body)).statusCode, 403);
  const saved = await call(member, "POST", "/api/tactics", body);
  assert.equal(saved.statusCode, 201);
  const tactic = "/api/tactics/" + saved.json().id;
  assert.equal(saved.json().vis, "private");
  const library = "/api/tactics?organization=" + org.id;
  assert.equal((await call(owner, "GET", library)).json().length, 1);
  assert.equal((await call(outsider, "GET", library)).statusCode, 403);
  assert.equal((await call(outsider, "GET", tactic)).statusCode, 404);
  assert.equal((await call(member, "GET", "/api/tactics?scope=public")).json().length, 0);
  assert.equal((await call(member, "PATCH", tactic, { vis: "public" })).statusCode, 403);
  assert.equal((await call(member, "POST", tactic + "/link")).statusCode, 403);
  assert.equal((await call(member, "PUT", tactic + "/editors/300")).statusCode, 403);
  assert.equal((await call(owner, "DELETE", path)).statusCode, 200);
  assert.equal((await call(member, "GET", tactic)).statusCode, 404);
  assert.equal((await call(member, "PATCH", tactic, { name: "Changed" })).statusCode, 404);
  const linkPath = `/api/organizations/${org.id}/link`;
  assert.equal((await call(outsider, "POST", linkPath)).statusCode, 404);
  const { token } = (await call(owner, "POST", linkPath)).json();
  const link = "/api/organizations/links/" + token;
  assert.equal((await call(outsider, "GET", link)).json().name, "Alpha");
  assert.equal((await call(outsider, "POST", link)).statusCode, 200);
  assert.equal((await call(outsider, "GET", tactic)).statusCode, 200);
  await call(owner, "POST", linkPath);
  assert.equal((await call(outsider, "GET", link)).statusCode, 404);
  const orgPath = `/api/organizations/${org.id}`;
  assert.equal((await call(outsider, "DELETE", orgPath)).statusCode, 404);
  const activeLink =
    "/api/organizations/links/" + (await call(owner, "POST", linkPath)).json().token;
  assert.equal((await call(owner, "DELETE", orgPath)).statusCode, 204);
  assert.equal((await call(outsider, "GET", tactic)).statusCode, 404);
  assert.equal((await call(outsider, "GET", activeLink)).statusCode, 404);
  assert.equal((await call(owner, "POST", applications, form)).statusCode, 201);
  const beta = (await call(member, "GET", "/api/organizations")).json().organizations[0];
  assert.equal(
    (await call(member, "POST", `/api/organizations/${beta.id}/invitations`, { user: "100" }))
      .statusCode,
    204,
  );
  assert.equal(
    (await call(member, "GET", `/api/organizations/${beta.id}/invitations`)).json().length,
    1,
  );
  assert.equal(
    (await call(outsider, "GET", `/api/organizations/${beta.id}/invitations`)).statusCode,
    404,
  );
  assert.equal(
    (await call(member, "DELETE", `/api/organizations/${beta.id}/invitations/100`)).statusCode,
    204,
  );
  assert.equal((await call(owner, "GET", "/api/organizations")).json().invitations.length, 0);
  assert.equal(
    (await call(member, "POST", `/api/organizations/${beta.id}/invitations`, { user: "100" }))
      .statusCode,
    204,
  );
  assert.equal((await call(admin, "DELETE", `/api/organizations/${beta.id}`)).statusCode, 204);
  assert.equal((await call(owner, "GET", "/api/organizations")).json().invitations.length, 0);
});
