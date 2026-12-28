// A long list that draws only its beginning. A cheap phone needs seconds to draw thousands of rows.
import { useState } from '@lynx-js/react';
import { useShop } from './context.jsx';
import { Tap } from './Tap.jsx';

const PART = 40;

/** Draws every row with `draw(row, index)`. The button at the end shows the next rows. */
export function LongList({ rows, draw, className = '' }) {
  const { t } = useShop();
  const [count, setCount] = useState(PART);
  const left = rows.length - count;
  return (
    <>
      <view className={className}>{rows.slice(0, count).map(draw)}</view>
      {left > 0 && (
        <Tap className="btn ghost" onTap={() => setCount(count + PART)}><text>{t('Yana')} ({left})</text></Tap>
      )}
    </>
  );
}
