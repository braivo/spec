import type { APIRoute, GetStaticPaths } from "astro";

// `schemas/<version>/<name>.json`, byte for byte; none while there are no schemas.
const schemas = import.meta.glob<string>("/schemas/*/*.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

export const getStaticPaths = (() =>
  Object.entries(schemas).map(([path, body]) => {
    const [version, file] = path.split("/").slice(-2) as [string, string];
    return { params: { version, name: file.slice(0, -".json".length) }, props: { body } };
  })) satisfies GetStaticPaths;

export const GET: APIRoute<{ body: string }> = ({ props }) =>
  new Response(props.body, { headers: { "Content-Type": "application/json" } });
