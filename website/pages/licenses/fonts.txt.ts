import type { APIRoute } from "astro";

import sans from "../../../node_modules/@fontsource-variable/geist/LICENSE?raw";
import mono from "../../../node_modules/@fontsource-variable/geist-mono/LICENSE?raw";

/** The notices of the fonts the site serves, which their license (OFL) requires. */
export const GET: APIRoute = () => new Response(`${sans}\n\n${mono}`);
