// Flujos con cuenta QA (plan free, email verificado). Necesita KLAZIFY_QA_EMAIL y KLAZIFY_QA_PASSWORD.
// Sin esas variables los casos quedan como "sin probar" (pending), no como fallidos.
//
// Nada de esto cambia la cuenta: no paga, no cambia de plan, no resetea la API key ni toca el Soft Limit.

// Plan anual: no entra al free trial y no dispara el mail de descuento por checkout abandonado.
const CHECKOUT_PLAN = 'new_pro_yearly';

const LOGGED_PAGES = [
  {
    path: '/api-docs',
    name: 'Dashboard (API docs con sesión)',
    check: () => cy.get('input.try-url-input[data-endpoint="/api/categorize"]').should('exist')
  },
  {
    path: '/api_usage',
    name: 'Usage',
    check: () => {
      cy.contains('h1', 'Usage').should('be.visible');
      cy.contains('h2', 'Your API Key').should('exist');
      cy.get('#usage-api-key-display').invoke('text').should('match', /\S{6,}/);
      cy.contains('h2', 'This Month').should('exist');
    }
  },
  {
    path: '/subscription-plans',
    name: 'Subscription Plans',
    check: () => cy.contains('h1', 'Subscription Plans').should('be.visible')
  },
  {
    path: '/account',
    name: 'Account Settings',
    check: () => {
      cy.contains('h1', 'Account Settings').should('be.visible');
      cy.contains('h2', 'Profile').should('exist');
      cy.contains('h2', 'Change Password').should('exist');
    }
  }
];

function skipWithoutCredentials() {
  if (!Cypress.klazifySite.hasQaCredentials()) {
    this.skip();
  }
}

describe('Cuenta QA: login y dashboard', () => {
  before(skipWithoutCredentials);

  beforeEach(() => {
    cy.prepareSite();
    cy.qaLogin();
  });

  it('login con email entra y /dashboard lleva a API docs', () => {
    cy.visitSite('/dashboard');
    cy.location('pathname').should('eq', '/api-docs');
    cy.get('a[href*="logout"], form[action*="logout"]').should('exist');
  });

  it('playground: "Try it" de /api/categorize devuelve resultado', () => {
    cy.intercept('POST', '**/api-docs/try').as('tryIt');
    cy.visitSite('/api-docs');
    cy.get('input.try-url-input[data-endpoint="/api/categorize"]')
      .closest('section')
      .within(() => {
        cy.get('button.try-btn').click();
      });
    cy.wait('@tryIt', { timeout: 60000 }).then(({ response }) => {
      expect(response.statusCode, 'status del playground (429 = la cuenta QA ya usó las 3 llamadas de hoy)').to.eq(200);
      expect(response.body).to.have.property('domain');
    });
    cy.get('input.try-url-input[data-endpoint="/api/categorize"]')
      .closest('section')
      .find('.try-result-pre')
      .should('contain.text', 'domain');
  });

  it('billing (lectura): /billing con plan free vuelve a Subscription Plans', () => {
    cy.visitSite('/billing');
    cy.location('pathname').should('eq', '/subscription-plans');
    cy.contains('h1', 'Subscription Plans').should('be.visible');
  });

  it('el checkout de Stripe abre (sin pagar)', () => {
    cy.siteRequest({ url: `/stripeCheckout?plan=${CHECKOUT_PLAN}`, followRedirect: false }).then((response) => {
      const location = response.redirectedToUrl || response.headers.location || '';
      // Si la cuenta QA tuviera plan pago, esto redirige a payment_get (cambio de plan). No lo seguimos.
      expect(location, 'la cuenta QA tiene que estar en plan free').not.to.match(/payment_get/);
      expect(response.status, 'status').to.be.oneOf([302, 303]);
      expect(location, 'redirect a Stripe Checkout').to.match(/^https:\/\/checkout\.stripe\.com\//);

      cy.request({ url: location, failOnStatusCode: false }).its('status').should('eq', 200);
    });
  });
});

['desktop', 'mobile'].forEach((viewport) => {
  describe(`Cuenta QA: pantallas (${viewport})`, () => {
    before(skipWithoutCredentials);

    beforeEach(() => {
      cy.prepareSite();
      cy.qaLogin();
      cy.useViewport(viewport);
    });

    LOGGED_PAGES.forEach((page) => {
      it(`${page.name} (${page.path}) carga sin scroll horizontal`, () => {
        cy.visitSite(page.path);
        cy.location('pathname').should('eq', page.path);
        page.check();
        cy.assertNoHorizontalOverflow();
        cy.screenshot(`${viewport}/cuenta${page.path}`, { capture: 'viewport' });
      });
    });
  });
});
