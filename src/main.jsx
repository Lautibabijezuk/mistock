import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { iniciarMedicion } from './medicion.js'

iniciarMedicion()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
