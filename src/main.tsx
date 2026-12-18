import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/inter/wght-italic.css'
import '@fontsource-variable/newsreader/standard.css'
import './style.css'
import { Provider } from './store'
import { SyncProvider } from './notion/Sync'
import { MeetingProvider } from './meetings/session'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider>
      <SyncProvider>
        <MeetingProvider>
          <App />
        </MeetingProvider>
      </SyncProvider>
    </Provider>
  </StrictMode>,
)
