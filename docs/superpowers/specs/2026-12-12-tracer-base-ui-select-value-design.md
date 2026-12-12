# Name a closed Base UI Select that has a value

Status: approved by the owner (2026-12-12, "yes, go with your pick"). This is a small change.

## Why
Base UI writes `data-placeholder` only while a Select is empty, and `data-popup-open` only while it is open. A closed Select with a chosen value carries neither, so Tracer didn't recognise it. Examples are "Banana" on shadcn's Select page and the currency picker on shadcn's home page.

## Measured (2026-12-12; base-ui.com select, combobox, autocomplete and menu pages; ui.shadcn.com home, select and combobox pages)
- Every Base UI Select trigger, open or closed, is a `button` with `role="combobox"` and `aria-haspopup="listbox"`. None has `aria-autocomplete`.
- A Base UI Combobox or Autocomplete input also has `role="combobox"` and `aria-haspopup="listbox"`, plus `aria-autocomplete="list"`.
- A Radix Select trigger always has `aria-autocomplete="none"`.
- Base UI's `base-ui-…` ids are not reliable, since a site can set its own (`id="preferred-currency"`).

## Design
Base UI's Select mark becomes `:is([data-placeholder],[data-popup-open],button[aria-haspopup=listbox]):not([aria-autocomplete])`. The new arm needs a `button` (review, 2026-12-12). MUI's Select (a div) and Mantine's (an input) carry the same role and popup, and on a page where Base UI runs beside them as an extra library they would otherwise be claimed as a second Select. The row stays gated on role `combobox`. This has two side effects:
- An open Base UI Combobox input (role `combobox` plus `data-popup-open`) used to be named Select only while open. It is now always unnamed.
- An empty Radix Select trigger on a mixed page is no longer claimed by Base UI. That removes the overlap noted in the mixed-headless review.
- A Combobox whose search box sits inside its popup has a `role="combobox"` trigger button. It is named Select, because it looks and behaves like one. An example is base-ui.com's "Select country".

## Real-page check (2026-12-12, base: the #109 build; re-run after the button rule with the same counts)
| Page | Change |
|---|---|
| ui.shadcn.com/docs/components/select | all 8 triggers named (the 2 with a value were unnamed); marker "Select trigger" 5 → 6 |
| ui.shadcn.com home | the currency picker is named: marker "Select trigger" 0 → 1 |
| base-ui.com select | library Select 2 → 4, react Select 0 → 4 (the site's own selects with a value) |
| base-ui.com combobox | react Select 0 → 8 (the site's "Styling method" selects); combobox inputs stay unnamed |
| ui.shadcn.com tabs, /blocks | no change |
