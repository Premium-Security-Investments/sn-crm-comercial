import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const main = readFileSync('src/main.tsx', 'utf8');
const dashboard = readFileSync('src/siio/SiioDashboard.tsx', 'utf8');
const navigation = readFileSync('src/siio/SiioNavigation.tsx', 'utf8');

for (const label of ['Resumen ejecutivo', 'Seguimiento gerencial']) {
  assert.match(navigation, new RegExp(label));
}
assert.doesNotMatch(navigation, /F1-F6|Registro F2|Archivo F4|Razonamiento F5|Modo Junta/);
assert.match(dashboard, /api<SiioBootstrapPayload>\('\/api\/siio\/bootstrap'\)/);
assert.match(dashboard, /window\.addEventListener\('hashchange'/);
// Gestión y el directivo de solo consulta ven la vista gerencial completa; junta sólo su vista publicada.
assert.match(dashboard, /isDirectiveViewerRole\(currentProfile\.role\)/);
assert.match(main, /import \{ SiioDashboard \} from '\.\/siio\/SiioDashboard';/);
assert.match(main, /if \(route\.page === 'siio'\) return <SiioDashboard currentProfile=\{data\.currentProfile\} \/>/);
assert.doesNotMatch(main, /function SiioDashboard\(/);

const executive = readFileSync('src/siio/SiioExecutiveView.tsx', 'utf8');
assert.match(executive, /period/);
// El filtro de área de nómina salió el 2026-12-01: la nómina por área viene de Avancys con todas las áreas del mes.
assert.match(executive, /SiioNominaPorArea/);
assert.match(executive, /navigateSiioView\('seguimiento'/);
assert.doesNotMatch(navigation, /Fuentes e inteligencia|'agentes'/, 'Fuentes y Agentes salen de la Torre (Juan 2026-10-11)');
assert.doesNotMatch(dashboard, /global.*filter/i);

// Las vistas viejas de Fuentes e inteligencia y de seguimiento por frentes ya no se montan: se borraron (limpieza de la
// Fase 4). Fuentes vive en la pestaña «Fuentes y detalle» y el seguimiento en Seguimiento gerencial.
assert.equal(existsSync('src/siio/SiioSourcesIntelligenceView.tsx'), false);
assert.equal(existsSync('src/siio/SiioManagementTrackingView.tsx'), false);
const agents = readFileSync('src/siio/SiioAgentsView.tsx', 'utf8');
for (const marker of ['Propósito', 'Responsable institucional', 'Estado', 'Fuentes autorizadas', 'Acciones permitidas', 'Acciones prohibidas', 'Revisión humana obligatoria', 'Regla de auditoría', 'Siguiente gate', 'Sin escritura automática en producción']) {
  assert.match(agents, new RegExp(marker));
}
assert.match(agents, /SIIO_AGENT_CATALOG/);
assert.match(agents, /const STATUS_LABELS/);
assert.match(agents, /piloto: 'Piloto controlado'/);
assert.match(agents, /operativo_parcial: 'Operación parcial'/);
assert.match(agents, /const FRONT_LABELS/);
assert.match(agents, /F1: 'Comercial'/);
assert.match(agents, /F2: 'Finanzas'/);
assert.doesNotMatch(agents, />\{agent\.id\}</);
assert.match(agents, /Agente funcional de SIIO/);
assert.match(agents, /STATUS_LABELS\[agent\.status\]/);
assert.match(agents, /agentStatusLabel\(status\)/);
assert.match(agents, /agent\.authorized_fronts\.map\(front => FRONT_LABELS\[front\]/);
assert.equal((agents.match(/<select/g) || []).length, 2, 'agents must expose only status and institutional-owner filters');
assert.match(agents, /routeState\.filters\.status/);
assert.match(agents, /routeState\.filters\.owner/);
assert.doesNotMatch(agents, /AGT-004|Asistente de Junta|\bonClick\b|\bapi\b/);
assert.doesNotMatch(dashboard, /SiioSourcesIntelligenceView|SiioAgentsView/, 'la Torre ya no monta Fuentes ni Agentes');

const css = readFileSync('src/siio/siio.css', 'utf8');
for (const selector of ['.siio-dashboard .siio-navigation', '.siio-dashboard .siio-navigation button:focus-visible', '.siio-dashboard .siio-view-filters', '.siio-dashboard .siio-table-wrap', '.siio-board-dialog', '.siio-board-backdrop', '@media(max-width:760px)']) {
  assert.ok(css.includes(selector), `missing SIIO CSS selector: ${selector}`);
}
assert.match(css, /overflow-x:auto/, 'SIIO wide tables must retain horizontal scroll');
assert.match(css, /max-height:calc\(100vh - 32px\)/, 'Board dialog must fit desktop viewport');
assert.match(css, /max-height:calc\(100vh - 16px\)/, 'Board dialog must fit mobile viewport');
assert.match(dashboard, /import '\.\/siio\.css';/, 'SIIO dashboard must import its isolated stylesheet once');
assert.doesNotMatch(css, /(^|\n)\s*\.sidebar\b|(^|\n)\s*\.topbar-menu-toggle\b|(^|\n)\s*\.pagination\b|(^|\n)\s*\.tender-/m, 'SIIO stylesheet must not override CRM shell, pagination, or tender styles');

console.log('SIIO managerial navigation shell contract OK');
