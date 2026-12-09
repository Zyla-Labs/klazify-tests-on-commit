// Sitio público de klazify.com: páginas que no necesitan cuenta, en desktop y mobile.

const PUBLIC_PAGES = [
  { path: '/', name: 'Home', check: () => cy.get('a[href*="/register"], a[href*="/login"]').should('exist') },
  { path: '/api-docs', name: 'API docs', check: () => cy.contains('h1, h2', /api/i).should('be.visible') },
  {
    path: '/login',
    name: 'Login',
    check: () => {
      cy.get('input#email').should('be.visible');
      cy.get('input#password').should('be.visible');
    }
  },
  {
    path: '/register',
    name: 'Registro',
    check: () => {
      cy.get('form input[name="email"]').should('be.visible');
      cy.get('form input[type="password"]').should('exist');
    }
  },
  { path: '/password/reset', name: 'Recuperar contraseña', check: () => cy.get('input[name="email"]').should('be.visible') }
];

['desktop', 'mobile'].forEach((viewport) => {
  describe(`Sitio público (${viewport})`, () => {
    beforeEach(() => {
      cy.prepareSite();
      cy.useViewport(viewport);
    });

    PUBLIC_PAGES.forEach((page) => {
      it(`${page.name} (${page.path}) carga sin errores y sin scroll horizontal`, () => {
        cy.visitSite(page.path);
        page.check();
        cy.assertNoHorizontalOverflow();
        cy.screenshot(`${viewport}/public${page.path === '/' ? '/home' : page.path}`, { capture: 'viewport' });
      });
    });
  });
});

describe('Sitio público: comportamiento', () => {
  beforeEach(() => {
    cy.prepareSite();
  });

  it('las páginas privadas mandan a login cuando no hay sesión', () => {
    ['/dashboard', '/api_usage', '/subscription-plans', '/account'].forEach((path) => {
      cy.siteRequest({ url: path, followRedirect: false }).then((response) => {
        expect(response.status, `${path}: status`).to.be.oneOf([301, 302]);
        expect(response.redirectedToUrl || response.headers.location, `${path}: redirect`).to.match(/\/login/);
      });
    });
  });

  it('login con credenciales inválidas muestra error y no entra', () => {
    cy.visitSite('/login');
    cy.get('input#email').type('regresion-automatica@example.com');
    cy.get('input#password').type('no-es-una-clave-valida', { log: false });
    cy.get('form[action*="/login"] button[type="submit"]').click();
    cy.location('pathname').should('eq', '/login');
    cy.contains(/credentials do not match|these credentials/i).should('be.visible');
  });

  it('el botón de Google arranca el OAuth de Google (sin loguearse)', () => {
    cy.siteRequest({ url: '/login/google', followRedirect: false }).then((response) => {
      expect(response.status).to.be.oneOf([301, 302]);
      expect(response.redirectedToUrl || response.headers.location).to.match(/^https:\/\/accounts\.google\.com\//);
    });
  });

  it('el registro tiene el captcha cargado', () => {
    cy.visitSite('/register');
    cy.get('.g-recaptcha, script[src*="recaptcha"]').should('exist');
  });

  it('el playground de API docs responde sin cuenta', () => {
    cy.intercept('POST', '**/api-docs/try').as('tryIt');
    cy.visitSite('/api-docs');
    cy.get('input.try-url-input[data-endpoint="/api/categorize"]')
      .closest('section')
      .within(() => {
        cy.get('button.try-btn').click();
      });
    cy.wait('@tryIt', { timeout: 60000 }).then(({ response }) => {
      // Sin cuenta son 3 llamadas por día por IP: un 429 es el límite, no una caída.
      expect(response.statusCode, 'status del playground').to.be.oneOf([200, 429]);
      if (response.statusCode === 200) {
        expect(response.body, 'respuesta del playground').to.have.property('domain');
      }
    });
    cy.get('input.try-url-input[data-endpoint="/api/categorize"]')
      .closest('section')
      .find('.try-result-pre')
      .should('not.be.empty');
  });
});
