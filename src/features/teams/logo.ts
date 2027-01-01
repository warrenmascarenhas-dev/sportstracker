export const MAX_LOGO_BYTES = 2_000_000;

/** Image type from the file's own bytes, not its name. SVG is left out because it can carry scripts. */
export function imageType(b: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  const starts = (at: number, ...bytes: number[]) => bytes.every((x, i) => b[at + i] === x);
  if (starts(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (starts(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

/** The version in the address changes with each upload, so browsers can keep the image. */
export const logoUrl = (teamId: string, version: string) => `/api/teams/${teamId}/logo?v=${version}`;
