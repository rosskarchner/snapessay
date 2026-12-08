/*
  Runs axe-core (automated accessibility checks) in a page driven over the
  Chrome DevTools Protocol. Used by the smoke test, the end-to-end test and
  scripts/a11y-audit.js.

    const { axe } = require('./axe');
    const violations = await axe(page);   // page has send(method, params)

  Checks WCAG 2.0, 2.1 and 2.2 levels A and AA, plus axe's best practices.
  Returns [{ id, impact, help, nodes: [{ target, summary }] }].
*/
'use strict';
const fs = require('fs');

const SOURCE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function evaluate(page, expression) {
  const r = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('axe: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
  return r.result.value;
}

async function axe(page, opts) {
  // DevTools-injected scripts are not subject to the page's Content-Security-Policy.
  if (!(await evaluate(page, 'typeof window.axe === "object"'))) await evaluate(page, SOURCE);
  const options = JSON.stringify({ runOnly: { type: 'tag', values: TAGS }, resultTypes: ['violations'], rules: (opts && opts.rules) || {} });
  return evaluate(page, `(async () => {
    const r = await axe.run(document, ${options});
    return r.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help,
      nodes: v.nodes.map((n) => ({ target: n.target.join(' '), summary: (n.failureSummary || '').replace(/\\s+/g, ' ').slice(0, 300) }))
    }));
  })()`);
}

// One line per violation, for test output.
function describe(violations) {
  return violations.map((v) => `${v.impact}: ${v.id} (${v.help}) at ${v.nodes.slice(0, 3).map((n) => n.target).join(', ')}${v.nodes.length > 3 ? ` and ${v.nodes.length - 3} more` : ''}`);
}

module.exports = { axe, describe };
