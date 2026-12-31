# A nested component's fixed size follows the breakpoint

Date: 2026-12-31. Status: built.

## Why

On Mainline's Astro build, 16 testimonial cards on tablet and phone stayed plain frames. They are
the desktop Card, except that the nested Card content has a fixed height per device (534, 482 and
476 px). A nested component compared by its tag plus any fixed size (`bareTag`), on the grounds that
no override holds a size inside an instance, so each device's card read as another component.

## Measured in Figma (2026-12-31)

In a scratch file, with a three-mode collection and a frame per mode:

- A height variable bound on a component's own root is shown per mode by its instances, also by an
  instance nested inside another component's instances.
- A height variable bound on the nested instance inside the outer main is shown per mode inside the
  outer component's instances, and a hugging outer component follows it.

## Approaches

1. **Bind on the nested instance inside the outer main (chosen).** It is local to the outer
   component, and it is the path a picture or icon already takes: `sizeDiffs` finds the place,
   `joinsBySize` checks one value per breakpoint, `bindSizes` names the variable, and the plugin's
   `bindSize` binds whatever node the op built.
2. **Bind on the nested component's own main.** Every use of that component would follow the same
   values, also where another outer component fixes it at another size.
3. **A variant per device.** Truthful but heavy: a set the code never defined, for one number.

## Design

- `sizable` (variants.ts) no longer leaves out a nested component; only a text is not sizable.
- In a look without sizes, a nested component reads as its set alone (`childLook`).
- `sizeDiffs` compares a nested component's fixed size but does not go below it: its own layers are
  its main's.
- The variable is named after the nested component (`size/<outer>/<nested>/height`), since its
  layer's name is often its first text's.
- Limits kept: one value per breakpoint (two sizes in one breakpoint stay apart), the room for size
  variables, and a size below a slot stays each instance's own.

No plugin change: `bindSize` already runs on instance ops. A test pins that.

## Result on the 18 Mainline captures

- Astro: cards that stay frames 37 → 21 (the 16 testimonial cards join). On this site the Card
  holds its content in a slot, so each instance carries its own Card content at its own size and no
  variable is made; the join was what the size blocked.
- Next.js: unchanged.
- The 21 left are 18 pricing and 3 feature cards: other kinds of card with no props.

## Not checked

A real import in Figma.
