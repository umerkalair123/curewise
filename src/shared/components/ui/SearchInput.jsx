import { Search, X } from "lucide-react";

export default function SearchInput({
  value,
  onChange,
  onClear,
  placeholder,
  label = "Search",
  onSubmit,
}) {
  return (
    <form
      className="relative"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
    >
      <label className="sr-only" htmlFor="search-input">
        {label}
      </label>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
      <input
        className="app-input pl-12 pr-12"
        id="search-input"
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        value={value}
      />
      {value ? (
        <button
          aria-label="Clear search"
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-2 text-muted hover:bg-slate-100"
          onClick={onClear}
          type="button"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </form>
  );
}
