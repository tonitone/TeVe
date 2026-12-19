import { useState, useRef, useEffect } from 'react';
import { installProgrammeSwipe } from '../../web/programme-step.js';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardMedia from '@mui/material/CardMedia';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';

const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' });
const rating = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Same image behaviour as the Bootstrap frontend: try every URL, no referrer, hide when none loads.
// The key restarts the search whenever the URL list changes, e.g. when a card shows the next programme.
export function ProgrammeImage(props) {
  const urls = props.programme?.images ?? [];
  return <ImageCandidates key={urls.join(' ')} urls={urls} {...props} />;
}

function ImageCandidates({ urls, eager = false, sx }) {
  const [index, setIndex] = useState(0);
  if (index >= urls.length) return null;
  return <CardMedia component="img" alt="" decoding="async" loading={eager ? 'eager' : 'lazy'} referrerPolicy="no-referrer" key={urls[index]} image={urls[index]} onError={() => setIndex(index + 1)} sx={{ aspectRatio: '16 / 9', ...sx }} />;
}

export function ChannelLabel({ channel }) {
  return (
    <span className="programme-channel-label">
      {channel.number != null && <small>{channel.number}</small>}
      <span>{channel.name}</span>
    </span>
  );
}

function Schedule({ row, at, onOpen }) {
  const { channel, entries, program } = row;
  const next = entries.find(entry => entry.start >= (program?.end ?? at));
  return (
    <>
      {program ? (
        <>
          <Button sx={{ minHeight: 44, textAlign: 'start', textTransform: 'none', fontWeight: 400 }} onClick={() => onOpen({ channel, programme: program })}>{program.title}</Button>
          <Typography variant="body2">{day.format(program.start) !== day.format(at) && day.format(program.start) + ' · '}{clock.format(program.start)}–{clock.format(program.end)} Uhr</Typography>
        </>
      ) : <Typography variant="body2">Keine Sendung zu dieser Zeit</Typography>}
      {next && <Typography variant="body2" color="text.secondary">Danach {day.format(next.start) !== day.format(program?.start ?? at) && day.format(next.start) + ' · '}{clock.format(next.start)} · {next.title}</Typography>}
    </>
  );
}

export function ProgrammeList({ view, rows, at, onOpen, onStep, showRatings = false }) {
  const tableRegion = useRef(null);
  const step = useRef(onStep);
  step.current = onStep;
  useEffect(() => {
    if (view === 'table' && tableRegion.current) return installProgrammeSwipe(tableRegion.current, direction => step.current(direction));
  }, [view]);
  if (view === 'cards') {
    return (
      <Box aria-label="TV-Programm als Karten" sx={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))',
        gap: 2,
        '@media (orientation: portrait) and (min-width: 48rem) and (max-width: 75rem)': {
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        },
      }}>
        {rows.map(row => (
          <Card component="article" variant="outlined" key={row.channel.id}>
            <ProgrammeImage programme={row.program} />
            <CardContent>
              <Typography component="h2" variant="subtitle1"><ChannelLabel channel={row.channel} /></Typography>
              <Schedule row={row} at={at} onOpen={onOpen} />
              {showRatings && Number.isFinite(row.program?.rating) && <Typography variant="body2">IMDb {rating.format(row.program.rating)}</Typography>}
            </CardContent>
          </Card>
        ))}
      </Box>
    );
  }
  return (
    <TableContainer ref={tableRegion} tabIndex={0} role="region" aria-label="Sendungen – mit Pfeiltasten oder Wischen blättern" sx={{ touchAction: 'pan-y' }}>
      <Table size="small" sx={{ '& th, & td': { verticalAlign: 'top', overflowWrap: 'anywhere' } }} aria-label="TV-Programm als Tabelle">
        <TableHead><TableRow><TableCell>Sender</TableCell><TableCell>Programm</TableCell>{showRatings && <TableCell align="right">IMDb</TableCell>}</TableRow></TableHead>
        <TableBody>
          {rows.map(row => (
            <TableRow key={row.channel.id}>
              <TableCell component="th" scope="row"><ChannelLabel channel={row.channel} /></TableCell>
              <TableCell><Schedule row={row} at={at} onOpen={onOpen} /></TableCell>
              {showRatings && <TableCell align="right">{Number.isFinite(row.program?.rating) ? rating.format(row.program.rating) : '–'}</TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
