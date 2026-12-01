import { probeComponents } from "@repo/component-probe";

(globalThis as unknown as { __tracerProbe: unknown }).__tracerProbe = probeComponents;
