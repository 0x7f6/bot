import { adminAPIRouter, operation } from '@/api';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

const updateBody = z
  .object({
    allowedRegex: z.string().min(1).max(255),
    disallowedRegex: z.string().min(1).max(255).nullable(),
    enabled: z.boolean(),
    content: z.string().min(1),
  })
  .partial();

export = new adminAPIRouter.Path('/')
  .http('PATCH', '/', (http) =>
    http
      .document(
        operation('Update an automatic error', { body: updateBody, errors: [400, 404, 409] }),
      )
      .onRequest(async (ctr) => {
        const id = parseInt(ctr.params.get('error', '0'));
        if (isNaN(id))
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Automatic error not found'] });

        const [data, error] = await ctr.bindBody(updateBody);

        if (error)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: [error.message] });
        if (!Object.keys(data).length)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: ['Nothing to update'] });
        if (data.allowedRegex && !(await ctr['@'].isValidRegex(data.allowedRegex)))
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: ['Invalid allowedRegex'] });
        if (data.disallowedRegex && !(await ctr['@'].isValidRegex(data.disallowedRegex)))
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: ['Invalid disallowedRegex'] });

        try {
          const [automaticError] = await ctr['@'].database
            .update(ctr['@'].database.schema.automaticErrors)
            .set(data)
            .where(eq(ctr['@'].database.schema.automaticErrors.id, id))
            .returning();

          if (!automaticError)
            return ctr
              .status(ctr.$status.NOT_FOUND)
              .print({ success: false, errors: ['Automatic error not found'] });

          return ctr.print({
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
  )
  .http('DELETE', '/', (http) =>
    http
      .document(operation('Delete an automatic error', { errors: [404] }))
      .onRequest(async (ctr) => {
        const id = parseInt(ctr.params.get('error', '0'));
        if (isNaN(id))
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Automatic error not found'] });

        const [automaticError] = await ctr['@'].database
          .delete(ctr['@'].database.schema.automaticErrors)
          .where(eq(ctr['@'].database.schema.automaticErrors.id, id))
          .returning({ id: ctr['@'].database.schema.automaticErrors.id });

        if (!automaticError)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Automatic error not found'] });

        return ctr.print({ success: true });
      }),
  );
