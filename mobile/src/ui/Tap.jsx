// Everything that can be pressed: buttons, rows, chips.

/** `isOn` marks the chosen one, `isOff` switches it off. The look comes from the class name. */
export function Tap({ className = '', isOn = false, isOff = false, onTap, children }) {
  const press = () => {
    'background only';
    if (!isOff) onTap?.();
  };
  const marks = `${isOn ? ' on' : ''}${isOff ? ' off' : ''}`;
  // "catch" and not "bind": a button inside a row must not press the row too.
  return <view className={`tap ${className}${marks}`} catchtap={press}>{children}</view>;
}

/** Plain words must be inside a text element. Everything else stays as it is. */
export function Words({ className = '', children }) {
  const isPlain = [children].flat().every((child) => ['string', 'number'].includes(typeof child));
  return isPlain ? <text className={className}>{children}</text> : <view className={className}>{children}</view>;
}
