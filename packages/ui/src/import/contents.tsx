import { useId } from "react";
import { Checkbox, Label, RadioGroup, RadioGroupItem } from "../index";
import type { ContentsSummary, Placement, ReviewContents, ThemeChoice } from "./import-flow";

/** The user's ticks, one per device, one per extra and one per language, and where the frames go. */
export type ContentsChoice = {
  devices: boolean[];
  extras: boolean[];
  placement: Placement;
  themes: ThemeChoice;
  languages: boolean[];
  /** A site's pages, a tick each; empty for one page. */
  pages: boolean[];
};

/** A bordered list of rows, the same as the Chrome popup's lists. */
const GROUP =
  "divide-y divide-figma-border overflow-hidden rounded-md border border-figma-border bg-figma-bg-secondary";

/** One row of a list: the label on the left, its tick on the right, as in the Chrome popup. */
function TickRow({
  label,
  note,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  /** Muted text before the tick, such as "This page". */
  note?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={`flex min-h-8 items-center gap-2 px-2 py-1 ${disabled ? "" : "cursor-pointer"}`}
    >
      <span className={`min-w-0 flex-1 truncate ${disabled ? "text-figma-text-secondary" : ""}`}>
        {label}
      </span>
      {note && <span className="shrink-0 text-figma-text-secondary">{note}</span>}
      <Checkbox
        id={id}
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => onChange(v === true)}
      />
    </label>
  );
}

function PlacementRow({ value, label }: { value: Placement; label: string }) {
  const id = useId();
  return (
    <div className="flex h-6 items-center gap-2">
      <RadioGroupItem id={id} value={value} />
      <Label htmlFor={id}>{label}</Label>
    </div>
  );
}

/** A device's name and width; a capture with no device data is named by its width alone. */
const deviceLabel = ({ name, width }: { name: string; width: number }) =>
  name === String(width) ? name : `${name} ${width}`;

/** A breakpoint's name and width; a name that already holds its width (`min 576`) stands alone. */
const breakpointLabel = ({ breakpoint, width }: { breakpoint: string; width: number }) =>
  breakpoint === `min ${width}` ? breakpoint : `${breakpoint} ${width}`;

/** "What's in this file": a device set's captures to tick, what they make, and where it goes. */
export function ContentsSection({
  contents,
  choice,
  summary,
  onChange,
}: {
  contents: ReviewContents;
  choice: ContentsChoice;
  summary: ContentsSummary;
  onChange: (choice: ContentsChoice) => void;
}) {
  const placementLabel = useId();
  const tick = (list: boolean[], at: number, value: boolean) =>
    list.map((on, i) => (i === at ? value : on));
  return (
    <div className="flex flex-col gap-1">
      <p className="flex h-6 items-center font-semibold text-figma-text-secondary">
        What's in this file
      </p>
      {contents.pages && contents.pages.length > 1 && (
        <fieldset aria-label="Pages" className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
          <p className="flex h-6 items-center text-figma-text-secondary">Pages</p>
          <div className={GROUP}>
            {contents.pages.map((page, i) => (
              <TickRow
                key={page.path}
                label={page.name === page.path ? page.path : `${page.name} ${page.path}`}
                checked={choice.pages[i] ?? true}
                onChange={(on) => onChange({ ...choice, pages: tick(choice.pages, i, on) })}
              />
            ))}
          </div>
          {!choice.pages.some(Boolean) && (
            <p id="pages-hint" className="text-figma-text-danger">
              Tick at least one page.
            </p>
          )}
        </fieldset>
      )}
      {contents.devices.length > 0 && (
        <fieldset aria-label="Devices" className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
          <p className="flex h-6 items-center text-figma-text-secondary">Devices</p>
          <div className={GROUP}>
            {contents.devices.map((device, i) => (
              <TickRow
                // biome-ignore lint/suspicious/noArrayIndexKey: two devices can share a name and width
                key={`d${i}`}
                label={deviceLabel(device)}
                checked={choice.devices[i] ?? true}
                onChange={(on) => onChange({ ...choice, devices: tick(choice.devices, i, on) })}
              />
            ))}
          </div>
        </fieldset>
      )}
      {contents.extras.length > 0 && (
        <fieldset aria-label="Breakpoints" className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
          <p className="flex h-6 items-center text-figma-text-secondary">Breakpoints</p>
          <div className={GROUP}>
            {contents.extras.map((extra, i) => (
              <TickRow
                // biome-ignore lint/suspicious/noArrayIndexKey: two extras can share a breakpoint
                key={`e${i}`}
                label={breakpointLabel(extra)}
                checked={choice.extras[i] ?? true}
                onChange={(on) => onChange({ ...choice, extras: tick(choice.extras, i, on) })}
              />
            ))}
          </div>
          <p className="text-figma-text-secondary">
            Breakpoint captures make no frames. They give the Breakpoint values.
          </p>
        </fieldset>
      )}
      {(contents.themes.light || contents.themes.dark) && (
        <fieldset aria-label="Themes" className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
          <p className="flex h-6 items-center text-figma-text-secondary">Themes</p>
          <div className={GROUP}>
            {contents.themes.light && (
              <TickRow
                label="Light"
                checked={choice.themes.light}
                onChange={(on) => onChange({ ...choice, themes: { ...choice.themes, light: on } })}
              />
            )}
            {contents.themes.dark && (
              <TickRow
                label="Dark"
                checked={choice.themes.dark}
                onChange={(on) => onChange({ ...choice, themes: { ...choice.themes, dark: on } })}
              />
            )}
          </div>
          {!choice.themes.light && !choice.themes.dark && (
            <p id="themes-hint" className="text-figma-text-danger">
              Tick Light, Dark or both.
            </p>
          )}
        </fieldset>
      )}
      {contents.languages.length > 1 && (
        <fieldset aria-label="Languages" className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
          <p className="flex h-6 items-center text-figma-text-secondary">Languages</p>
          <div className={GROUP}>
            {contents.languages.map((language, i) => (
              <TickRow
                key={language.code}
                label={language.name}
                note={language.current ? "This page" : undefined}
                // The page's own language makes the frames, so it is always imported.
                checked={language.current || (choice.languages[i] ?? true)}
                disabled={language.current}
                onChange={(on) => onChange({ ...choice, languages: tick(choice.languages, i, on) })}
              />
            ))}
          </div>
        </fieldset>
      )}
      {(summary.collections || summary.components) && (
        <div className="flex flex-col gap-1 rounded-md bg-figma-bg-secondary p-2">
          {summary.collections && <p>{summary.collections}</p>}
          {summary.components && <p>{summary.components}</p>}
        </div>
      )}
      {summary.overLimit.map((line) => (
        <p key={line} className="text-figma-text-danger">
          {line}
        </p>
      ))}
      {contents.devices.length > 0 && (
        <p id={placementLabel} className="flex h-6 items-center text-figma-text-secondary">
          Where it goes
        </p>
      )}
      {contents.devices.length > 0 && (
        <RadioGroup
          aria-labelledby={placementLabel}
          value={choice.placement}
          onValueChange={(value) =>
            onChange({
              ...choice,
              placement:
                value === "current-page" || value === "new-page" ? value : "file-structure",
            })
          }
        >
          <PlacementRow value="file-structure" label="File structure" />
          <PlacementRow value="new-page" label="New page" />
          <PlacementRow value="current-page" label="Current page" />
        </RadioGroup>
      )}
    </div>
  );
}
