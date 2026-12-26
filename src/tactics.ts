import type { Shared } from "./save";
import { note } from "./trail";

export type Vis = "private" | "clan" | "public";
export type Scope = "mine" | "clan" | "public";

export type Tactic = {
  id: string;
  map: string;
  layer: string;
  name: string;
  author: string | null;
  by: string | null;
  pic?: string | null;
  created: number;
  updated: number;
  vis: Vis;
  organization?: string | null;
  deleted?: number;
  editors: Person[];
  invited?: Person[];
};

export type Person = {
  id: string;
  name: string;
  avatar?: string | null;
  online?: boolean;
};

export type Version = { id: number; at: number; by: string | null };

async function call<T>(url: string, method = "GET", body?: object): Promise<T> {
  const what = `${method} ${url.split("?")[0]}`;
  const r = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body && JSON.stringify(body),
  }).catch((e: unknown) => {
    note(`✖ ${what} → нет ответа`);
    throw e;
  });
  if (r.status === 401) location.reload();
  if (!r.ok) {
    const e = (await r.json().catch(() => null)) as { error?: string } | null;
    note(`✖ ${what} → ${r.status}${e?.error ? ` ${e.error}` : ""}`);
    throw new Error(
      e?.error === "quota" || e?.error === "author quota" ? e.error : String(r.status),
    );
  }
  if (method !== "GET") note(`${what} → ${r.status}`);
  return (r.status === 204 ? null : await r.json()) as T;
}

export type ReportInfo = {
  map?: string;
  layer?: string;
  build?: string;
  diag?: string[];
  trail?: string[];
};
export type ReportLevel = "low" | "mid" | "high";
export const sendReport = (b: ReportInfo & { text: string; share?: string; level: ReportLevel }) =>
  call<{ id: number; key: string }>("/api/report", "POST", b);
export type TicketStatus = "open" | "work" | "done" | "nobug";
export type TicketEvent = {
  status: TicketStatus;
  name: string | null;
  reply: string | null;
  at: number;
  via: string;
};
export type TicketInfo = {
  id: number;
  status: TicketStatus;
  reply: string | null;
  at: number;
  changed: number | null;
  body: string;
  log?: TicketEvent[];
};
export const checkReports = (items: { id: number; key: string }[]) =>
  call<TicketInfo[]>("/api/reports/check", "POST", { items });
export type TicketRow = TicketInfo & {
  level: "low" | "mid" | "high";
  user: string;
  author: string | null;
  byName: string | null;
};
export type TicketFull = TicketRow & {
  pic: string | null;
  fields: { name: string; value: string }[];
};
export type Organization = { id: string; name: string; owner: string | null };
export type OrganizationInvite = { id: string; name: string; invitedBy: string };
export type Application = {
  id: number;
  name: string;
  description: string;
  status: "pending" | "approved" | "rejected";
  reply: string | null;
  applicantName?: string;
};
export const getOrganizations = () =>
  call<{
    organizations: Organization[];
    application: Application | null;
    invitations: OrganizationInvite[];
  }>("/api/organizations");
export const applyOrganization = (name: string, description: string) =>
  call<{ id: number; notified: boolean; notification: "disabled" | "sent" | "failed" }>(
    "/api/organizations/applications",
    "POST",
    {
      name,
      description,
    },
  );
export const organizationApplications = () =>
  call<Application[]>("/api/organizations/applications");
export const allOrganizations = () =>
  call<Array<Organization & { count: number; members: Person[] }>>("/api/organizations/all");
export const reviewOrganization = (id: number, status: "approved" | "rejected", reply: string) =>
  call<{ ok: boolean }>(`/api/organizations/applications/${id}`, "PATCH", { status, reply });
export const organizationMembers = (id: string) =>
  call<Person[]>(`/api/organizations/${id}/members`);
export const deleteOrganization = (id: string) => call<null>(`/api/organizations/${id}`, "DELETE");
export const organizationUsers = (id: string) => call<Person[]>(`/api/organizations/${id}/users`);
export const organizationInvitations = (id: string) =>
  call<Person[]>(`/api/organizations/${id}/invitations`);
export const cancelOrganizationInvite = (id: string, user: string) =>
  call<null>(`/api/organizations/${id}/invitations/${encodeURIComponent(user)}`, "DELETE");
export const makeOrganizationLink = (id: string) =>
  call<{ token: string }>(`/api/organizations/${id}/link`, "POST");
export const organizationLink = (token: string, join = false) =>
  call<{ name: string }>(`/api/organizations/links/${token}`, join ? "POST" : "GET");
export const changeOrganizationMember = (id: string, user: string, add: boolean) =>
  call<Person[]>(
    `/api/organizations/${id}/members/${encodeURIComponent(user)}`,
    add ? "PUT" : "DELETE",
  );
export const inviteOrganizationMember = (id: string, user: string) =>
  call<null>(`/api/organizations/${id}/invitations`, "POST", { user });
export const respondOrganizationInvite = (id: string, accept: boolean) =>
  call<null>(
    `/api/organizations/${id}/invitations`,
    accept ? "PATCH" : "DELETE",
    accept ? {} : undefined,
  );

export type Kind = "guest" | "user" | "clan" | "admin";
export type StatDay = { day: string; guests: number; users: number; clan: number; hits: number };
export type Stats = {
  unit?: "hour";
  from?: number;
  visitors?: { now: number; before: number };
  since: string | null;
  days: StatDay[];
  people: { now: number; before: number; fresh: number };
  tactics: { total: number; clan: number; private: number; public: number; fresh: number };
  users: {
    id: string;
    name: string;
    avatar: string | null;
    joined: number | null;
    last: number | null;
    kind: Kind | null;
    days: number;
    tactics: number;
  }[];
};
export type UkWork = Record<string, { value: string; done: boolean }>;
export const getUk = () => call<UkWork>("/api/uk/work");
export const saveUk = (key: string, value: string, done: boolean) =>
  call<void>("/api/uk", "POST", { key, value, done });
export const getStats = (days: number) => call<Stats>(`/api/stats?days=${days}`);
export const listTickets = (status: string, q: string) =>
  call<TicketRow[]>(`/api/reports?status=${status}&q=${encodeURIComponent(q)}`);
export const getTicket = (id: number) => call<TicketFull>(`/api/reports/${id}`);
export const moveTicket = (id: number, from: TicketStatus, action: TicketStatus, reply?: string) =>
  call<{ ok: true }>(
    `/api/reports/${id}/status`,
    "POST",
    reply ? { action, from, reply } : { action, from },
  );
export const getUsage = () => call<{ used: number; quota: number; tactics: number }>("/api/usage");

export type Invite = {
  id: string;
  name: string;
  map: string;
  layer: string;
  by: string;
  at: number;
};
export const listInvites = () => call<Invite[]>("/api/invites");
export const dismissInvite = (id: string) => call<null>(`/api/invites/${id}`, "DELETE");
export const acceptInvite = (id: string) => call<Tactic>(`/api/invites/${id}/accept`, "POST");
export const inviteUser = (id: string, user: string) =>
  call<Tactic>(`/api/tactics/${id}/invites/${user}`, "POST");
export const cancelInvite = (id: string, user: string) =>
  call<Tactic>(`/api/tactics/${id}/invites/${user}`, "DELETE");
export const makeLink = (id: string) =>
  call<{ token: string; expires: number }>(`/api/tactics/${id}/link`, "POST");
export const getLink = (token: string) => call<Omit<Invite, "at">>(`/api/links/${token}`);
export const acceptLink = (token: string) => call<Tactic>(`/api/links/${token}/accept`, "POST");

export const listTactics = (map: string, scope: Scope, organization?: string) =>
  call<Tactic[]>(
    `/api/tactics?${new URLSearchParams({ map, scope, ...(organization ? { organization } : {}) })}`,
  );
export const getTactic = (id: string) => call<Tactic & { plan: Shared }>(`/api/tactics/${id}`);
export const addTactic = (name: string, plan: Shared, vis?: Vis, organization?: string) =>
  call<Tactic>("/api/tactics", "POST", { name, plan, vis, organization });
export const editTactic = (id: string, patch: { name?: string; plan?: Shared; vis?: Vis }) =>
  call<Tactic>(`/api/tactics/${id}`, "PATCH", patch);
export const delTactic = (id: string) => call<null>(`/api/tactics/${id}`, "DELETE");
export const listUsers = () => call<Person[]>("/api/users");
export const addShare = (plan: Shared) => call<{ id: string }>("/api/share", "POST", { plan });
export const getShare = (id: string) => call<{ plan: Shared }>(`/api/share/${id}`);
export const addEditor = (id: string, user: string) =>
  call<Tactic>(`/api/tactics/${id}/editors/${user}`, "PUT");
export const delEditor = (id: string, user: string) =>
  call<Tactic>(`/api/tactics/${id}/editors/${user}`, "DELETE");
export const listTrash = (map: string) =>
  call<Tactic[]>(`/api/trash?map=${encodeURIComponent(map)}`);
export const restoreTactic = (id: string) => call<Tactic>(`/api/tactics/${id}/restore`, "POST");
export const listVersions = (id: string) => call<Version[]>(`/api/tactics/${id}/versions`);
export const restoreVersion = (id: string, vid: number) =>
  call<Tactic>(`/api/tactics/${id}/versions/${vid}/restore`, "POST");
