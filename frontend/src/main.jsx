import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary from './ErrorBoundary.jsx'
import './styles.css'

const appFallback = (
  <div style={{ padding: 40, color: '#8a8271', fontSize: 13 }}>
    Something went wrong. Please reload the page.
  </div>
)

ReactDOM.createRoot(document.getElementById('root')).render(
  <ErrorBoundary fallback={appFallback}>
    <App />
  </ErrorBoundary>,
)
