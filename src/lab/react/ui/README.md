# shadcn/ui components

These components are copied from the MIT-licensed official New York v4 registry
(https://ui.shadcn.com/r/styles/new-york-v4/). See third-party/SHADCN-UI-LICENSE.
TeVe adapts the imports to the individual Radix packages already used here.
Progress also forwards its value to Radix so the accessible progressbar reports
the current percentage. The utility classes are built locally with Tailwind v4;
preflight is intentionally disabled to preserve the EPG and native settings.

The canonical theme tokens live in ../shadcn.css. Keep product-specific layout
and touch target sizing in ../ux.css; do not restyle the shadcn primitives.
