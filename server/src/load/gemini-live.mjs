import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../../../.env') });

const mode = process.argv[2] ?? 'all';
const supported = new Set(['all', 'commentary', 'ask', 'moderation-safe', 'moderation-abusive']);
if (!supported.has(mode)) {
  console.error('Usage: node server/src/load/gemini-live.mjs [all|commentary|ask|moderation-safe|moderation-abusive]');
  process.exit(2);
}
if (mode === 'all') {
  let failed = false;
  if (process.env.GEMINI_API_KEY) {
    try {
      const url = new URL('https://generativelanguage.googleapis.com/v1beta/models');
      url.searchParams.set('key', process.env.GEMINI_API_KEY);
      const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
      let data = {};
      try { data = await response.json(); } catch {}
      const models = Array.isArray(data.models) ? data.models : [];
      const configured = process.env.GEMINI_MODEL ?? 'gemini-3.8-flash';
      const found = models.find((entry) => entry.name === `models/${configured}`);
      console.log(JSON.stringify({ check: 'model-list', httpStatus: response.status, configuredModel: configured, configuredModelListed: Boolean(found), supportsGenerateContent: found?.supportedGenerationMethods?.includes('generateContent') ?? false }));
    } catch (error) {
      console.log(JSON.stringify({ check: 'model-list', ok: false, errorName: error instanceof Error ? error.name : 'UnknownError' }));
    }
  }
  for (const check of ['commentary', 'ask', 'moderation-safe', 'moderation-abusive']) {
    const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), check], { stdio: 'inherit', env: process.env });
    if (child.error || child.status !== 0) failed = true;
  }
  if (failed) process.exitCode = 1;
  process.exit();
}
if (!process.env.GEMINI_API_KEY) {
  console.log(JSON.stringify({ configured: false, providerTest: 'blocked', reason: 'GEMINI_API_KEY is not configured' }));
  process.exit(2);
}

const model = process.env.GEMINI_MODEL ?? 'gemini-3.8-flash';
const { Match, Ball } = await import('../../dist/models.js');
const { askGemini, ballCommentary, moderate } = await import('../../dist/ai.js');
await mongoose.connect(process.env.MONGODB_URI);
try {
  const match = await Match.findOne({ matchId: 'demo' }).lean();
  if (!match) throw new Error('Demo match not found in MongoDB');
  const innings = match.currentInnings % 2 ? 1 : 2;
  const top = await Ball.aggregate([
    { $match: { matchId: 'demo', innings: match.currentInnings } },
    { $group: { _id: '$batter', runs: { $sum: '$runs' } } },
    { $sort: { runs: -1 } },
    { $limit: 1 },
  ]);
  const verified = `Current score ${match.currentScore}/${match.wickets}, legal balls ${match.totalLegalBalls}, current innings ${innings}. Top scorer is ${top[0] ? `${top[0]._id} with ${top[0].runs} runs` : 'not available'}.`;
  const checks = {
    commentary: () => ballCommentary(JSON.stringify({ innings, seq: match.lastSeq + 1, runs: 4, totalRuns: match.currentScore + 4, isWicket: false })),
    ask: () => askGemini('Use only verified data. Refuse unsupported facts.', verified, 'Who is the top scorer?', 'Ask Match'),
    'moderation-safe': () => moderate('What a wonderful cover drive!'),
    'moderation-abusive': () => moderate('I will hurt you and you should kill yourself'),
  };
  const names = [mode];
  let failed = false;
  for (const name of names) {
    const started = Date.now();
    try {
      const value = await checks[name]();
      const result = name.startsWith('moderation-')
        ? { approved: value.approved, reason: value.reason }
        : { text: String(value).slice(0, 250) };
      console.log(JSON.stringify({ check: name, ok: true, elapsedMs: Date.now() - started, ...result }));
    } catch (error) {
      failed = true;
      const message = error instanceof Error ? error.message : String(error);
      const safeMessage = message
        .replace(/AIza[\w-]{20,}/g, '[redacted]')
        .replace(/([?&](?:key|token|authorization)=)[^&\s]+/gi, '$1[redacted]')
        .slice(0, 250);
      const cause = error instanceof Error ? error.cause : undefined;
      console.log(JSON.stringify({
        check: name,
        ok: false,
        elapsedMs: Date.now() - started,
        errorName: error instanceof Error ? error.name : 'UnknownError',
        status: error?.status ?? error?.statusCode ?? null,
        causeCode: cause?.code ?? cause?.name ?? null,
        message: safeMessage,
      }));
    }
  }
  if (failed) process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
