import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import PedidosApp from './PedidosApp.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PedidosApp />
  </StrictMode>,
)
