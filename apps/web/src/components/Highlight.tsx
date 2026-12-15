import { matchRanges } from "../utils/searchText";

/** Shows `text` with the parts that match `query` in bold. */
export function Highlight({ text, query }: { text: string; query: string }) {
  const parts = [];
  let at = 0;
  for (const [start, end] of matchRanges(text, query)) {
    parts.push(text.slice(at, start));
    // `<mark>` tells screen readers and search engines this part matched.
    // Browsers give it a yellow background, which `bg-transparent` removes.
    parts.push(
      <mark key={start} className="bg-transparent font-semibold text-fg">
        {text.slice(start, end)}
      </mark>,
    );
    at = end;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}
