export type Fault = "silent" | "again" | "denied";

const NAMES = ["loopback-network", "local-network-access"];

export async function localFault(): Promise<Fault> {
  for (const name of NAMES) {
    try {
      const { state } = await navigator.permissions.query({ name: name as PermissionName });
      return state === "granted" ? "silent" : state === "denied" ? "denied" : "again";
    } catch {
      continue;
    }
  }
  return "silent";
}
