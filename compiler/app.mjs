// Private compile service (docs/DESIGN.md, Coordinator API): POST /compile {plan, venue: {sections}}
// -> {payload} | 422 {code: "invalid_plan", message}. The coordinator API reaches it over a Vercel
// service binding (COMPILER_URL); it has no public route. The compiler is passed in so tests can
// use lib/compiler directly while the deployed service uses its build-time copy.
import express from 'express';

export function createApp(buildPayload) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.post('/compile', (request, response) => {
    const { plan, venue } = request.body ?? {};
    if (!plan || typeof plan !== 'object' || !venue?.sections || typeof venue.sections !== 'object') {
      return response.status(422).json({ code: 'invalid_request', message: 'body must be {plan, venue: {sections}}' });
    }
    try {
      return response.json({ payload: buildPayload(plan, { sections: venue.sections }) });
    } catch (error) {
      return response.status(422).json({ code: 'invalid_plan', message: error.message });
    }
  });

  // Malformed JSON bodies.
  app.use((error, _request, response, next) => {
    if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') {
      return response.status(422).json({ code: 'invalid_request', message: error.message });
    }
    return next(error);
  });
  return app;
}
