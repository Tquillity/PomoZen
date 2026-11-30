import { AdContainer } from './AdContainer';

// The old bottom bar (hardcoded version + Export/Import) moved into Settings → Your data.
// Only the web ad slot remains; AdContainer renders nothing on desktop.
export const Footer = () => (
  <footer className="app-footer w-full mt-auto flex flex-col items-center z-20">
    <AdContainer />
  </footer>
);
