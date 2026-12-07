import { adminAPIRouter, operation } from '@/api';
import { z } from 'zod';

const createBody = z.object({
  allowedRegex: z.string().min(1).max(255),
  disallowedRegex: z.string().min(1).max(255).nullable().optional(),
  enabled: z.boolean().optional(),
  content: z.string().min(1),
});

export = new adminAPIRouter.Path('/')
  .http('GET', '/', (http) =>
    http.document(operation('List automatic errors')).onRequest(async (ctr) => {
      const automaticErrors = await ctr['@'].database
        .select()
        .from(ctr['@'].database.schema.automaticErrors)
        .orderBy(ctr['@'].database.schema.automaticErrors.id);

      return ctr.print({
        success: true,
        automaticErrors,
      });
    }),
  )
  .http('POST', '/', (http) =>
    http
      .document(
        operation('Create an automatic error', {
          body: createBody,
          success: 201,
          errors: [400, 409],
        }),
      )
      .onRequest(async (ctr) => {
        const [data, error] = await ctr.bindBody(createBody);

        if (error)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: [error.message] });
        if (!(await ctr['@'].isValidRegex(data.allowedRegex)))
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: ['Invalid allowedRegex'] });
        if (data.disallowedRegex && !(await ctr['@'].isValidRegex(data.disallowedRegex)))
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: ['Invalid disallowedRegex'] });

        try {
          const [automaticError] = await ctr['@'].database
            .insert(ctr['@'].database.schema.automaticErrors)
            .values(data)
            .returning();

          return ctr.status(ctr.$status.CREATED).print({
            success: true,
            automaticError,
          });
        } catch (err) {
          if (ctr['@'].isUniqueViolation(err))
            return ctr
              .status(ctr.$status.CONFLICT)
              .print({ success: false, errors: ['allowedRegex is already taken'] });

          throw err;
        }
      }),
  );
