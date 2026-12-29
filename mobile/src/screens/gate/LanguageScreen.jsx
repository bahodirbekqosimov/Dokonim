// The first screen of a new phone: choose the language.
import { useState } from '@lynx-js/react';
import { LANGUAGES } from 'core/texts/translate.js';
import { Logo } from '../../ui/icons.jsx';
import { useShop } from '../../ui/context.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** List of languages. The choice is saved on this phone. */
export function LanguageList({ value, onChange }) {
  return LANGUAGES.map(({ code, name, flag }) => (
    <Tap key={code} className="lrow" isOn={code === value} onTap={() => onChange(code)}>
      {flag ? <text className="flag">{flag}</text> : <KarakalpakFlag />}<text>{name}</text>
    </Tap>
  ));
}

const KARAKALPAK_FLAG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 22">
  <rect width="30" height="22" fill="#fff"/><rect width="30" height="6.6" fill="#0099b5"/>
  <rect y="15.4" width="30" height="6.6" fill="#1eb53a"/><rect y="7.6" width="30" height="6.8" fill="#ffce00"/>
</svg>`;

/** Karakalpakstan has no emoji flag, so it is drawn. */
function KarakalpakFlag() {
  return <svg className="flag-picture" content={KARAKALPAK_FLAG} />;
}

/** Asks for the language before the login. Only the list scrolls, so the button is seen on every phone. */
export function LanguageScreen() {
  const { app } = useShop();
  const [language, setLanguage] = useState('uz');
  return (
    <>
      <scroll-view className="gate" scroll-y>
        <view className="gate-in">
          <view className="gate-logo"><Logo className="big-logo" /><text>Dökonim</text></view>
          <text className="h1 center">Tilni tanlang</text>
          <LanguageList value={language} onChange={setLanguage} />
        </view>
      </scroll-view>
      <view className="gate-ok" style={{ paddingBottom: `${lynx.__globalProps.bottom + 12}px` }}>
        <Tap className="btn" onTap={() => app.choose('language', language)}><text>OK</text></Tap>
      </view>
    </>
  );
}
