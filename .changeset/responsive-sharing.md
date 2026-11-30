---
"@repo/figma-mapper": minor
"@repo/design-plugin": patch
---

The Responsive frame now shares a layer between breakpoints where it differs only in size, padding or gaps, which follow `layout/…` variables in the Breakpoint collection, or in a layout guess that changes nothing visible. A row that becomes a column is one wrapping row, and a layer that moves gets a small frame whose padding places it. On the reference page the frame went from 2,876 layers to about 1,000.
