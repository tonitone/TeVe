export const frontendVariants = [
  { id: 'bootstrap', label: 'Bootstrap · Standard', href: '/bootstrap/' },
  { id: 'ux-01', label: 'UX 01', href: '/lab/react/?theme=ux-01' },
  { id: 'react', label: 'React · Material UI', href: '/lab/react/' },
];

export function getFrontend(id) {
  return frontendVariants.find(variant => variant.id === id);
}
