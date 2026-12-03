import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import ErrorBoundary from './components/ErrorBoundary'
import { initErrorReporter } from './utils/errorReporter'
import { trackEvent } from './utils/analytics'

// 計測より先に初期化する。page_open の送信で起きた例外も報告できるようにするため。
initErrorReporter()
trackEvent('page_open', {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
