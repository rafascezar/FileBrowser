import React from 'react';
import ReactDOM from 'react-dom/client';
import { App, type LibraryDirection } from './App';
import './index.css';
import './libraryDirections.css';
import './libraryExplorations.css';
import './workspaceStudies.css';
import './designRoutes.css';
import './galleryFlow.css';
import './gallery/gallery.css';
import { GalleryApp } from './gallery/GalleryApp';
import { createBrowserPreview } from './browserPreview';
import { STUDIES } from './WorkspaceStudy';
import { DESIGN_ROUTES } from './DesignRoutes';
import { FLOW_STUDIES } from './GalleryFlow';

if (import.meta.env.DEV && !window.fileBrowser) {
  window.fileBrowser = createBrowserPreview();
}

const directions = new Map<string, LibraryDirection>([
  ['/atelier-daylight', 'atelier-daylight'],
  ['/specimen-index', 'specimen-index'],
  ['/screening-room', 'screening-room'],
  ['/project-bench', 'project-bench'],
  ['/blueprint', 'blueprint'],
  ['/contact-sheet', 'contact-sheet'],
  ['/edit-bay', 'edit-bay'],
  ['/folio', 'folio'],
  ['/switchboard', 'switchboard'],
]);
const path = window.location.pathname;
const direction = directions.get(path);
const study = STUDIES.find((name) => path === `/${name}`);
const design = DESIGN_ROUTES.find((name) => path === `/${name}`);
const flow = FLOW_STUDIES.find((name) => path === `/gallery/${name}`);
// The Gallery app is the product. Design explorations keep their routes; the previous UI lives at /classic.
const exploring = !!(direction || study || design || flow) || path === '/classic';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {exploring ? <App direction={direction} study={study} design={design} flow={flow} /> : <GalleryApp centeredZoom={path === '/library-centered'} />}
  </React.StrictMode>,
);
