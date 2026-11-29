/** The path rules, PKG-5 to PKG-7. Paths are strings of one character per byte. */

const SEGMENT = /^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9_-])?$/;
const DEVICE = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/;

const MAX_BYTES = 200;
const MAX_SEGMENTS = 8;

export interface PathFault {
  id: "PKG-5" | "PKG-6" | "PKG-7";
  message: string;
}

export function segmentFaults(segment: string): PathFault[] {
  const faults: PathFault[] = [];
  if (!SEGMENT.test(segment)) {
    faults.push({
      id: "PKG-5",
      message:
        "a name must be 1 to 64 of a-z, 0-9, '.', '_', '-', starting with a letter or digit and not ending with '.'",
    });
  }
  if (DEVICE.test(segment.split(".", 1)[0]!)) {
    faults.push({ id: "PKG-6", message: "a name must not be a Windows device name" });
  }
  return faults;
}

/** Whether the path is within the lengths of PKG-7. */
export function withinPathLimits(path: string): boolean {
  if (path.length > MAX_BYTES) return false;
  let segments = 1;
  for (let at = path.indexOf("/"); at >= 0; at = path.indexOf("/", at + 1)) segments++;
  return segments <= MAX_SEGMENTS;
}

export const tooLong: PathFault = {
  id: "PKG-7",
  message: `a path must not exceed ${MAX_BYTES} bytes or ${MAX_SEGMENTS} segments`,
};

export function pathFaults(path: string): PathFault[] {
  // A path beyond PKG-7 may have thousands of segments: one fault per rule is enough.
  const faults = new Map<string, PathFault>();
  for (const segment of path.split("/")) {
    for (const fault of segmentFaults(segment)) faults.set(fault.id, fault);
  }
  if (!withinPathLimits(path)) faults.set(tooLong.id, tooLong);
  return [...faults.values()];
}

/**
 * The directories that hold `path`, outermost first, as far as PKG-7 allows a
 * path to go: this bounds the work a hostile name can cause.
 */
export function parents(path: string): string[] {
  const result: string[] = [];
  for (
    let at = path.indexOf("/");
    at >= 0 && at <= MAX_BYTES && result.length < MAX_SEGMENTS;
    at = path.indexOf("/", at + 1)
  ) {
    result.push(path.slice(0, at));
  }
  return result;
}
