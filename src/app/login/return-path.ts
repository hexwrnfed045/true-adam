import { applicationDirections } from "../application-directions";

const prefix = "/apply?";
const localEventId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const modelContactPath = /^\/models\/[a-z0-9]+(?:-[a-z0-9]+)*\/contact$/;
const programPath = /^\/(?:castings|shows|shoots|events\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/report)?)$/;

export function isProgramReturnPath(value: string | undefined): boolean {
  return typeof value === "string" && value.trim() === value && programPath.test(value);
}

export function applicationReturnPath(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 240) return;
  if (value === "/apply" || value === "/feed" || isProgramReturnPath(value)) return value;
  if (value.trim() === value && modelContactPath.test(value)) return value;
  if (!value.startsWith(prefix)) return;

  const params = new URLSearchParams(value.slice(prefix.length));
  const event = params.get("event");
  const mode = params.get("mode");
  const direction = applicationDirections.find(({ id }) => id === params.get("direction"));
  const validMode = mode === "viewer" || mode === "model";

  if (event && localEventId.test(event) && (params.size === 1 || (params.size === 2 && validMode))) {
    const query = new URLSearchParams({ event });
    if (validMode) query.set("mode", mode);
    return prefix + query.toString();
  }
  if (direction && params.size === 1) {
    return prefix + new URLSearchParams({ direction: direction.id }).toString();
  }
}
