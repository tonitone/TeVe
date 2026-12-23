# shadcn/ui components

These components are copied from the MIT-licensed official New York v4 registry
(https://ui.shadcn.com/r/styles/new-york-v4/). See third-party/SHADCN-UI-LICENSE.
TeVe adapts only the imports (individual Radix packages instead of `radix-ui`, `./utils`
instead of `cn`). Animations come from `tw-animate-css`, as in a default shadcn setup.
Progress also forwards its value to Radix so the accessible progressbar reports
the current percentage. The utility classes are built locally with Tailwind v4, including
preflight; `../shadcn.css` restores the two text defaults the EPG timeline relies on.

The canonical theme tokens live in `../shadcn.css`. Keep TV-specific layout in
`../app.css`; do not restyle the shadcn primitives.
