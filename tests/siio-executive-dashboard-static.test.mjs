import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const dashboard = readFileSync(new URL('../src/siio/SiioDashboard.tsx', import.meta.url), 'utf8');
const executive = readFileSync(new URL('../src/siio/SiioExecutiveView.tsx', import.meta.url), 'utf8');
const board = readFileSync(new URL('../src/siio/SiioBoardDraftAction.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

assert.match(executive, /deriveSiioExecutiveSnapshot/, 'Dashboard must derive a period-aware executive snapshot');
assert.match(executive, /¿Las fuentes están al día\?|SiioFuentesAlDia/, 'Fuentes opens with who is late on which source (Fase 4, PR 6)');
assert.match(executive, /Periodo financiero/, 'Dashboard must label the financial period');
assert.match(executive, /<SiioNominaPorArea mes=\{torre\.torre\?\.mes_cerrado \|\| null\} \/>/, 'Payroll by area comes live from Avancys for the last closed month (2026-12-01), not from the June Excel');
assert.match(executive, /Alertas automáticas/, 'Dashboard must show derived management alerts, labelled as fixed rules');
assert.match(executive, /navigateSiioView\('seguimiento'/, 'Actionable executive controls must drill into tracking');
assert.equal((executive.match(/financialRows\.map/g) || []).length, 0, 'The Excel year-to-date grid left the Torre: Resultados shows it live (Fase 1 pruning)');
assert.match(executive, /useFollowups\(\)/, 'The Torre reads the follow-up register (Seguimiento gerencial) instead of the legacy tracking counters');
assert.match(dashboard, /SiioExecutiveView/, 'SIIO dashboard must compose the extracted executive view');
assert.match(dashboard, /SiioFollowupsView/, 'SIIO dashboard must compose the follow-up view');
assert.doesNotMatch(executive, /payroll.*cedula|nomina.*cedula/i, 'Dashboard must never render payroll IDs');
assert.doesNotMatch(executive, /salary|salario individual/i, 'Dashboard must never render individual salaries');
assert.match(executive, /siio-preliminary-notice/, 'Dashboard must expose a distinct preliminary notice element');
assert.match(executive, /Lectura preliminar/, 'Dashboard must disclose unvalidated readings in plain language');
assert.match(executive, /snapshot\.financialValidationStatus !== 'validado'/, 'The preliminary notice must be conditioned on the real validation status, not always shown');
assert.match(styles, /\.siio-executive-grid/, 'Executive dashboard layout styles must exist');
assert.match(styles, /\.siio-source-freshness/, 'Source freshness styles must exist');
assert.match(styles, /\.siio-insight-list/, 'F5 management insight styles must exist');

// Nómina por área (Avancys, 2026-12-01): una sola tabla del kit que se apila en el celular, solo agregados por área.
const nomina = readFileSync(new URL('../src/siio/SiioNominaPorArea.tsx', import.meta.url), 'utf8');
assert.equal((nomina.match(/datos\.areas\.map/g) || []).length, 1, 'Payroll renders its rows once: no duplicated desktop table and mobile cards');
assert.match(nomina, /<table className="siio-tabla apilable">[\s\S]*?datos\.areas\.map/, 'The payroll table stacks on narrow screens');
assert.match(nomina, /conGuardado<NominaPorArea>\(`\/api\/siio\/avancys\/nomina-por-area\?mes=/, 'First the saved calculation, then the live one');
assert.doesNotMatch(nomina, /cedula|cédula|salario/i, 'Payroll by area never renders IDs or individual salaries');
assert.doesNotMatch(executive, /payrollRows|payrollTotals/, 'The June Excel payroll table left the Torre');

assert.match(executive, /openFollowups\.filter\(item => isOverdue\(item, today\)\)/, 'Overdue counts come only from open follow-ups');

assert.match(dashboard, /Preparar informe de Junta/, 'SIIO header must expose the governed Board action');
assert.match(dashboard, /useState\(false\)/, 'The Board action must have local open state');
assert.match(dashboard, /setBoardDraftOpen\(true\)/, 'The Board action trigger must open the local draft');
assert.match(dashboard, /onClose=\{\(\) => setBoardDraftOpen\(false\)\}/, 'The Board action must close through local state');
assert.match(board, /Borrador sujeto a revisión humana/, 'Board output must disclose the human gate');
assert.match(board, /window\.print\(\)/, 'Board action must only print/export the local draft');
assert.doesNotMatch(board, /api\(|fetch\(|method:\s*['"]POST|method:\s*['"]PUT|method:\s*['"]PATCH|method:\s*['"]DELETE/, 'Board action must not call a persistent endpoint');
assert.match(board, /return null/, 'The closed Board action must render nothing');
assert.match(board, /role="dialog"/, 'Board surface must be a dialog');
assert.match(board, /aria-modal="true"/, 'Board dialog must be modal');
assert.match(board, /aria-labelledby="siio-board-title"/, 'Board dialog must have an accessible name');
assert.match(board, /Cerrar borrador de Junta/, 'Board dialog must provide an explicit close control');
assert.match(board, /event\.key === 'Escape'/, 'Board dialog must close on Escape');
assert.match(board, /focus\(\)/, 'Board dialog must receive focus when opened');
assert.match(board, /previouslyFocusedElement/, 'Board dialog must restore trigger focus after closing');
assert.match(board, /event\.key !== 'Tab'/, 'Board dialog must trap keyboard focus');
assert.match(board, /financialRows/, 'Board action must use the loaded financial snapshot');
assert.match(board, /payrollTotals/, 'Board action must render only payroll aggregates');
assert.match(board, /trackingItems/, 'Board action must show loaded management tracking');
assert.match(board, /recommendations/, 'Board action must show derived recommendations');
assert.match(board, /boardReports/, 'Board action must show existing Board reports');
assert.match(board, /boardSections/, 'Board action must show existing Board sections');
assert.doesNotMatch(board, /cedula|documento|salario individual|nombre completo/i, 'Board draft must not render payroll PII');

console.log('SIIO executive dashboard static contract OK');
