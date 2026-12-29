import './data/google';
import { createRoot } from 'react-dom/client';
import '@fontsource/marck-script/cyrillic-400.css';
import './ui/fonts.css';
import './ui/style.css';
import { App, Guard } from './ui/App';

createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>);
