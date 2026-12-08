// Show plan validator with no Node imports (see check-payload.mjs).
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import planSchema from '../../schema/plan.schema.json' with { type: 'json' };

const ajv = new Ajv2020();
addFormats(ajv);
const validate = ajv.compile(planSchema);

/** Validate a show plan against schema/plan.schema.json. Throws an Error naming the first violation. */
export function validatePlan(plan) {
  if (!validate(plan)) {
    const [{ instancePath, message, params }] = validate.errors;
    const extra = params?.additionalProperty ? ` ${JSON.stringify(params.additionalProperty)}` : '';
    throw new Error(`invalid plan: ${instancePath || '/'} ${message}${extra}`);
  }
}
