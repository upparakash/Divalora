import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { loadSiteConfig, siteConfigLoaded } from './lib/siteConfig.js'
import Unavailable from './components/Unavailable.jsx'
import { initMarket } from './lib/market.js'
import { installErrorReporting } from './lib/errorReporting.js'

installErrorReporting()

// Store settings (media address, WhatsApp number…) are needed by the first
// render. In production they're inlined into the page, so this resolves
// instantly; in development it's one quick request.
// The shopper's country/currency is settled before the first price is fetched.
loadSiteConfig().then(() => (location.pathname.startsWith('/admin') ? null : initMarket())).then(() => {
  // Tags the server wrote for crawlers/link previews; each page's <Seo>
  // renders its own from here on.
  document.querySelectorAll('[data-ssr]').forEach((el) => el.remove())
  // Never show a blank shop: if the store couldn't be reached, say so and
  // come back by itself once it answers again.
  const unreachable = !siteConfigLoaded() && !location.pathname.startsWith('/admin')
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      {unreachable ? (
        <Unavailable />
      ) : (
        <BrowserRouter>
          <App />
        </BrowserRouter>
      )}
    </StrictMode>,
  )
})
