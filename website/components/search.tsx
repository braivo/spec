import { useStaticSearch } from "fumadocs-core/search/client";
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
  type SharedProps,
} from "fumadocs-ui/components/dialog/search";
import { useRef } from "react";

/** Searches in the browser, over the index `pages/search.json.ts` emits. */
export default function Search(props: SharedProps) {
  const search = useStaticSearch({ from: "/search.json" });
  // The dialog has no Radix trigger to return focus to, so remember what had it.
  const opener = useRef<HTMLElement>(null);
  // Returning there on a chosen result too would scroll away from its target.
  const chosen = useRef(false);
  return (
    <SearchDialog {...search} {...props} onSelect={() => (chosen.current = true)}>
      <SearchDialogOverlay />
      <SearchDialogContent
        onOpenAutoFocus={() => {
          opener.current = document.activeElement as HTMLElement | null;
          chosen.current = false;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!chosen.current) opener.current?.focus();
        }}
      >
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
      </SearchDialogContent>
    </SearchDialog>
  );
}
