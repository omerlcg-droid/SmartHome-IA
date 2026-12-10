/**
 * Navegación del módulo Dormitorio dentro de SmartHome IA.
 * El dormitorio está en /Habitaciones/Dormitorio/ y el perfil de espacios
 * permanece en la página principal /index.html#habitaciones.
 */
const homeLink = document.querySelector('[data-route="home"]');
const spacesLink = document.querySelector('[data-route="spaces"]');

const routes = Object.freeze({
  home: homeLink?.href || new URL('../../../index.html', import.meta.url).href,
  spaces: spacesLink?.href || `${new URL('../../../index.html', import.meta.url).href}#habitaciones`
});

export function navigateHome() {
  window.location.assign(routes.home);
}

export function navigateSpaces() {
  window.location.assign(routes.spaces);
}

// API sencilla para otros módulos JavaScript del proyecto.
window.SmartHomeNavigation = Object.freeze({
  home: navigateHome,
  spaces: navigateSpaces,
  routes
});

for (const link of document.querySelectorAll('[data-route]')) {
  link.addEventListener('click', (event) => {
    // Mantiene Cmd/Ctrl+click y clic central con el comportamiento nativo.
    if (event.ctrlKey || event.metaKey || event.button !== 0) return;
    event.preventDefault();
    if (link.dataset.route === 'home') navigateHome();
    if (link.dataset.route === 'spaces') navigateSpaces();
  });
}
