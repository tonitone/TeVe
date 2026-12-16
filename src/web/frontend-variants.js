export const frontendVariants = [
  { id: 'bootstrap', label: 'Bootstrap · Standard', href: '/bootstrap/' },
  { id: 'react', label: 'React · Material UI', href: '/lab/react/' },
];

export function getFrontend(id) {
  return frontendVariants.find(variant => variant.id === id);
}
