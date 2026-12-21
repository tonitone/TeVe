import { useState } from 'react';
import { Badge } from './ui/badge';

export function ProgrammeImage(props) {
  const urls = props.programme?.images ?? [];
  return <ImageCandidates key={urls.join(' ')} urls={urls} {...props} />;
}

function ImageCandidates({ urls, eager = false }) {
  const [index, setIndex] = useState(0);
  if (index >= urls.length) return null;
  return <img className="programme-image" alt="" decoding="async" loading={eager ? 'eager' : 'lazy'} referrerPolicy="no-referrer" key={urls[index]} src={urls[index]} onError={() => setIndex(index + 1)} />;
}

export function ChannelLabel({ channel, badge = false }) {
  return (
    <span className="programme-channel-label">
      {channel.number != null && (badge ? <Badge variant="secondary" className="min-w-[2em] tabular-nums">{channel.number}</Badge> : <small>{channel.number}</small>)}
      <span>{channel.name}</span>
    </span>
  );
}
