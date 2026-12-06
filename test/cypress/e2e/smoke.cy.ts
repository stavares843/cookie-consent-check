// Smoke test of the Cypress commands against the same fixture sites the Playwright suite uses.
const GA = ['google-analytics', 'google-tag-manager'];

const FAKES: [hostname: string, file: string][] = [
  ['www.googletagmanager.com', 'gtag.js'],
  ['connect.facebook.net', 'fbevents.js'],
  ['static.hotjar.com', 'hotjar.js'],
];

beforeEach(() => {
  // Handlers defined later run first: the watcher records, then a stub answers, so nothing leaves the machine.
  cy.intercept({ hostname: /^(?!127\.0\.0\.1$|localhost$)/ }, (req) => req.reply({ statusCode: 204, body: '' }));
  for (const [hostname, file] of FAKES) {
    // A .js fixture is evaluated as an object, so the script is read as text instead.
    cy.readFile(`test/site/public/trackers/${file}`).then((body: string) => {
      cy.intercept({ hostname }, { body, headers: { 'content-type': 'text/javascript' } });
    });
  }
  cy.watchTrackers();
});

describe('cookie-consent-check in Cypress', () => {
  it('compliant site: nothing before a choice, nothing after deny all', () => {
    cy.visit('/uc-v3');
    cy.waitForCmp().should('equal', 'usercentrics');
    cy.expectNoTrackers();
    cy.consent('denyAll');
    cy.expectNoTrackers().its('vendors').should('have.length', 0);
  });

  it('compliant site: accepting one service loads only that vendor', () => {
    cy.visit('/uc-v3');
    cy.consent('accept', ['Google Analytics']);
    cy.expectNoTrackers({ allow: GA, require: ['google-analytics'] }).then((report) => {
      expect(report.vendors.map((v) => v.id)).to.deep.equal(GA);
    });
  });

  it('Cookiebot statistics loads GA only', () => {
    cy.visit('/cookiebot');
    cy.consent('accept', ['statistics']);
    cy.expectNoTrackers({ allow: GA, require: ['google-analytics'] });
  });

  it('GA fired before consent fails with the report', (done) => {
    cy.on('fail', (err: Error) => {
      expect(err.message).to.contain('Google Analytics active before any consent choice');
      expect(err.message).to.contain('cookie   _ga  (127.0.0.1)');
      done();
    });
    cy.visit('/uc-v3-ga-before-consent');
    cy.waitForCmp();
    cy.expectNoTrackers();
  });

  it('a pixel that loads on reject all fails', (done) => {
    cy.on('fail', (err: Error) => {
      expect(err.message).to.contain('Meta Pixel active after denyAll without being allowed');
      done();
    });
    cy.visit('/onetrust-deny-leak');
    cy.consent('denyAll');
    cy.expectNoTrackers();
  });
});
