import React from 'react';
import { AppProvider, useApp } from './store';
import { MenuDrawer, OfflineBanner, SettingsModal } from './components/Chrome';
import { Home } from './pages/Home';
import { Play } from './pages/Play';
import { Archive, PackDetail, Packs, Unlimited } from './pages/Lists';
import { Account, Friends } from './pages/Account';
import { Faq, Privacy } from './pages/Info';
import { Party } from './pages/Party';
import { Admin } from './pages/Admin';

function Router() {
  const { route, showMenu, showSettings, ready } = useApp();
  const path = route.split('?')[0].replace(/\/+$/, '') || '/';
  let page: React.ReactNode;
  if (!ready) page = <div className="screen"><p className="panel">…</p></div>;
  else if (path === '/') page = <Home />;
  else if (path.startsWith('/play/')) page = <Play id={path.slice(6)} key={path} />;
  else if (path === '/unlimited' || path === '/unlimited/classic') page = <Unlimited />;
  else if (path === '/archive') page = <Archive />;
  else if (path === '/packs') page = <Packs />;
  else if (path.startsWith('/packs/')) page = <PackDetail id={path.slice(7)} />;
  else if (path === '/account') page = <Account />;
  else if (path === '/friends') page = <Friends />;
  else if (path === '/faq') page = <Faq />;
  else if (path === '/privacy') page = <Privacy />;
  else if (path === '/party') page = <Party />;
  else if (path === '/admin') page = <Admin />;
  else page = <Home />;
  return <>{page}<OfflineBanner />{showMenu && <MenuDrawer />}{showSettings && <SettingsModal />}</>;
}
export default function App() { return <AppProvider><Router /></AppProvider>; }
