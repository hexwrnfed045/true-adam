import { applicationDirections } from "../application-directions";

const prefix = "/apply?";
const localEventId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function applicationReturnPath(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 240 || !value.startsWith(prefix)) return;
  const params = [...new URLSearchParams(value.slice(prefix.length))];
  if (params.length !== 1) return;
  const [key, target] = params[0];
  if (
    (key === "event" && target.trim() === target && localEventId.test(target)) ||
    (key === "direction" && applicationDirections.some(({ id }) => id === target))
  ) {
    return prefix + new URLSearchParams([[key, target]]).toString();
  }
}
