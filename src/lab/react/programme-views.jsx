import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';

const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const rating = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function Schedule({ row, at, onOpen }) {
  const { channel, entries, program } = row;
  const next = entries.find(entry => entry.start >= (program?.end ?? at));
  return (
    <>
      {program ? (
        <>
          <Button className="lab-programme-title" onClick={() => onOpen({ channel, programme: program })}>{program.title}</Button>
          <Typography variant="body2">{clock.format(program.start)}–{clock.format(program.end)} Uhr</Typography>
        </>
      ) : <Typography variant="body2">Keine Sendung zu dieser Zeit</Typography>}
      {next && <Typography variant="body2" color="text.secondary">Danach {clock.format(next.start)} · {next.title}</Typography>}
    </>
  );
}

export function ProgrammeList({ view, rows, at, onOpen }) {
  if (view === 'cards') {
    return (
      <div className="lab-programme-cards" aria-label="TV-Programm als Karten">
        {rows.map(row => (
          <Card component="article" variant="outlined" key={row.channel.id}>
            {row.program?.images?.[0] && <img alt="" decoding="async" loading="lazy" src={row.program.images[0]} onError={event => { event.currentTarget.hidden = true; }} />}
            <CardContent>
              <Typography component="h2" variant="subtitle1">{row.channel.name}</Typography>
              <Schedule row={row} at={at} onOpen={onOpen} />
              {Number.isFinite(row.program?.rating) && <Typography variant="body2">IMDb {rating.format(row.program.rating)}</Typography>}
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }
  return (
    <TableContainer>
      <Table size="small" className="lab-programme-table" aria-label="TV-Programm als Tabelle">
        <TableHead><TableRow><TableCell>Sender</TableCell><TableCell>Programm</TableCell><TableCell align="right">IMDb</TableCell></TableRow></TableHead>
        <TableBody>
          {rows.map(row => (
            <TableRow key={row.channel.id}>
              <TableCell component="th" scope="row">{row.channel.name}</TableCell>
              <TableCell><Schedule row={row} at={at} onOpen={onOpen} /></TableCell>
              <TableCell align="right">{Number.isFinite(row.program?.rating) ? rating.format(row.program.rating) : '–'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
