import { Chart, registerables } from '../.tools/node_modules/chart.js/dist/chart.js';
import { plotData } from './assessment.mjs';

Chart.register(...registerables);
Chart.defaults.font.family = 'Aptos, Trebuchet MS, sans-serif';
Chart.defaults.font.size = 10;
Chart.defaults.color = '#6b7579';
Chart.defaults.borderColor = '#e8eded';
const charts = new Map();
const colors = { green: '#176d52', coral: '#bd5b58', gold: '#b48025', ink: '#364950', pale: '#dae3de' };

export function destroyPlots() {
  for (const chart of charts.values()) chart.destroy();
  charts.clear();
}

function options(xTitle, yTitle) {
  return { responsive: true, maintainAspectRatio: false, animation: false,
    interaction: { intersect: false, mode: 'index' },
    plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 3, padding: 14, usePointStyle: false } }, tooltip: { backgroundColor: '#202a2d', padding: 10 } },
    scales: {
      x: { title: { display: true, text: xTitle }, grid: { display: false }, ticks: { maxTicksLimit: 7, maxRotation: 0 } },
      y: { beginAtZero: true, title: { display: true, text: yTitle }, ticks: { precision: 0, maxTicksLimit: 6 } },
    },
  };
}

export function renderPlots(result, assessment) {
  destroyPlots();
  const data = plotData(result, assessment);
  const add = (id, configuration) => {
    const canvas = document.getElementById(`plot-${id}`);
    if (canvas) charts.set(id, new Chart(canvas, configuration));
  };
  const outlookOptions = options('Stars SUN removes from DOV', 'Stars remaining');
  outlookOptions.scales.x.type = 'linear';
  outlookOptions.scales.x.min = 0;
  outlookOptions.scales.x.max = assessment.start.us;
  outlookOptions.scales.y.max = Math.max(assessment.start.us, assessment.start.them);
  add('outlook', { type: 'line', data: { datasets: [
    { label: 'DOV remaining', data: data.outlook.map((point) => ({ x: point.losses, y: point.dov })), borderColor: colors.green, borderWidth: 2, pointRadius: 0 },
    { label: 'SUN remaining', data: [{ x: 0, y: assessment.sunRemaining }, { x: assessment.start.us, y: assessment.sunRemaining }], borderColor: colors.gold, borderWidth: 2, borderDash: [5, 4], pointRadius: 0 },
    { type: 'scatter', label: 'Selected scenario', data: assessment.lost === null ? [] : [{ x: assessment.lost, y: assessment.dovRemaining }], backgroundColor: colors.ink, pointRadius: 5, pointHoverRadius: 7 },
  ] }, options: outlookOptions });
  add('stars', { type: 'bar', data: { labels: data.phases.map((phase) => `SH${phase.stronghold}`), datasets: [
    { label: 'Removed', data: data.phases.map((phase) => phase.starsRemoved), backgroundColor: colors.green, borderRadius: 2 },
    { label: 'Still standing', data: data.phases.map((phase) => phase.starsRemaining), backgroundColor: colors.gold, borderRadius: 2 },
  ] }, options: { ...options('All SUN strongholds', 'Stars'), scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } } } });
  const progressOptions = options('Global attack order', 'Hearts removed');
  progressOptions.scales.x.type = 'linear';
  progressOptions.scales.y1 = { position: 'right', beginAtZero: true, title: { display: true, text: 'Stars removed' }, grid: { drawOnChartArea: false }, ticks: { precision: 0, maxTicksLimit: 6 } };
  add('progress', { type: 'line', data: { datasets: [
    { label: 'Hearts removed', data: data.progress.map((point) => ({ x: point.order, y: point.hearts })), borderColor: colors.coral, borderWidth: 2, pointRadius: 0 },
    { label: 'Stars removed', data: data.progress.map((point) => ({ x: point.order, y: point.stars })), borderColor: colors.gold, borderWidth: 2, pointRadius: 0, stepped: 'after', yAxisID: 'y1' },
  ] }, options: progressOptions });
  add('attacks', { type: 'bar', data: { labels: data.phases.map((phase) => `SH${phase.stronghold}`), datasets: [
    { label: 'Heart-removing wins', data: data.phases.map((phase) => phase.wins), backgroundColor: colors.green, borderRadius: 2 },
    { label: 'Morale-reduction losses', data: data.phases.map((phase) => phase.losses), backgroundColor: colors.coral, borderRadius: 2 },
  ] }, options: { ...options('SUN stronghold', 'Attacks spent'), scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } } } });
  if (document.getElementById('plot-comparison') && result.counterattack) add('comparison', { type: 'bar', data: { labels: data.phases.map((phase) => `SH${phase.stronghold}`), datasets: [
    { label: 'DOV removes SUN stars', data: data.phases.map((phase) => phase.starsRemoved), backgroundColor: colors.green, borderRadius: 2 },
    { label: 'SUN removes DOV stars', data: data.phases.map((phase) => result.counterattack.enemies.filter((enemy) => enemy.stronghold === phase.stronghold && enemy.hearts > 0 && enemy.remaining === 0).reduce((sum, enemy) => sum + enemy.stars, 0)), backgroundColor: colors.coral, borderRadius: 2 },
  ] }, options: options('Defending stronghold', 'Stars removed') });
}

export function plotImage(id) {
  const chart = charts.get(id);
  return chart ? chart.toBase64Image() : null;
}

export function renderAttemptPlots(result) {
  destroyPlots();
  const runs = (result.attemptedPlans ?? []).filter((run) => !run.duplicateOf);
  const frequencies = new Map();
  for (const run of runs) frequencies.set(run.stars, (frequencies.get(run.stars) ?? 0) + 1);
  const stars = [...frequencies.keys()].sort((left, right) => left - right);
  const histogram = document.getElementById('plot-run-distribution');
  if (histogram) charts.set('run-distribution', new Chart(histogram, { type: 'bar', data: {
    labels: stars.map(String), datasets: [{ label: 'Distinct attempted orders', data: stars.map((value) => frequencies.get(value)), backgroundColor: colors.green, borderRadius: 2 }],
  }, options: options('Stars removed', 'Distinct attempted orders') }));
  const scatter = document.getElementById('plot-run-cost');
  if (scatter) charts.set('run-cost', new Chart(scatter, { type: 'scatter', data: { datasets: [
    { label: 'Other attempted orders', data: runs.filter((run) => run.id !== result.recommendedRunId).map((run) => ({ x: run.attacks, y: run.stars, label: `${run.id}: ${run.label}` })), backgroundColor: colors.gold, pointRadius: 4 },
    { label: 'Recommended', data: runs.filter((run) => run.id === result.recommendedRunId).map((run) => ({ x: run.attacks, y: run.stars, label: run.label })), backgroundColor: colors.green, pointRadius: 7 },
  ] }, options: { ...options('Attacks spent', 'Stars removed'), plugins: { ...options('', '').plugins, tooltip: { callbacks: { label: (context) => `${context.raw.label}: ${context.raw.y} stars / ${context.raw.x} attacks` } } } } }));
}