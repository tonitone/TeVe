import { useState } from 'react';
import { Badge } from './ui/badge';

export function ProgrammeImage(props) {
  const urls = props.programme?.images ?? [];
  return <ImageCandidates key={urls.join(' ')} urls={urls} {...props} />;
}

function ImageCandidates({ urls, eager = false, className = 'mb-1 aspect-video w-full rounded-md object-cover' }) {
  const [index, setIndex] = useState(0);
  if (index >= urls.length) return null;
  return <img className={className} alt="" decoding="async" loading={eager ? 'eager' : 'lazy'} referrerPolicy="no-referrer" key={urls[index]} src={urls[index]} onError={() => setIndex(index + 1)} />;
}

export function ChannelLabel({ channel }) {
  return (
    <span className="programme-channel-label inline-flex max-w-full flex-wrap items-baseline gap-x-2 wrap-anywhere">
      {channel.number != null && <Badge variant="outline" className="tabular-nums text-inherit">{channel.number}</Badge>}
      <span>{channel.name}</span>
    </span>
  );
}
