import { type SerializedPageTree, useFumadocsLoader } from "fumadocs-core/source/client";
import type { TOCItemType } from "fumadocs-core/toc";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import type { ReactNode } from "react";

import { SPEC_PATH } from "../lib/site";
import { layoutOptions, Provider } from "./shared";

export interface DocsProps {
  pathname: string;
  params: Record<string, string | undefined>;
  tree: SerializedPageTree;
  title: string | undefined;
  description?: string | undefined;
  toc: TOCItemType[];
  children?: ReactNode;
}

/** The React island of a page; its content arrives rendered, as children. */
export function Docs({ pathname, params, tree, title, description, toc, children }: DocsProps) {
  const data = useFumadocsLoader({ tree });
  return (
    <Provider pathname={pathname} params={params}>
      <DocsLayout {...layoutOptions} tree={data.tree}>
        <DocsPage toc={toc}>
          {/* Below `md` the sidebar opens only with scripts. */}
          <noscript>
            <a className="text-fd-primary underline underline-offset-4 md:hidden" href={SPEC_PATH}>
              Specification contents
            </a>
          </noscript>
          <DocsTitle>{title}</DocsTitle>
          <DocsDescription>{description}</DocsDescription>
          <DocsBody>{children}</DocsBody>
        </DocsPage>
      </DocsLayout>
    </Provider>
  );
}
