import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { RootProvider } from "fumadocs-ui/provider/astro";
import type { ComponentProps } from "react";

import { EXAMPLES_PATH, REPO, SPEC_PATH } from "../lib/site";
import { Brand } from "./mark";
// Imported eagerly: a lazy import that fails takes down the whole island.
import Search from "./search";

/** The navigation that all pages have in common. */
export const layoutOptions: BaseLayoutProps = { nav: { title: <Brand /> }, githubUrl: REPO };

/** Header links of the homepage and 404, which have no sidebar to repeat them. */
export const headerLinks: NonNullable<BaseLayoutProps["links"]> = [
  { text: "Specification", url: SPEC_PATH },
  { text: "Examples", url: EXAMPLES_PATH },
];

export function Provider(props: Omit<ComponentProps<typeof RootProvider>, "search" | "theme">) {
  return (
    <RootProvider
      {...props}
      search={{ SearchDialog: Search }}
      // A single-letter shortcut cannot be turned off by the user (WCAG 2.1.4).
      theme={{ hotKey: false }}
    />
  );
}
