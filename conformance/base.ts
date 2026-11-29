/** The smallest package, which the generated cases vary. */

export const manifest = (members: Record<string, unknown> = {}) => ({
  formatVersion: "0.1",
  id: "6f1c2a9e-4b7d-4c3a-8e15-9a2b0c4d5e6f",
  title: "Conformance",
  language: "en",
  ...members,
});

export const content = (members: Record<string, unknown> = {}) => ({
  materials: [{ id: "m", body: { text: "A material." } }],
  activities: [],
  ...members,
});

/** Content whose one material has these attachments. */
export const attaching = (...attachments: unknown[]) =>
  content({ materials: [{ id: "m", body: { text: "A material." }, attachments }] });

export const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
