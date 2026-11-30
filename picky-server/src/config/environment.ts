import Joi from 'joi';
import { DEFAULT_CORS_ORIGINS } from './cors';

const schema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  DATABASE_URL: Joi.string().required(),
  DB_POOL_MAX: Joi.number().integer().min(1).max(50).default(10),
  DB_SSL: Joi.string().valid('require', 'disable').default('require'),
  JWT_SECRET: Joi.string().min(32).required(),
  ACCESS_TOKEN_TTL_S: Joi.number().integer().min(60).default(900),
  REFRESH_TOKEN_TTL_DAYS: Joi.number().integer().min(1).default(30),
  DEV_PICKER_PASSWORD: Joi.string().min(10).max(128),
  DEV_ADMIN_EMAIL: Joi.string()
    .email({ tlds: false })
    .lowercase()
    .default('admin@picky.fi'),
  DEV_ADMIN_PASSWORD: Joi.string().min(10).max(128),
  MAIL_MODE: Joi.string().valid('console', 'resend').default('console'),
  RESEND_API_KEY: Joi.string().allow('').default(''),
  MAIL_FROM: Joi.string().allow('').default(''),
  APP_PUBLIC_URL: Joi.string().uri().default('http://localhost:3000'),
  APP_MIN_SUPPORTED_VERSION: Joi.string()
    .pattern(/^\d+\.\d+\.\d+$/)
    .default('0.0.0'),
  APP_UPDATE_URL: Joi.string()
    .uri({ scheme: ['https'] })
    .allow('')
    .default(''),
  CORS_ORIGINS: Joi.string().default(DEFAULT_CORS_ORIGINS.join(',')),
  DEV_AUTH_BYPASS: Joi.boolean().truthy('true').falsy('false').default(false),
  THROTTLE_LIMIT: Joi.number().integer().min(1).default(300),
  THROTTLE_DISABLED: Joi.boolean().truthy('true').falsy('false').default(false),
  MAX_BBOX_KM_DETAIL: Joi.number().positive().default(50),
  MAX_BBOX_KM_GROUPED: Joi.number().positive().default(150),
  MAX_BBOX_KM_SNAPSHOT: Joi.number().positive().default(60),
  MIN_REPORTERS_FOR_AVERAGE: Joi.number().integer().min(1).default(3),
  ANALYTICS_MIN_USERS: Joi.number().integer().min(1),
  ANALYTICS_REFRESH_MINUTES: Joi.number().integer().min(1).default(60),
  ML_SERVICE_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .default('https://picky-berry-assistant.onrender.com'),
  ML_API_KEY: Joi.string().allow('').default(''),
  ML_MODE: Joi.string().valid('live', 'mock').default('mock'),
  ML_TIMEOUT_PHOTO_MS: Joi.number().integer().min(1000).default(60_000),
  ML_TIMEOUT_MS: Joi.number().integer().min(1000).default(20_000),
  ML_BATCH_SIZE: Joi.number().integer().min(1).max(5000).default(1500),
  JOBS_RUN_TOKEN: Joi.string().allow('').default(''),
  CRON_SECRET: Joi.string().allow('').default(''),
  JOBS_RUN_BUDGET_MS: Joi.number().integer().min(1000).default(40_000),
  OPS_ALERTS_ENABLED: Joi.boolean()
    .truthy('true')
    .falsy('false')
    .default(false),
  OPS_ALERTS_WEBHOOK_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .allow('')
    .default(''),
  OPS_ALERTS_WEBHOOK_FORMAT: Joi.string()
    .valid('json', 'slack')
    .default('json'),
  OPS_ALERTS_MIN_STATUS: Joi.string().valid('warn', 'fail').default('warn'),
  OPS_ALERTS_COOLDOWN_MINUTES: Joi.number()
    .integer()
    .min(1)
    .max(1440)
    .default(60),
  OPS_ALERTS_TIMEOUT_MS: Joi.number()
    .integer()
    .min(1000)
    .max(30_000)
    .default(5000),
  OPS_ALERTS_PANEL_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .allow('')
    .default(''),
  MAX_PHOTO_BYTES: Joi.number()
    .integer()
    .min(1)
    .max(4_000_000)
    .default(4_000_000),
  MAX_PHOTOS_PER_SUBMISSION: Joi.number().integer().min(1).max(5).default(5),
  REPORT_WINDOW_DAYS: Joi.number().integer().min(1).default(28),
  MAX_REPORTS_PER_DAY: Joi.number().integer().min(1).default(10),
  MAX_KM_FROM_LAST_VISIT: Joi.number().positive().default(50),
  CONSENSUS_MIN_USERS: Joi.number().integer().min(1).default(3),
}).unknown(true);

interface ValidatedEnvironment extends Record<string, unknown> {
  NODE_ENV: 'development' | 'test' | 'production';
  DEV_AUTH_BYPASS: boolean;
}

export function validateEnvironment(
  environment: Record<string, unknown>,
): ValidatedEnvironment {
  const validation = schema.validate(environment, {
    abortEarly: false,
    convert: true,
  }) as { error?: Joi.ValidationError; value: ValidatedEnvironment };
  const error = validation.error;
  const value = validation.value;
  if (error) {
    throw new Error(`Invalid environment configuration: ${error.message}`);
  }
  if (value.NODE_ENV === 'production' && value.DEV_AUTH_BYPASS === true) {
    throw new Error('DEV_AUTH_BYPASS must be disabled in production.');
  }
  if (
    value.OPS_ALERTS_ENABLED === true &&
    (typeof value.OPS_ALERTS_WEBHOOK_URL !== 'string' ||
      value.OPS_ALERTS_WEBHOOK_URL.trim() === '')
  ) {
    throw new Error(
      'OPS_ALERTS_WEBHOOK_URL is required when OPS_ALERTS_ENABLED=true.',
    );
  }
  if (
    value.MAIL_MODE === 'resend' &&
    (!String(value.RESEND_API_KEY).trim() || !String(value.MAIL_FROM).trim())
  ) {
    throw new Error(
      'RESEND_API_KEY and MAIL_FROM are required when MAIL_MODE=resend.',
    );
  }
  if (value.NODE_ENV === 'production') {
    const required = ['ML_API_KEY', 'JOBS_RUN_TOKEN', 'CRON_SECRET'];
    const missing = required.filter(
      (key) =>
        typeof environment[key] !== 'string' ||
        environment[key].trim().length === 0,
    );
    if (missing.length) {
      throw new Error(
        `Missing production environment configuration: ${missing.join(', ')}.`,
      );
    }
    if (value.ML_MODE !== 'live') {
      throw new Error('ML_MODE must be live in production.');
    }
  }
  return value;
}
