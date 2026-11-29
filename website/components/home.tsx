import { HomeLayout } from "fumadocs-ui/layouts/home";
import type { ReactNode } from "react";

import { headerLinks, layoutOptions, Provider } from "./shared";

/** The React island of the homepage; its sections arrive rendered, as children. */
export function Home({ pathname, children }: { pathname: string; children?: ReactNode }) {
  return (
    <Provider pathname={pathname} params={{}}>
      {/* Before the layout, whose <main> holds the header too. */}
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <HomeLayout
        {...layoutOptions}
        links={headerLinks}
        className="bv-home [--fd-layout-width:75rem]"
      >
        <div id="content" tabIndex={-1} className="bv-page">
          {children}
        </div>
      </HomeLayout>
    </Provider>
  );
}
