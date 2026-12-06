import { Home, Mic, Settings as SettingsIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Dashboard } from './components/Dashboard'
import { Onboarding } from './components/Onboarding'
import { QuoteEditor } from './components/QuoteEditor'
import { Settings } from './components/Settings'
import { BrandMark, Toaster, cx } from './components/ui'
import { navigate, useRoute, type Route } from './lib/router'
import { actions, useApp } from './lib/store'

export function startNewQuote() {
  const q = actions.createQuote()
  navigate(`/devis/${q.id}?voice=1`)
}

function NavLink({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition cursor-pointer',
        active ? 'bg-white text-slate-900 shadow-soft ring-1 ring-slate-200/70' : 'text-slate-500 hover:bg-white/60 hover:text-slate-900',
      )}
    >
      {icon}
      {children}
    </button>
  )
}

function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const { company } = useApp()
  return (
    <div className="min-h-dvh lg:pl-64">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200/70 bg-slate-100/60 p-4 lg:flex">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <BrandMark className="h-8 w-8" />
          <span className="font-display text-lg font-bold">FastDevis</span>
        </div>
        <button
          onClick={startNewQuote}
          className="group mt-6 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-brand-600 to-violet-600 p-3 text-left text-white shadow-[0_10px_30px_-10px_rgb(79_70_229/0.8)] transition hover:brightness-110 cursor-pointer"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
            <Mic className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-semibold">Nouveau devis</span>
            <span className="block text-xs text-white/70">Dictez, c'est prêt</span>
          </span>
        </button>
        <nav className="mt-6 space-y-1">
          <NavLink active={route.name === 'home' || route.name === 'quote'} onClick={() => navigate('/')} icon={<Home className="h-4.5 w-4.5" />}>
            Mes devis
          </NavLink>
          <NavLink active={route.name === 'settings'} onClick={() => navigate('/parametres')} icon={<SettingsIcon className="h-4.5 w-4.5" />}>
            Paramètres
          </NavLink>
        </nav>
        <button onClick={() => navigate('/parametres')} className="mt-auto flex items-center gap-3 rounded-xl p-2 text-left transition hover:bg-white cursor-pointer">
          {company?.logo ? (
            <img src={company.logo} alt="" className="h-9 w-9 rounded-lg bg-white object-contain p-1 ring-1 ring-slate-200" />
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-bold text-white" style={{ background: company?.color }}>
              {company?.name.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{company?.name}</span>
            <span className="block truncate text-xs text-slate-500">{company?.trade || 'Mon entreprise'}</span>
          </span>
        </button>
      </aside>

      <main className="pb-28 lg:pb-0">{children}</main>

      {/* mobile bottom nav */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/70 bg-white/90 backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-3 items-end px-6 pt-2">
          <button onClick={() => navigate('/')} className={cx('flex flex-col items-center gap-1 py-1 text-[11px] font-medium cursor-pointer', route.name !== 'settings' ? 'text-brand-600' : 'text-slate-400')}>
            <Home className="h-5.5 w-5.5" />
            Devis
          </button>
          <div className="flex justify-center">
            <button
              onClick={startNewQuote}
              aria-label="Nouveau devis"
              className="-mt-7 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-violet-600 text-white shadow-[0_10px_30px_-6px_rgb(79_70_229/0.8)] ring-4 ring-white active:scale-95 transition cursor-pointer"
            >
              <Mic className="h-7 w-7" />
            </button>
          </div>
          <button onClick={() => navigate('/parametres')} className={cx('flex flex-col items-center gap-1 py-1 text-[11px] font-medium cursor-pointer', route.name === 'settings' ? 'text-brand-600' : 'text-slate-400')}>
            <SettingsIcon className="h-5.5 w-5.5" />
            Réglages
          </button>
        </div>
      </nav>
    </div>
  )
}

export default function App() {
  const route = useRoute()
  const { company } = useApp()

  if (!company) {
    return (
      <>
        <Onboarding onDone={() => navigate('/')} />
        <Toaster />
      </>
    )
  }

  return (
    <>
      <Shell route={route}>
        {route.name === 'home' && <Dashboard />}
        {route.name === 'quote' && <QuoteEditor key={route.id} id={route.id} />}
        {route.name === 'settings' && <Settings />}
      </Shell>
      <Toaster />
    </>
  )
}
