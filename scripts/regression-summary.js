#!/usr/bin/env node
// Lee el JSON de Mochawesome (mergeado) y arma el resumen de la regresión semanal.
//
//   node scripts/regression-summary.js <mochawesome-final.json>            → imprime el resumen (markdown)
//   node scripts/regression-summary.js <mochawesome-final.json> --slack    → además postea en Slack
//
// Variables para --slack:
//   SLACK_BOT_TOKEN   bot token (xoxb) con chat:write, el bot tiene que estar en el canal
//   SLACK_CHANNEL_ID  canal destino (#klazify = C01JNH88D7D)
//   RUN_URL           link a la corrida de GitHub Actions
//   ARTIFACT_URL      (opcional) link directo al artifact del reporte
//
// Ojo: el texto no puede decir "se realizo el regression": el BI cuenta esa frase como aviso manual de QA.

const fs = require('fs');

const MANUAL_SUITE = 'Sin probar (manual)';
const MAX_FAILURES_LISTED = 15;

const collectTests = (suite, file, out) => {
  (suite.tests || []).forEach((test) => out.push({ ...test, file }));
  (suite.suites || []).forEach((child) => collectTests(child, file, out));
  return out;
};

const readTests = (path) => {
  if (!fs.existsSync(path)) {
    return { tests: [], missing: true };
  }
  const report = JSON.parse(fs.readFileSync(path, 'utf8'));
  const tests = [];
  (report.results || []).forEach((result) => {
    const file = (result.file || result.fullFile || '').replace(/^.*cypress\/e2e\//, '');
    collectTests(result, file, tests);
  });
  return { tests, missing: false };
};

const summarize = (tests) => {
  const passed = tests.filter((t) => t.pass);
  const failed = tests.filter((t) => t.fail);
  const notRun = tests.filter((t) => !t.pass && !t.fail);

  const manual = notRun.filter((t) => t.fullTitle.startsWith(MANUAL_SUITE));
  const blocked = notRun.filter((t) => !t.fullTitle.startsWith(MANUAL_SUITE));
  const blockedByFile = blocked.reduce((acc, t) => {
    acc[t.file] = (acc[t.file] || 0) + 1;
    return acc;
  }, {});

  return { passed, failed, notRun, manual, blockedByFile };
};

const todayAr = () =>
  new Date().toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'numeric', year: 'numeric' });

const firstLine = (text) => String(text || '').split('\n').find((line) => line.trim()) || '';

const buildText = ({ passed, failed, notRun, manual, blockedByFile }, { missing, runUrl, artifactUrl, slack }) => {
  const link = (url, label) => (slack ? `<${url}|${label}>` : `[${label}](${url})`);
  const bold = (text) => (slack ? `*${text}*` : `**${text}**`);
  const lines = [];

  lines.push(`${failed.length || missing ? ':x:' : ':white_check_mark:'} ${bold(`Regresión automática de Klazify — ${todayAr()}`)}`);

  if (missing) {
    lines.push('La corrida no generó resultados (Cypress no llegó a correr). Revisar el log.');
  } else {
    lines.push(`Pasaron: ${bold(passed.length)} · Fallaron: ${bold(failed.length)} · Sin probar: ${bold(notRun.length)}`);
  }

  if (failed.length) {
    lines.push('', bold('Fallaron:'));
    failed.slice(0, MAX_FAILURES_LISTED).forEach((t) => {
      const reason = firstLine(t.err && t.err.message).slice(0, 180);
      lines.push(`• ${t.fullTitle}${reason ? ` — _${reason}_` : ''}`);
    });
    if (failed.length > MAX_FAILURES_LISTED) {
      lines.push(`• …y ${failed.length - MAX_FAILURES_LISTED} más (ver el reporte)`);
    }
  }

  if (notRun.length) {
    lines.push('', bold('Sin probar:'));
    manual.forEach((t) => lines.push(`• ${t.title} (manual)`));
    Object.entries(blockedByFile).forEach(([file, count]) => {
      const why = file.includes('account_flows') ? 'faltan las credenciales de la cuenta QA' : 'no corrieron';
      lines.push(`• ${count} casos de \`${file}\`: ${why}`);
    });
  }

  if (runUrl) {
    lines.push('', `Corrida: ${link(runUrl, 'GitHub Actions')}${artifactUrl ? ` · Reporte: ${link(artifactUrl, 'artifact')}` : ''}`);
  }

  return lines.join('\n');
};

const postToSlack = async (text) => {
  const token = process.env.SLACK_BOT_TOKEN;
  const channel = process.env.SLACK_CHANNEL_ID;
  if (!token || !channel) {
    throw new Error('Faltan SLACK_BOT_TOKEN o SLACK_CHANNEL_ID para postear en Slack.');
  }
  const response = await fetch('https://slack.com/api/chat.postMessage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ channel, text, unfurl_links: false, unfurl_media: false })
  });
  const body = await response.json();
  if (!body.ok) {
    throw new Error(`Slack respondió ${body.error}`);
  }
  return body;
};

const main = async () => {
  const [path, ...flags] = process.argv.slice(2);
  if (!path) {
    console.error('Uso: node scripts/regression-summary.js <mochawesome-final.json> [--slack]');
    process.exit(2);
  }

  const { tests, missing } = readTests(path);
  const stats = summarize(tests);
  const options = { missing, runUrl: process.env.RUN_URL, artifactUrl: process.env.ARTIFACT_URL };

  const markdown = buildText(stats, { ...options, slack: false });
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
  }
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      `passed=${stats.passed.length}\nfailed=${stats.failed.length}\nnot_tested=${stats.notRun.length}\nmissing=${missing}\n`
    );
  }

  if (flags.includes('--slack')) {
    const posted = await postToSlack(buildText(stats, { ...options, slack: true }));
    console.log(`Posteado en Slack (${posted.channel}, ts ${posted.ts}).`);
  }
};

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
