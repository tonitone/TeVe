import { useId, useState } from 'react';
import { Minus, PersonStanding, Plus, Settings } from 'lucide-react';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import { Label } from './ui/label';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';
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

// Every choice is a full-size, clickable row around the standard control.
const choice = 'min-h-11 cursor-pointer rounded-md border px-2 py-1 leading-snug wrap-anywhere has-data-[state=checked]:border-foreground has-data-[state=checked]:bg-accent';

function Menu({ label, icon: Icon, children, onOpen }) {
  return (
    <Popover onOpenChange={open => open && onOpen?.()}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="ux-menu-trigger size-11 data-[state=open]:bg-accent" aria-label={label} title={label}>
          <Icon className="size-[1.375rem]" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={8} aria-label={label}
        className="flex max-h-[min(var(--radix-popover-content-available-height),32rem)] w-[min(24rem,calc(100vw-16px))] flex-col gap-3 overflow-y-auto p-3 text-base">
        {children}
      </PopoverContent>
    </Popover>
  );
}

function Section({ title, children, className = '' }) {
  return (
    <fieldset className={'m-0 min-w-0 border-0 p-0 ' + className}>
      <legend className="mb-1 p-0 text-sm font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

function Choices({ title, value, options, onChange, columns, swatches = false }) {
  const id = useId();
  return (
    <Section title={title}>
      <RadioGroup aria-label={title} value={value} onValueChange={onChange} className={'gap-1 ' + columns}>
        {Object.entries(options).map(([key, option]) => (
          <Label key={key} htmlFor={id + key} className={choice} data-choice="">
            <RadioGroupItem id={id + key} value={key} />
            <span className="min-w-0 flex-1">{swatches ? option[0] : option}</span>
            {swatches && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full border border-foreground" style={{ background: option[1] }} />}
          </Label>
        ))}
      </RadioGroup>
    </Section>
  );
}

function Toggle({ label, checked, onChange }) {
  const id = useId();
  return (
    <Label htmlFor={id} className={choice} data-choice="">
      <Checkbox id={id} checked={checked} onCheckedChange={value => onChange(value === true)} />
      {label}
    </Label>
  );
}

export function AccessibilityMenu() {
  const [options, setOptions] = useState(loadOptions);
  const sizeId = useId();
  function update(changes) {
    const next = { ...options, ...changes };
    saveAccessibility(next);
    setOptions(next);
  }
  const step = offset => sizes[sizes.indexOf(options.textSize) + offset];
  return (
    <Menu label="Barrierefreiheit" icon={PersonStanding} onOpen={() => setOptions(loadOptions())}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9em),1fr))] gap-3">
        <Choices title="Kontrast" value={options.contrastLevel} options={contrastLevels} columns="grid-cols-1"
          onChange={contrastLevel => update({ contrastLevel })} />
        <Section title="Schriftgröße">
          <Label htmlFor={sizeId} className="mb-1 text-xs">Schriftgröße in Prozent</Label>
          <NativeSelect id={sizeId} className="h-11 text-base" value={options.textSize} onChange={event => update({ textSize: Number(event.target.value) })}>
            {sizes.map(size => <NativeSelectOption key={size} value={size}>{String(size).replace('.', ',')} %</NativeSelectOption>)}
          </NativeSelect>
          <div className="mt-1 flex flex-wrap gap-1">
            <Button variant="outline" size="icon" className="size-11" aria-label="Schrift verkleinern" disabled={!step(-1)} onClick={() => update({ textSize: step(-1) })}><Minus aria-hidden="true" /></Button>
            <Button variant="outline" size="icon" className="size-11" aria-label="Schrift vergrößern" disabled={!step(1)} onClick={() => update({ textSize: step(1) })}><Plus aria-hidden="true" /></Button>
          </div>
        </Section>
      </div>
      <Section title="Bedienung">
        <div className="grid gap-1">
          <Toggle label="Animationen reduzieren" checked={options.reduceMotion} onChange={reduceMotion => update({ reduceMotion })} />
          <Toggle label="Bedienelemente vergrößern" checked={options.largeTargets} onChange={largeTargets => update({ largeTargets })} />
          <Toggle label="Tastaturfokus hervorheben" checked={options.focus} onChange={focus => update({ focus })} />
        </div>
      </Section>
      <Button variant="outline" className="h-auto min-h-11 text-base whitespace-normal" onClick={() => update(defaults)}>Einstellungen zurücksetzen</Button>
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
      <Choices title="Darstellung" value={mode} options={modes} onChange={onMode}
        columns="grid-cols-[repeat(auto-fit,minmax(min(100%,6em),1fr))]" />
      <Choices title="Akzentfarbe" value={accent} options={accents} onChange={onAccent} swatches
        columns="grid-cols-[repeat(auto-fit,minmax(min(100%,8.5em),1fr))]" />
      {/* The theme picker appears once more than one theme is registered. */}
      {frontendVariants.length > 1 && (
        <Choices title="Theme" value={frontend} onChange={changeFrontend} columns="grid-cols-1"
          options={Object.fromEntries(frontendVariants.map(item => [item.id, item.label]))} />
      )}
      <Section title="Sender">
        <Toggle label="Pay-TV anzeigen" checked={showPayTv} onChange={onShowPayTv} />
      </Section>
    </Menu>
  );
}
