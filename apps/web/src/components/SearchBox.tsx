import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import { Form, useFetcher, useLocation, useNavigate } from "react-router";
import searchIconUrl from "../assets/search.svg";
import type { searchLoader } from "../pages/SearchPage";
import { cn } from "../utils/cn";
import { Highlight } from "./Highlight";
import { Icon } from "./Icon";

/** How many tabs the suggestions show. The results page shows all. */
const SUGGESTION_COUNT = 5;

/**
 * How long typing must pause before suggestions load. Local search is
 * instant, but the server search in Phase 2 shouldn't run on every key.
 */
const SUGGEST_DELAY_MS = 150;

/** The URL of the results page for a query. */
function searchUrl(query: string) {
  return `/search?${new URLSearchParams({ q: query })}`;
}

/**
 * The header's search box. Typing shows suggestions; Enter goes to the
 * results page, `/search?q=...`.
 *
 * On narrow screens there's no room for the box, so a search button shows
 * instead. It opens the box over the header.
 */
export function SearchBox() {
  const location = useLocation();
  // On the results page, the box shows the search. Elsewhere it's empty.
  const query =
    location.pathname === "/search"
      ? (new URLSearchParams(location.search).get("q") ?? "")
      : "";
  // Only used on narrow screens.
  const [isOpen, setIsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function open() {
    // flushSync shows the box right away, so it can take focus. A hidden
    // input can't.
    flushSync(() => setIsOpen(true));
    inputRef.current?.focus();
  }

  return (
    // One element, so the header's grid sees one middle column.
    <div className="flex justify-center">
      <button
        type="button"
        aria-label="Search"
        onClick={open}
        className={cn(
          "flex rounded-md p-2 text-muted sm:hidden",
          "transition-colors hover:bg-hover hover:text-fg",
        )}
      >
        <Icon src={searchIconUrl} className="size-5" />
      </button>

      {/*
        `key` gives the form fresh state on every page and for every search:
        the text, the suggestions, and the highlighted one all start over.
      */}
      <SearchForm
        key={`${location.pathname}?${query}`}
        query={query}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        inputRef={inputRef}
      />
    </div>
  );
}

type SearchFormProps = {
  /** The search in the URL, shown in the box at first. */
  query: string;
  /** Whether the box is open on a narrow screen. */
  isOpen: boolean;
  /** Closes the box on a narrow screen. */
  onClose: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
};

/**
 * The search box with its suggestions. It follows the WAI-ARIA combobox
 * pattern, so screen readers know about the list and the highlighted
 * suggestion: https://www.w3.org/WAI/ARIA/apg/patterns/combobox/
 *
 * Focus stays in the input the whole time. The arrow keys only move the
 * highlight, and `aria-activedescendant` tells screen readers which
 * suggestion it's on.
 */
function SearchForm({ query, isOpen, onClose, inputRef }: SearchFormProps) {
  const [text, setText] = useState(query);
  const [isListOpen, setIsListOpen] = useState(false);
  /** The highlighted suggestion, or -1 for none. */
  const [activeIndex, setActiveIndex] = useState(-1);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const navigate = useNavigate();
  // Unique ids, so the input can point at the list and its options.
  const listId = useId();

  // A fetcher runs a route's loader without going to that route: here the
  // results page's loader, so suggestions use the same search. If a new
  // load starts before the last one ends, the last one is dropped, so slow
  // results for an old query never replace newer ones.
  const fetcher = useFetcher<typeof searchLoader>();

  // Stop a pending load when the form goes away.
  useEffect(() => () => clearTimeout(timerRef.current), []);

  // Until new results arrive, the last ones stay, so the list doesn't
  // flicker while typing. They're highlighted with their own query.
  const results = text.trim() === "" ? undefined : fetcher.data;
  const suggestions = results?.tabs.slice(0, SUGGESTION_COUNT) ?? [];
  // The suggestions, then "See all results".
  const optionCount = suggestions.length > 0 ? suggestions.length + 1 : 0;
  const showList = isListOpen && optionCount > 0;
  const showNoMatches = isListOpen && results?.tabs.length === 0;
  const optionId = (index: number) => `${listId}-${index}`;

  function changeText(value: string) {
    setText(value);
    setActiveIndex(-1);
    setIsListOpen(true);
    clearTimeout(timerRef.current);
    if (value.trim() !== "") {
      timerRef.current = setTimeout(
        () => void fetcher.load(searchUrl(value)),
        SUGGEST_DELAY_MS,
      );
    }
  }

  /** Opens a suggested tab, or the results page for the last option. */
  function choose(index: number) {
    const tab = suggestions[index];
    void navigate(tab ? `/tab/${tab.id}` : searchUrl(text));
    setIsListOpen(false);
    onClose();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        if (optionCount === 0) return;
        // Stops the cursor jumping to the start or end of the text.
        event.preventDefault();
        setIsListOpen(true);
        // Wraps around at both ends. From nothing highlighted (-1), Down
        // goes to the first option and Up to the last.
        const last = optionCount - 1;
        setActiveIndex((index) =>
          event.key === "ArrowDown"
            ? index >= last
              ? 0
              : index + 1
            : index <= 0
              ? last
              : index - 1,
        );
        break;
      }
      case "Enter":
        // With nothing highlighted, the form sends the search as usual.
        if (showList && activeIndex >= 0) {
          event.preventDefault();
          choose(activeIndex);
        }
        break;
      case "Escape":
        // The first Escape closes the list. With the list closed, Escape
        // reaches the form, which closes the box on narrow screens.
        if (showList || showNoMatches) {
          // Also stops the browser clearing a search input on Escape.
          event.preventDefault();
          event.stopPropagation();
          setIsListOpen(false);
          setActiveIndex(-1);
        }
        break;
    }
  }

  return (
    // A GET form puts its fields in the URL, like a link: this one goes to
    // `/search?q=...`. React Router's `Form` does it without a page reload.
    <Form
      method="get"
      action="/search"
      role="search"
      onSubmit={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      className={cn(
        "items-center gap-2 sm:flex sm:w-72 md:w-96",
        // Open on a narrow screen: covers the whole header.
        isOpen ? "absolute inset-0 z-10 flex bg-surface px-4" : "hidden",
        "sm:static sm:bg-transparent sm:px-0",
      )}
    >
      <div className="relative flex-1">
        <Icon
          src={searchIconUrl}
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted"
        />
        <input
          ref={inputRef}
          type="search"
          name="q"
          value={text}
          onChange={(event) => changeText(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsListOpen(true)}
          onBlur={() => setIsListOpen(false)}
          role="combobox"
          aria-label="Search tabs"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={
            showList && activeIndex >= 0 ? optionId(activeIndex) : undefined
          }
          // The browser's own suggestions would cover ours.
          autoComplete="off"
          placeholder="Search tabs"
          className={cn(
            "w-full rounded-md border border-border bg-page",
            "py-1.5 pr-3 pl-8 text-sm placeholder:text-muted",
            "transition-colors hover:border-muted hover:bg-hover",
          )}
        />

        {showList && results && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Suggestions"
            // Clicking an option would move focus out of the input, which
            // closes the list before the click lands. This keeps the focus.
            onMouseDown={(event) => event.preventDefault()}
            className={DROPDOWN_CLASS}
          >
            {suggestions.map((tab, index) => (
              <li
                key={tab.id}
                id={optionId(index)}
                role="option"
                aria-selected={index === activeIndex}
                onClick={() => choose(index)}
                onMouseMove={() => setActiveIndex(index)}
                className={optionClass(index === activeIndex)}
              >
                <span className="truncate text-fg">
                  <Highlight text={tab.title} query={results.query} />
                </span>
                <span className="truncate text-xs text-muted">
                  {tab.artist ? (
                    <Highlight text={tab.artist} query={results.query} />
                  ) : (
                    "Unknown artist"
                  )}
                </span>
              </li>
            ))}
            <li
              id={optionId(suggestions.length)}
              role="option"
              aria-selected={activeIndex === suggestions.length}
              onClick={() => choose(suggestions.length)}
              onMouseMove={() => setActiveIndex(suggestions.length)}
              className={cn(
                optionClass(activeIndex === suggestions.length),
                "border-t border-border text-accent",
              )}
            >
              See all results ({results.tabs.length})
            </li>
          </ul>
        )}
        {showNoMatches && (
          <p className={cn(DROPDOWN_CLASS, "px-3 py-2 text-muted")}>
            No tabs match.
          </p>
        )}
      </div>
      {isOpen && (
        <button
          type="button"
          onClick={onClose}
          className={cn(
            "rounded-md px-2 py-1 text-sm text-muted sm:hidden",
            "transition-colors hover:bg-hover hover:text-fg",
          )}
        >
          Cancel
        </button>
      )}
    </Form>
  );
}

/** The panel under the input. */
const DROPDOWN_CLASS = cn(
  "absolute top-full right-0 left-0 z-20 mt-1 overflow-hidden",
  "rounded-md border border-border bg-surface text-sm shadow-lg",
);

function optionClass(isActive: boolean) {
  return cn("flex cursor-pointer flex-col px-3 py-2", isActive && "bg-hover");
}
