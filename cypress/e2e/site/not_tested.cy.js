// Lo que la regresión manual cubre y no se puede automatizar sin pasos manuales.
// Quedan como pending para que el reporte y el mensaje de Slack los cuenten como "sin probar".
// Card para resolverlos: https://trello.com/c/OZEa2dZl

describe('Sin probar (manual)', () => {
  it.skip('pago real en Stripe: alta de plan, switch de plan (también estando en trial) y cancelación');
  it.skip('login con Google (cuenta real de Google)');
  it.skip('login con Facebook');
  it.skip('registro con captcha y verificación del email');
  it.skip('Soft Limit: activar, cambiar threshold y cobro de llamadas extra');
});
