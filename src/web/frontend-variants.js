export const rasterThemes = [
  ['papier', 'Papier'],
  ['kalk', 'Kalk'],
  ['fuchsia', 'Fuchsia'],
  ['eis', 'Eis'],
  ['nacht', 'Nacht'],
];

export const frontendVariants = [
  { id: 'bootstrap', label: 'Bootstrap · Standard', href: '/bootstrap/' },
  { id: 'ux-01', label: 'UX 01', href: '/lab/react/?theme=ux-01' },
  { id: 'react', label: 'React · Material UI', href: '/lab/react/' },
  ...rasterThemes.map(([id, name]) => ({ id, label: 'Raster · ' + name, href: '/raster/?theme=' + id })),
];

export function getFrontend(id) {
  return frontendVariants.find(variant => variant.id === id);
}

export function getRasterTheme() {
  const id = new URLSearchParams(location.search).get('theme');
  return rasterThemes.some(([theme]) => theme === id) ? id : 'papier';
}
