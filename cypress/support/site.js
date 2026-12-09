// Helpers para los specs del sitio (cypress/e2e/site).
//
// - Cloudflare pide JS challenge a los bots en casi todo el sitio. La regla tiene una excepción para
//   el header `zyla-cypress-test: true`, así que se lo agregamos a cada request a klazify.com.
// - Bloqueamos analytics de terceros (GA/Ads, HubSpot, etc.) y los eventos de producto propios
//   para que la regresión semanal no ensucie visitas ni funnels.

const BYPASS_HEADERS = { 'zyla-cypress-test': 'true' };

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 }
};

const THIRD_PARTY_HOSTS = [
  /googletagmanager\.com$/,
  /google-analytics\.com$/,
  /googleadservices\.com$/,
  /doubleclick\.net$/,
  /hs-scripts\.com$/,
  /hs-analytics\.net$/,
  /hubspot\.com$/,
  /hsforms\.com$/,
  /hscollectedforms\.net$/,
  /hs-banner\.com$/,
  /usemessages\.com$/,
  /facebook\.(net|com)$/,
  /clarity\.ms$/,
  /hotjar\.com$/
];

const qaCredentials = () => ({
  email: Cypress.env('KLAZIFY_QA_EMAIL'),
  password: Cypress.env('KLAZIFY_QA_PASSWORD')
});

const hasQaCredentials = () => {
  const { email, password } = qaCredentials();
  return Boolean(email && password);
};

Cypress.klazifySite = { BYPASS_HEADERS, VIEWPORTS, hasQaCredentials };

// Errores JS de scripts de terceros (chat, ads) no tienen que tirar la regresión.
// Se loguean para verlos en el reporte.
Cypress.on('uncaught:exception', (err) => {
  // eslint-disable-next-line no-console
  console.warn('[site] uncaught exception ignorada:', err && err.message);
  return false;
});

Cypress.Commands.add('prepareSite', () => {
  cy.intercept({ hostname: /(^|\.)klazify\.com$/ }, (req) => {
    req.headers['zyla-cypress-test'] = 'true';
  });
  cy.intercept({ method: 'POST', url: '**/product-events/**' }, { statusCode: 204, body: '' });
  THIRD_PARTY_HOSTS.forEach((hostname) => {
    cy.intercept({ hostname }, { statusCode: 204, body: '' });
  });
});

Cypress.Commands.add('visitSite', (path, options = {}) => {
  cy.visit(path, { ...options, headers: { ...BYPASS_HEADERS, ...(options.headers || {}) } });
  cy.title().should('not.match', /just a moment|attention required/i);
});

Cypress.Commands.add('siteRequest', (options) => {
  return cy.request({
    failOnStatusCode: false,
    ...options,
    headers: { ...BYPASS_HEADERS, ...(options.headers || {}) }
  });
});

Cypress.Commands.add('useViewport', (name) => {
  const viewport = VIEWPORTS[name];
  cy.viewport(viewport.width, viewport.height);
});

// La página no tiene scroll horizontal (layout roto en mobile).
Cypress.Commands.add('assertNoHorizontalOverflow', () => {
  cy.window().then((win) => {
    const doc = win.document.documentElement;
    const overflow = doc.scrollWidth - win.innerWidth;
    expect(overflow, `scroll horizontal (${doc.scrollWidth}px de contenido en ${win.innerWidth}px)`).to.be.at.most(1);
  });
});

Cypress.Commands.add('qaLogin', () => {
  const { email, password } = qaCredentials();
  cy.session(
    ['klazify-qa', email],
    () => {
      cy.prepareSite();
      cy.visitSite('/login');
      cy.get('form[action*="/login"] input#email').type(email, { log: false });
      cy.get('form[action*="/login"] input#password').type(password, { log: false });
      cy.get('form[action*="/login"] button[type="submit"]').click();
      cy.location('pathname', { timeout: 30000 }).should('not.eq', '/login');
    },
    {
      validate() {
        cy.siteRequest({ url: '/api_usage', followRedirect: false })
          .its('status')
          .should('eq', 200);
      }
    }
  );
});
