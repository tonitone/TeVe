export const frontendVariants = [
  { id: 'bootstrap', label: 'Bootstrap · Standard', href: '/bootstrap/' },
  { id: 'ux-01', label: 'Kompakt', href: '/lab/react/?theme=ux-01' },
  { id: 'shadcn', label: 'shadcn', href: '/lab/react/?theme=shadcn' },
  { id: 'react', label: 'React · Material UI', href: '/lab/react/' },
];

export function getFrontend(id) {
  return frontendVariants.find(variant => variant.id === id);
}
