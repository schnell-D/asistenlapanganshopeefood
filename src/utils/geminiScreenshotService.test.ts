import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_VISION_MODEL,
  buildScreenshotGenerateConfig,
  formatGeminiErrorDetails,
  resolveGeminiModel,
} from './geminiScreenshotService';

test('centralized Gemini model constant defaults to gemini-3.5-flash-lite and resolveGeminiModel respects settings', () => {
  assert.equal(DEFAULT_GEMINI_MODEL, 'gemini-3.5-flash-lite');
  assert.equal(GEMINI_VISION_MODEL, 'gemini-3.5-flash-lite');
  assert.equal(resolveGeminiModel(null), 'gemini-3.5-flash-lite');
  assert.equal(resolveGeminiModel({ geminiModel: '' }), 'gemini-3.5-flash-lite');
  assert.equal(resolveGeminiModel({ geminiModel: '  ' }), 'gemini-3.5-flash-lite');
  assert.equal(
    resolveGeminiModel({ geminiModel: 'gemini-4-hydrogen' }),
    'gemini-4-hydrogen'
  );
});

test('buildScreenshotGenerateConfig sets MINIMAL thinkingLevel and omits thinkingBudget, penalties, and custom sampling', () => {
  const cfg = buildScreenshotGenerateConfig('test prompt', {
    type: 'object',
    properties: { jenisLayar: { type: 'string' } },
  }) as Record<string, unknown>;

  assert.deepEqual(cfg.thinkingConfig, { thinkingLevel: 'MINIMAL' });
  assert.equal('thinkingBudget' in (cfg.thinkingConfig as Record<string, unknown>), false);
  assert.equal('thinking_budget' in (cfg.thinkingConfig as Record<string, unknown>), false);
  assert.equal('temperature' in cfg, false);
  assert.equal('topK' in cfg, false);
  assert.equal('topP' in cfg, false);
  assert.equal('frequencyPenalty' in cfg, false);
  assert.equal('presencePenalty' in cfg, false);
  assert.equal('frequency_penalty' in cfg, false);
  assert.equal('presence_penalty' in cfg, false);
});

test('formatGeminiErrorDetails turns 404 / NOT_FOUND raw JSON into friendly message with Pengaturan shortcut', () => {
  const raw404 = new Error(
    '{"error":{"code":404,"message":"models/gemini-2.5-flash is no longer available to new users","status":"NOT_FOUND"}}'
  );
  const res = formatGeminiErrorDetails(raw404, true);
  assert.equal(
    res.message,
    'Model Gemini tidak tersedia. Ganti nama model di Pengaturan.'
  );
  assert.equal(res.suggestSettings, true);
  assert.equal(res.isNotFound, true);
  assert.equal(res.message.includes('{'), false);

  const obj404 = { status: 404, message: 'Entity not found' };
  const resObj = formatGeminiErrorDetails(obj404, true);
  assert.equal(
    resObj.message,
    'Model Gemini tidak tersedia. Ganti nama model di Pengaturan.'
  );
  assert.equal(resObj.suggestSettings, true);

  // Server 503 missing key points to Settings > Secrets cleanly without suggestSettings form
  const res503 = formatGeminiErrorDetails({ status: 503, message: 'MISSING_SERVER_API_KEY' }, true);
  assert.equal(res503.suggestSettings, false);
  assert.ok(res503.message.includes('Settings > Secrets'));

  // Unknown raw JSON error must never leak raw JSON
  const unknownJson = new Error('{"error":{"code":500,"status":"INTERNAL","message":"boom"}}');
  const resUnknown = formatGeminiErrorDetails(unknownJson, true);
  assert.equal(resUnknown.message.includes('{'), false);
  assert.equal(resUnknown.message.includes('"error"'), false);
});
