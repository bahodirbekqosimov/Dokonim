// Dark or light colours and large text. The choice is kept on this phone.
import { useEffect } from 'react';

/** Applies the look to the page. "auto" follows the phone's own setting. */
export function useLook({ theme, isBig }) {
  useEffect(() => {
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const chosen = theme === 'auto' ? (dark.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = chosen;
    };
    apply();
    dark.addEventListener('change', apply);
    document.body.classList.toggle('big', isBig);
    return () => dark.removeEventListener('change', apply);
  }, [theme, isBig]);
}
