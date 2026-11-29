import { buttonVariants } from "fumadocs-ui/components/ui/button";
import { HomeLayout } from "fumadocs-ui/layouts/home";

import { SPEC_PATH } from "../lib/site";
import { headerLinks, layoutOptions, Provider } from "./shared";

/** The React island of the 404 page. */
export function NotFound() {
  const button = buttonVariants({ variant: "secondary", className: "px-4" });
  return (
    // The page is served at whatever path was missing, which the build cannot know.
    <Provider pathname="/404" params={{}}>
      <HomeLayout {...layoutOptions} links={headerLinks}>
        <div className="m-auto px-4 py-16 text-center">
          <h1 className="text-2xl font-semibold">Page not found</h1>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a className={button} href="/">
              Home
            </a>
            <a className={button} href={SPEC_PATH}>
              Specification
            </a>
          </div>
        </div>
      </HomeLayout>
    </Provider>
  );
}
