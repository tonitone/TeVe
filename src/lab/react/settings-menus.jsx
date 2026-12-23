import { useState } from 'react';
import { PersonStanding, Settings } from 'lucide-react';
import { Button } from './ui/button';
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { defaults, loadOptions, saveAccessibility, sizes } from '../../web/accessibility.js';
import { defaultFrontend, frontendVariants, getFrontend } from '../../web/frontend-variants.js';
import { savePreferences } from '../../web/preferences.js';

export const accents = {
  default: ['Default', 'var(--foreground)'],
  orange: ['Orange', '#ff985e'],
  green: ['Neongrün', '#b7f54b'],
  blue: ['Elektroblau', '#91c2ff'],
  violet: ['Violett', '#d7afff'],
  rose: ['Rosa', '#ffb1d2'],
  teal: ['Türkis', '#8be1d6'],
};
const modes = { light: 'Hell', dark: 'Dunkel', system: 'System' };
const contrastLevels = { standard: 'Standard', high: 'Hoch (AAA-Ziel)', max: 'Maximal (10:1-Ziel)' };

// Settings stay open while choosing, so several options can be changed at once.
const stayOpen = event => event.preventDefault();

function Menu({ label, icon: Icon, children, onOpen }) {
  return (
    <DropdownMenu onOpenChange={open => open && onOpen?.()}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="ux-menu-trigger" aria-label={label} title={label}>
          <Icon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={8} className="w-56 max-w-[calc(100vw-1rem)]">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Choices({ title, value, options, onChange, swatches = false }) {
  return (
    <>
      <DropdownMenuLabel>{title}</DropdownMenuLabel>
      <DropdownMenuRadioGroup aria-label={title} value={String(value)} onValueChange={onChange}>
        {(Array.isArray(options) ? options : Object.entries(options)).map(([key, option]) => (
          <DropdownMenuRadioItem key={key} value={key} onSelect={stayOpen}>
            {swatches ? option[0] : option}
            {swatches && <span aria-hidden="true" className="ml-auto size-2.5 shrink-0 rounded-full border border-foreground" style={{ background: option[1] }} />}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}

function Toggle({ label, checked, onChange }) {
  return <DropdownMenuCheckboxItem checked={checked} onCheckedChange={value => onChange(value === true)} onSelect={stayOpen}>{label}</DropdownMenuCheckboxItem>;
}

// Entries, not an object: an object would list 112.5 after the integer sizes.
const textSizes = sizes.map(size => [String(size), `${String(size).replace('.', ',')} %`]);

export function AccessibilityMenu() {
  const [options, setOptions] = useState(loadOptions);
  function update(changes) {
    const next = { ...options, ...changes };
    saveAccessibility(next);
    setOptions(next);
  }
  return (
    <Menu label="Barrierefreiheit" icon={PersonStanding} onOpen={() => setOptions(loadOptions())}>
      <Choices title="Kontrast" value={options.contrastLevel} options={contrastLevels}
        onChange={contrastLevel => update({ contrastLevel })} />
      <DropdownMenuSeparator />
      <Choices title="Schriftgröße" value={options.textSize} options={textSizes}
        onChange={textSize => update({ textSize: Number(textSize) })} />
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Bedienung</DropdownMenuLabel>
      <Toggle label="Animationen reduzieren" checked={options.reduceMotion} onChange={reduceMotion => update({ reduceMotion })} />
      <Toggle label="Bedienelemente vergrößern" checked={options.largeTargets} onChange={largeTargets => update({ largeTargets })} />
      <Toggle label="Tastaturfokus hervorheben" checked={options.focus} onChange={focus => update({ focus })} />
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={event => { stayOpen(event); update(defaults); }}>Einstellungen zurücksetzen</DropdownMenuItem>
    </Menu>
  );
}

export function SettingsMenu({ mode, onMode, accent, onAccent, showPayTv, onShowPayTv, frontend = defaultFrontend.id }) {
  function changeFrontend(id) {
    const next = getFrontend(id);
    if (!next || next.id === frontend) return;
    savePreferences({ frontend: id });
    location.assign(next.href);
  }
  return (
    <Menu label="Einstellungen" icon={Settings}>
      <Choices title="Darstellung" value={mode} options={modes} onChange={onMode} />
      <DropdownMenuSeparator />
      <Choices title="Akzentfarbe" value={accent} options={accents} onChange={onAccent} swatches />
      <DropdownMenuSeparator />
      {/* The theme picker appears once more than one theme is registered. */}
      {frontendVariants.length > 1 && (
        <>
          <Choices title="Theme" value={frontend} onChange={changeFrontend}
            options={Object.fromEntries(frontendVariants.map(item => [item.id, item.label]))} />
          <DropdownMenuSeparator />
        </>
      )}
      <DropdownMenuLabel>Sender</DropdownMenuLabel>
      <Toggle label="Pay-TV anzeigen" checked={showPayTv} onChange={onShowPayTv} />
    </Menu>
  );
}
