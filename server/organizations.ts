import type { FastifyInstance, FastifyRequest } from "fastify";
import { clanRoster } from "./auth.ts";
import type { Db, Person } from "./db.ts";

const text = (maxLength: number) => ({ type: "string", maxLength, minLength: 1, pattern: "\\S" });
const writes = { rateLimit: { max: 10, timeWindow: "1 minute" } };
type Org = { Params: { id: string } };

async function notify(req: FastifyRequest, id: number, name: string, description: string) {
  const channel = process.env.ORGANIZATION_CHANNEL || process.env.REPORT_CHANNEL;
  const bot = process.env.DISCORD_BOT;
  if (!channel || !bot) return "disabled";
  const ids = (value: string | undefined) =>
    [
      ...new Set(
        (value ?? "")
          .split(",")
          .map((id) => id.trim())
          .filter((id) => /^\d{1,20}$/.test(id)),
      ),
    ].slice(0, 20);
  const admins = ids(process.env.DISCORD_ADMINS);
  const roles = ids(process.env.DISCORD_ADMIN);
  try {
    const response = await fetch(`https://discord.com/api/v10/channels/${channel}/messages`, {
      method: "POST",
      headers: { authorization: `Bot ${bot}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        content:
          [...admins.map((id) => `<@${id}>`), ...roles.map((id) => `<@&${id}>`)].join(" ") ||
          undefined,
        embeds: [
          {
            title: `Заявка на организацию #${id}`,
            description,
            fields: [
              { name: "Организация", value: name },
              { name: "Заявитель", value: req.user!.id },
            ],
          },
        ],
        allowed_mentions: { parse: [], users: admins, roles },
      }),
    });
    if (response.ok) return "sent";
    req.log.warn({ id, status: response.status }, "organization notification failed");
  } catch {
    req.log.warn({ id }, "organization notification failed");
  }
  return "failed";
}

export function organizationRoutes(
  app: FastifyInstance,
  db: Db,
  membershipChanged: (id: string, tactics?: { id: string }[]) => void,
  online: (id: string) => boolean,
) {
  const { orgs } = db;
  const clanMembers = clanRoster(db);
  const withPresence = (people: Person[]) =>
    people.map((person) => ({ ...person, online: online(person.id) }));
  const byOrg = { type: "object", properties: { id: { type: "string", format: "uuid" } } };
  const manages = (id: string, user: NonNullable<FastifyRequest["user"]>) => {
    const org = orgs.get(id);
    return !!org && (user.admin || org.owner === user.id);
  };
  app.delete<Org>(
    "/api/organizations/:id",
    { config: writes, schema: { params: byOrg } },
    async (req, reply) => {
      const org = orgs.get(req.params.id);
      if (!org || (!req.user!.admin && org.owner !== req.user!.id))
        return reply.code(404).send({ error: "not found" });
      const tactics = db.deleteOrganization(org.id, org.owner);
      membershipChanged(org.id, tactics);
      return reply.code(204).send();
    },
  );
  app.get<Org>("/api/organizations/:id/users", { schema: { params: byOrg } }, async (req, reply) =>
    manages(req.params.id, req.user!)
      ? withPresence(db.users())
      : reply.code(404).send({ error: "not found" }),
  );
  app.get<Org>(
    "/api/organizations/:id/invitations",
    { schema: { params: byOrg } },
    async (req, reply) =>
      manages(req.params.id, req.user!)
        ? withPresence(orgs.outgoingInvitations(req.params.id))
        : reply.code(404).send({ error: "not found" }),
  );
  app.post<Org>(
    "/api/organizations/:id/link",
    { config: writes, schema: { params: byOrg } },
    async (req, reply) =>
      manages(req.params.id, req.user!)
        ? orgs.makeLink(req.params.id)
        : reply.code(404).send({ error: "not found" }),
  );
  for (const method of ["GET", "POST"] as const) {
    app.route<Org>({
      method,
      url: "/api/organizations/links/:id",
      config: method === "POST" ? writes : undefined,
      schema: { params: byOrg },
      async handler(req, reply) {
        const org = orgs.link(req.params.id);
        if (!org) return reply.code(404).send({ error: "link expired" });
        if (method === "POST") orgs.join(org.id, req.user!.id);
        return { name: org.name };
      },
    });
  }
  app.get("/api/organizations/all", async (req, reply) => {
    if (!req.user!.admin) return reply.code(403).send({ error: "admin only" });
    return orgs
      .all(await clanMembers())
      .map((org) => ({ ...org, members: withPresence(org.members) }));
  });
  app.get("/api/organizations", async (req) => ({
    organizations: orgs.list(req.user!),
    application: orgs.mine(req.user!.id) ?? null,
    invitations: orgs.invitations(req.user!.id),
  }));

  app.post<{ Body: { name: string; description: string } }>(
    "/api/organizations/applications",
    {
      config: writes,
      schema: {
        body: {
          type: "object",
          required: ["name", "description"],
          properties: { name: text(64), description: text(1000) },
        },
      },
    },
    async (req, reply) => {
      const name = req.body.name.trim();
      const description = req.body.description.trim();
      const id = orgs.submit(req.user!.id, name, description);
      if (!id) return reply.code(409).send({ error: "application already exists" });
      const notification = await notify(req, id, name, description);
      return reply.code(201).send({ id, notified: notification === "sent", notification });
    },
  );

  app.get("/api/organizations/applications", async (req, reply) =>
    req.user!.admin ? orgs.pending() : reply.code(403).send({ error: "admin only" }),
  );

  app.patch<{ Params: { id: number }; Body: { status: "approved" | "rejected"; reply?: string } }>(
    "/api/organizations/applications/:id",
    {
      config: writes,
      schema: {
        params: { type: "object", properties: { id: { type: "integer", minimum: 1 } } },
        body: {
          type: "object",
          required: ["status"],
          properties: {
            status: { type: "string", enum: ["approved", "rejected"] },
            reply: { type: "string", maxLength: 500 },
          },
        },
      },
    },
    async (req, reply) => {
      if (!req.user!.admin) return reply.code(403).send({ error: "admin only" });
      if (!orgs.review(req.params.id, req.body.status, req.body.reply?.trim() ?? "", req.user!.id))
        return reply.code(409).send({ error: "application already reviewed" });
      return { ok: true };
    },
  );

  app.get<Org>("/api/organizations/:id/members", async (req, reply) => {
    if (req.params.id === "clan") {
      if (!req.user!.clan && !req.user!.admin) return reply.code(404).send({ error: "not found" });
      return withPresence(await clanMembers());
    }
    const org = orgs.get(req.params.id);
    if (!org || (!req.user!.admin && !orgs.isMember(org.id, req.user!.id)))
      return reply.code(404).send({ error: "not found" });
    return withPresence(orgs.members(org.id));
  });

  app.route<{ Params: { id: string } }>({
    method: ["POST", "PATCH", "DELETE"],
    url: "/api/organizations/:id/invitations",
    config: writes,
    schema: { params: { type: "object", properties: { id: { type: "string", format: "uuid" } } } },
    async handler(req, reply) {
      const org = orgs.get(req.params.id);
      if (!org || (req.method === "POST" && !manages(org.id, req.user!)))
        return reply.code(404).send({ error: "not found" });
      if (req.method === "DELETE" || req.method === "PATCH") {
        if (req.method === "PATCH") {
          if (!orgs.accept(org.id, req.user!.id))
            return reply.code(404).send({ error: "invitation not found" });
        } else {
          orgs.decline(org.id, req.user!.id);
        }
      } else {
        const { user } = (req.body ?? {}) as { user?: string };
        if (!user || !/^[0-9]{1,20}$/.test(user) || !db.hasUser(user))
          return reply.code(404).send({ error: "no such user" });
        if (user === org.owner || orgs.isMember(org.id, user))
          return reply.code(409).send({ error: "already a member" });
        if (!orgs.add(org.id, user, req.user!.id))
          return reply.code(409).send({ error: "invitation already exists" });
      }
      return reply.code(204).send();
    },
  });
  type Member = { Params: { id: string; user: string } };
  app.route<Member>({
    method: ["PUT", "DELETE"],
    url: "/api/organizations/:id/members/:user",
    config: writes,
    schema: {
      params: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          user: { type: "string", pattern: "^[0-9]{1,20}$" },
        },
      },
    },
    async handler(req, reply) {
      const org = orgs.get(req.params.id);
      if (!org || (!req.user!.admin && req.user!.id !== org.owner))
        return reply.code(404).send({ error: "not found" });
      const { user } = req.params;
      if (req.method === "PUT") {
        if (!db.hasUser(user)) return reply.code(404).send({ error: "no such user" });
        orgs.add(org.id, user, req.user!.id);
      } else {
        if (user === org.owner) return reply.code(409).send({ error: "cannot remove owner" });
        orgs.remove(org.id, user);
        membershipChanged(org.id);
      }
      return withPresence(orgs.members(org.id));
    },
  });
  app.delete<Member>(
    "/api/organizations/:id/invitations/:user",
    {
      config: writes,
      schema: {
        params: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            user: { type: "string", pattern: "^[0-9]{1,20}$" },
          },
        },
      },
    },
    async (req, reply) => {
      if (!manages(req.params.id, req.user!)) return reply.code(404).send({ error: "not found" });
      orgs.cancelInvite(req.params.id, req.params.user);
      return reply.code(204).send();
    },
  );
}
