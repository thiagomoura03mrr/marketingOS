import { lazy, Suspense, useEffect } from 'react'
import { useApp } from './store'
import { Alert } from './arc/alert'
import { Toast } from './arc/feedback'
import { Skeleton } from './arc/skeleton'
import { ReducedMotion } from './arc/use-reduced-motion'
import Panels from './Panels'

const Notion = lazy(() => import('./notion/Notion'))
const Demo = lazy(() => import('./demo/Demo'))
const DesignPreview = lazy(() => import('./design-system/preview/DesignPreview'))

export default function App() {
  const { location: loc, notice, notify, changes, failure, panel, designPreview } = useApp()
  const demo = designPreview?.startsWith('#mvp')
  const meetings = panel?.type === 'meetings'
  const methodMap = !!loc.notion?.map && !loc.document
  useEffect(() => {
    if (designPreview) {
      document.title = demo ? 'Murano · MarketingOS · Demonstração' : 'Murano · Design System'
      return
    }
    const key = meetings ? '#reunioes' : methodMap ? '#metodologias' : '#documentos' + (loc.document ? '/' + loc.document : '')
    if (window.location.hash !== key)
      window.history.replaceState(null, '', window.location.pathname + window.location.search + key)
    document.title = meetings ? 'Murano · Reuniões' : methodMap ? 'Murano · Metodologias' : 'Murano · Base de processos'
  }, [loc.document, methodMap, meetings, designPreview, demo])
  useEffect(() => {
    document.documentElement.classList.toggle('reduce', changes.reduce)
  }, [changes.reduce])
  return (
    <ReducedMotion.Provider value={changes.reduce}>
      <div className="app notion-open">
        {designPreview ? (
          <Suspense fallback={<Skeleton className="p-8" label={demo ? 'Abrindo a demonstração' : 'Abrindo o Design System'} />}>
            {demo ? <Demo route={designPreview} returnTo={methodMap ? '#metodologias' : '#documentos'} />
              : <DesignPreview route={designPreview} returnTo={methodMap ? '#metodologias' : '#documentos'} />}
          </Suspense>
        ) : <>
          {failure && (
            <Alert tone="warning" role="alert">
              Não foi possível salvar as preferências do mapa neste navegador.
            </Alert>
          )}
          <Suspense fallback={<Skeleton className="p-8" label="Abrindo a base" />}>
            <Notion />
          </Suspense>
        </>}
        <Panels />
        <Toast title={notice} onDismiss={() => notify('')} />
      </div>
    </ReducedMotion.Provider>
  )
}
