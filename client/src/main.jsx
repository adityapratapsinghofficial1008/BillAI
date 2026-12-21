import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import CreatorCard from './components/CreatorCard.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
    <CreatorCard />
  </React.StrictMode>
);
