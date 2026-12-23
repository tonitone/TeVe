import { useId, useState } from 'react';
import { PersonStanding, Settings } from 'lucide-react';
import { Button } from './ui/button';
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet } from './ui/field';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from './ui/sheet';
import { Switch } from './ui/switch';
import { useMediaQuery } from './hooks.js';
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

const columns = {
  one: '',
  narrow: 'grid-cols-[repeat(auto-fit,minmax(min(100%,6em),1fr))]',
  wide: 'grid-cols-[repeat(auto-fit,minmax(min(100%,8.5em),1fr))]',
};

function SettingsPanel({ label, icon: Icon, children, footer, onOpen }) {
  const wide = useMediaQuery('(min-width: 40rem)');
  return (
    <Sheet onOpenChange={open => open && onOpen?.()}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="ux-menu-trigger" aria-label={label} title={label}>
          <Icon aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side={wide ? 'right' : 'bottom'} aria-describedby={undefined}
        className={'overflow-y-auto wrap-anywhere ' + (wide ? '' : 'max-h-[85dvh] pb-[env(safe-area-inset-bottom)]')}>
        <SheetHeader className="pr-10">
          <SheetTitle>{label}</SheetTitle>
        </SheetHeader>
        <FieldGroup className="px-4 pb-4">{children}</FieldGroup>
        {footer && <SheetFooter>{footer}</SheetFooter>}
      </SheetContent>
    </Sheet>
  );
}

function Choices({ title, value, options, onChange, layout = 'one', swatches = false }) {
  const id = useId();
  return (
    <FieldSet>
      <FieldLegend id={id} variant="label">{title}</FieldLegend>
      <RadioGroup aria-labelledby={id} value={String(value)} onValueChange={onChange} className={columns[layout]}>
        {(Array.isArray(options) ? options : Object.entries(options)).map(([key, option]) => (
          <Field key={key} orientation="horizontal">
            <RadioGroupItem id={id + key} value={key} />
            <FieldLabel htmlFor={id + key} className="font-normal">
              {swatches ? option[0] : option}
              {swatches && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full border border-foreground" style={{ background: option[1] }} />}
            </FieldLabel>
          </Field>
        ))}
      </RadioGroup>
    </FieldSet>
  );
}

// Switches, not checkboxes: every setting applies immediately, there is no submit.
function Toggle({ label, checked, onChange }) {
  const id = useId();
  return (
    <Field orientation="horizontal">
      <FieldLabel htmlFor={id} className="font-normal">{label}</FieldLabel>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </Field>
  );
}

function Toggles({ title, children }) {
  return (
    <FieldSet>
      <FieldLegend variant="label">{title}</FieldLegend>
      <FieldGroup className="gap-3">{children}</FieldGroup>
    </FieldSet>
  );
}

// Entries, not an object: an object would list 112.5 after the integer sizes.
const textSizes = sizes.map(size => [String(size), `${String(size).replace('.', ',')} %`]);

export function AccessibilitySettings() {
  const [options, setOptions] = useState(loadOptions);
  function update(changes) {
    const next = { ...options, ...changes };
    saveAccessibility(next);
    setOptions(next);
  }
  return (
    <SettingsPanel label="Barrierefreiheit" icon={PersonStanding} onOpen={() => setOptions(loadOptions())}
      footer={<Button variant="outline" className="h-auto min-h-9 whitespace-normal" onClick={() => update(defaults)}>Einstellungen zurücksetzen</Button>}>
      <Choices title="Kontrast" value={options.contrastLevel} options={contrastLevels}
        onChange={contrastLevel => update({ contrastLevel })} />
      <FieldSeparator />
      <Choices title="Schriftgröße" value={options.textSize} options={textSizes} layout="narrow"
        onChange={textSize => update({ textSize: Number(textSize) })} />
      <FieldSeparator />
      <Toggles title="Bedienung">
        <Toggle label="Animationen reduzieren" checked={options.reduceMotion} onChange={reduceMotion => update({ reduceMotion })} />
        <Toggle label="Bedienelemente vergrößern" checked={options.largeTargets} onChange={largeTargets => update({ largeTargets })} />
        <Toggle label="Tastaturfokus hervorheben" checked={options.focus} onChange={focus => update({ focus })} />
      </Toggles>
    </SettingsPanel>
  );
}

export function AppSettings({ mode, onMode, accent, onAccent, showPayTv, onShowPayTv, frontend = defaultFrontend.id }) {
  function changeFrontend(id) {
    const next = getFrontend(id);
    if (!next || next.id === frontend) return;
    savePreferences({ frontend: id });
    location.assign(next.href);
  }
  return (
    <SettingsPanel label="Einstellungen" icon={Settings}>
      <Choices title="Darstellung" value={mode} options={modes} layout="narrow" onChange={onMode} />
      <FieldSeparator />
      <Choices title="Akzentfarbe" value={accent} options={accents} layout="wide" onChange={onAccent} swatches />
      <FieldSeparator />
      {/* The theme picker appears once more than one theme is registered. */}
      {frontendVariants.length > 1 && (
        <>
          <Choices title="Theme" value={frontend} onChange={changeFrontend}
            options={Object.fromEntries(frontendVariants.map(item => [item.id, item.label]))} />
          <FieldSeparator />
        </>
      )}
      <Toggles title="Sender">
        <Toggle label="Pay-TV anzeigen" checked={showPayTv} onChange={onShowPayTv} />
      </Toggles>
    </SettingsPanel>
  );
}
