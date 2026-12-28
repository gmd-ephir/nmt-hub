/**
 * Точка входу клієнта «НМТ Хаб».
 * Для авторозгортання у Telegram Mini App викличте `initTelegramWebApp()` із `./debug` перед рендером.
 */
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
createRoot(document.getElementById('root')!).render(<App />);
