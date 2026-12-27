// The first screen of a new phone: choose the language.
import { useState } from 'react';
import { LANGUAGES } from '../../core/texts/translate.js';
import { Logo } from '../../ui/icons.jsx';
import { useShop } from '../../ui/context.jsx';

/** List of languages. The choice is saved on this phone. */
export function LanguageList({ value, onChange }) {
  return LANGUAGES.map(({ code, name, flag }) => (
    <button key={code} className="lrow" aria-pressed={code === value} onClick={() => onChange(code)}>
      <span className="flag">{flag || <KarakalpakFlag />}</span><span>{name}</span>
    </button>
  ));
}

/** Karakalpakstan has no emoji flag, so it is drawn. */
function KarakalpakFlag() {
  return (
    <svg viewBox="0 0 30 22" aria-hidden="true">
      <rect width="30" height="22" fill="#fff" />
      <rect width="30" height="6.600" fill="#0099b5" />
      <rect y="15.400" width="30" height="6.600" fill="#1eb53a" />
      <rect y="7.600" width="30" height="6.800" fill="#ffce00" />
    </svg>
  );
}

/** Asks for the language before the login. */
export function LanguageScreen() {
  const { app } = useShop();
  const [language, setLanguage] = useState('uz');
  return (
    <div className="gate">
      <div className="card">
        <div className="logo"><Logo /><span>Dökonim</span></div>
        <h1 className="center">Tilni tanlang</h1>
        <LanguageList value={language} onChange={setLanguage} />
        <button className="btn" onClick={() => app.choose('language', language)}>OK</button>
      </div>
    </div>
  );
}
