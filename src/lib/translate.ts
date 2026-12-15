// A small lookup over a flat object of strings, for client components that are
// handed a group of ui_string values. A missing key reads as empty, never as the key.

export type Translate = (key: string, values?: Record<string, string | number>) => string;

export function makeTranslate(copy: Record<string, string>): Translate {
  return (key, values) => {
    const text = copy[key] ?? "";
    return values ? text.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole)) : text;
  };
}
