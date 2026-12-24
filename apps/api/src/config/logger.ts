import { randomUUID } from 'node:crypto';
import type { Options } from 'pino-http';

/** JSON logs. Every line of a request carries the id of its X-Request-Id header. */
export function loggerOptions(level: string): Options {
  return {
    level,
    genReqId: (_request, response) => {
      const id = randomUUID();
      response.setHeader('X-Request-Id', id);
      return id;
    },
    // No headers: they hold the access token.
    serializers: {
      // No query: it holds what people search for and the title that they are writing.
      req: ({
        id,
        method,
        url,
      }: {
        id: string;
        method: string;
        url: string;
      }) => ({
        id,
        method,
        url: url.split('?', 1)[0],
      }),
      res: ({ statusCode }) => ({ statusCode }),
    },
  };
}
