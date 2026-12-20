// Register installed themes here. The settings picker is enabled only with multiple themes.
export const frontendVariants = [
  { id: 'ux-01', label: 'Flow', href: '/lab/react/?theme=ux-01' },
];
export const defaultFrontend = frontendVariants[0];

export function getFrontend(id) {
  return frontendVariants.find(variant => variant.id === id);
}
