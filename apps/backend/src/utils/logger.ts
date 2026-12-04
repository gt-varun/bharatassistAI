import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
      'phone',
      'body.phone',
      'req.body.phone',
      'income',
      'incomeMax',
      'incomeBand',
      'disabilityStatus',
      'parentIncomeTaxPayer',
      'prompt',
      'rawPrompt',
      'aiResponse',
      '*.phone',
      '*.income',
      '*.disabilityStatus',
      '*.parentIncomeTaxPayer'
    ],
    censor: '[REDACTED_PII]'
  }
});
