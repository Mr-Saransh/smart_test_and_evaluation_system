import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import workspaceStyles from './index.css?url'
import { Landing } from './pages/public/Landing.jsx'

const root = createRoot(document.getElementById('root'))
function mount(Page) {
  root.render(<StrictMode><Page /></StrictMode>)
}

// Keep the public entry independent of session checks and workspace styles.
if (window.location.pathname === '/') {
  mount(Landing)
} else {
  // A blocked external font must never prevent the authentication UI from mounting.
  const stylesheet = document.createElement('link')
  stylesheet.rel = 'stylesheet'
  stylesheet.href = workspaceStyles
  document.head.append(stylesheet)
  import('./NewApp.jsx').then(({ default: App }) => mount(App))
}
