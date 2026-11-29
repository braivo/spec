import type { APIRoute } from "astro";
import { createFromSource } from "fumadocs-core/search/server";

import { source } from "../lib/source";

const server = createFromSource(source);

/** The search index, built once and queried in the browser. */
export const GET: APIRoute = () => server.staticGET();
