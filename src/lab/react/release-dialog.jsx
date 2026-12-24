import { useEffect, useId, useState } from 'react';
import { CircleCheck, CircleQuestionMark, CircleX, Clock, ExternalLink, Rocket, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription } from './ui/alert';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from './ui/item';
import { Spinner } from './ui/spinner';
import { cn } from './ui/utils';
import { clock, timeAgo } from './formats.js';
import { useMediaQuery } from './hooks.js';

// The server fills in the address of ReleaseOps. Without one there is no release status.
const releaseOps = document.querySelector('meta[name="releaseops"]').content;

const states = {
  queued: ['Wartet auf Rollout', Clock, 'Der Beginn des Rollouts wurde noch nicht gemeldet.'],
  building: ['Wird gebaut', Spinner, 'Der Rollout baut diese Version.'],
  deploying: ['Wird veröffentlicht', Spinner, 'Der Rollout veröffentlicht diese Version.'],
  verifying: ['Wird geprüft', Spinner, 'Es wird geprüft, ob die Produktion diesen Commit ausliefert und funktioniert.'],
  live: ['Live', CircleCheck, 'Die Produktion liefert diesen Commit aus und hat die Prüfung bestanden.'],
  succeeded: ['Erfolgreich', CircleCheck, 'Die Produktion hat diesen Commit ausgeliefert und die Prüfung bestanden.'],
  failed: ['Fehlgeschlagen', CircleX, 'Der Rollout ist fehlgeschlagen.'],
  unknown: ['Unbekannt', CircleQuestionMark, 'Der Stand des Rollouts ist nicht bekannt.'],
};
const reasons = {
  reported: 'Der Rollout hat einen Fehler gemeldet.',
  mismatch: 'Der Rollout wurde als fertig gemeldet, die Produktion liefert aber noch einen anderen Commit aus.',
  unhealthy: 'Die Produktion liefert diesen Commit aus, eine Prüfung schlägt aber fehl.',
  no_signal: 'Seit dem Merge wurde kein Rollout gemeldet.',
  silent: 'Der Rollout hat begonnen, meldet sich aber nicht mehr.',
  unverifiable: 'Der Rollout ist fertig, die Produktion ließ sich aber nicht prüfen.',
};
const health = {
  healthy: ['In Ordnung', CircleCheck],
  unhealthy: ['Gestört', CircleX],
  unknown: ['Zustand unbekannt', CircleQuestionMark],
};

// Loads the status only while the dialog is open. The last known one stays visible if that fails.
function useReleaseStatus(active) {
  const [state, setState] = useState({ status: null, failed: false });
  useEffect(() => {
    if (!active) return undefined;
    const controller = new AbortController();
    let timer;
    async function load() {
      try {
        const response = await fetch('/api/release-status', { cache: 'no-store', signal: controller.signal });
        const status = await response.json();
        if (!response.ok || !status.production || !Array.isArray(status.releases)) throw new Error('Release-Status nicht verfügbar');
        setState({ status, failed: false });
      } catch {
        if (controller.signal.aborted) return;
        setState(previous => ({ ...previous, failed: true }));
      }
      timer = setTimeout(load, 15_000);
    }
    load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [active]);
  return state;
}

const ExternalText = ({ href, children }) => href?.startsWith('https://')
  ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : children;
const Commit = ({ commit, url }) => <ExternalText href={url}><code>{commit.slice(0, 7)}</code></ExternalText>;

function StatusItem({ heading, icon: Icon, label, problem, children }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-1">
      <h3 id={id} className="text-muted-foreground">{heading}</h3>
      <Item variant="outline" className="flex-nowrap items-start">
        <ItemMedia variant="icon" className={cn('mt-0.5', problem && 'text-destructive')}><Icon role="presentation" aria-hidden="true" /></ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="line-clamp-none text-base">{label}</ItemTitle>
          {children}
        </ItemContent>
      </Item>
    </section>
  );
}

function LatestRelease({ release, state: [label, icon, text], now }) {
  const { pullRequest } = release;
  return (
    <StatusItem heading="Letztes Release" icon={icon} label={label} problem={release.status === 'failed'}>
      <p>{release.title}</p>
      <ItemDescription className="line-clamp-none">{reasons[release.reason] ?? text}</ItemDescription>
      {release.error && <p className="line-clamp-6 rounded-md bg-muted p-2 font-mono text-xs whitespace-pre-wrap">{release.error}</p>}
      <ItemDescription className="line-clamp-none">
        {pullRequest && <><ExternalText href={pullRequest.url}>#{pullRequest.number}</ExternalText> · </>}
        <Commit commit={release.commit} url={release.commitUrl} /> · gemergt {timeAgo(Date.parse(release.mergedAt), now)}
      </ItemDescription>
    </StatusItem>
  );
}

function Production({ production, releases, now }) {
  const [label, icon] = health[production.health] ?? health.unknown;
  const behind = releases.findIndex(({ commit }) => commit === production.commit);
  const distance = behind === -1 ? 'nicht unter den letzten Releases' : behind === 0 ? 'neuester Stand' : `${behind} ${behind === 1 ? 'Release' : 'Releases'} zurück`;
  return (
    <StatusItem heading="Produktion" icon={icon} label={label} problem={production.health === 'unhealthy'}>
      <p>{production.commit ? releases[behind]?.title ?? 'Unbekannte Version' : 'Version unbekannt'}</p>
      {production.error && <p className="line-clamp-6 rounded-md bg-muted p-2 font-mono text-xs whitespace-pre-wrap">{production.error}</p>}
      <ItemDescription className="line-clamp-none">
        {production.commit && <><Commit commit={production.commit} url={production.commitUrl} /> · {distance} · </>}
        {production.checkedAt ? `geprüft ${timeAgo(Date.parse(production.checkedAt), now)}` : 'noch nicht geprüft'}
      </ItemDescription>
      {production.stale && <p className="flex items-center gap-1.5"><TriangleAlert className="size-4 shrink-0" aria-hidden="true" />Veraltet: Die letzte Prüfung ist überfällig.</p>}
    </StatusItem>
  );
}

export function ReleaseDialog() {
  const desktop = useMediaQuery('(hover: hover) and (pointer: fine)');
  const [open, setOpen] = useState(false);
  const { status, failed } = useReleaseStatus(open);
  if (!releaseOps || !desktop) return null;

  const release = status?.releases[0];
  // Like on the dashboard, only the release that production serves right now is live.
  const live = release?.status === 'succeeded' && release.commit === status.production.commit;
  const state = states[live ? 'live' : release?.status] ?? states.unknown;
  const now = status && Date.parse(status.generatedAt);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" type="button" className="ux-release-trigger" aria-label="Release-Status" title="Release-Status"><Rocket aria-hidden="true" /></Button>
      </DialogTrigger>
      {/* The content is still loading, so the dialog itself takes the focus instead of a link below it. */}
      <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-1rem)] overflow-y-auto wrap-anywhere"
        onOpenAutoFocus={event => { event.preventDefault(); event.currentTarget.focus(); }}>
        <DialogHeader><DialogTitle>Release-Status</DialogTitle></DialogHeader>
        {failed && (
          <Alert>
            <TriangleAlert aria-hidden="true" />
            <AlertDescription className="text-foreground">
              Der Release-Status ist gerade nicht erreichbar.{status && ` Stand von ${clock.format(now)} Uhr, möglicherweise veraltet.`}
            </AlertDescription>
          </Alert>
        )}
        {/* Announces the first status and every change of it, but not the ticking times. */}
        <p role="status" className={status ? 'sr-only' : 'flex items-center gap-2'}>
          {status
            ? `Letztes Release: ${state[0]}. Produktion: ${(health[status.production.health] ?? health.unknown)[0]}.`
            : !failed && <><Spinner role="presentation" aria-hidden="true" />Status wird geladen …</>}
        </p>
        {status && <>
          {release ? <LatestRelease release={release} state={state} now={now} /> : <p>Noch kein Merge erfasst.</p>}
          <Production production={status.production} releases={status.releases} now={now} />
        </>}
        <DialogFooter>
          <Button asChild variant="outline">
            <a href={releaseOps} target="_blank" rel="noopener noreferrer">Alle Releases<ExternalLink aria-hidden="true" /><span className="sr-only">(neuer Tab)</span></a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
