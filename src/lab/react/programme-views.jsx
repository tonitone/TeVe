import { useState } from 'react';
import { Badge } from './ui/badge';
import { cn } from './ui/utils';

export function ProgrammeImage(props) {
  const urls = props.programme?.images ?? [];
  return <ImageCandidates key={urls.join(' ')} urls={urls} {...props} />;
}

function ImageCandidates({ urls, eager = false }) {
  const [index, setIndex] = useState(0);
  if (index >= urls.length) return null;
  return <img className="programme-image mb-1 aspect-video w-full rounded-md object-cover" alt="" decoding="async" loading={eager ? 'eager' : 'lazy'} referrerPolicy="no-referrer" key={urls[index]} src={urls[index]} onError={() => setIndex(index + 1)} />;
}

export function ChannelLabel({ channel, badge = false }) {
  return (
    <span className="programme-channel-label inline-flex max-w-full flex-wrap items-baseline gap-x-[0.4em] wrap-anywhere">
      {channel.number != null && <Badge variant={badge ? 'secondary' : 'default'}
        className={cn('min-w-[2em] rounded-sm px-1.5 text-[0.9em] font-bold tabular-nums', !badge && 'channel-number')}>{channel.number}</Badge>}
      <span>{channel.name}</span>
    </span>
  );
}
