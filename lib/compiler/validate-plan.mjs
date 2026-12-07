import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const ajv = new Ajv2020();
addFormats(ajv);
const validate = ajv.compile(JSON.parse(readFileSync(new URL('../../schema/plan.schema.json', import.meta.url), 'utf8')));

/** Validate a show plan against schema/plan.schema.json. Throws an Error naming the first violation. */
export function validatePlan(plan) {
  if (!validate(plan)) {
    const [{ instancePath, message, params }] = validate.errors;
    const extra = params?.additionalProperty ? ` ${JSON.stringify(params.additionalProperty)}` : '';
    throw new Error(`invalid plan: ${instancePath || '/'} ${message}${extra}`);
  }
}
