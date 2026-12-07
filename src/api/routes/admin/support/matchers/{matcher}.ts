import { adminAPIRouter, operation } from '@/api';
import { fill, findInvalidConditions } from '@/globals/support';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

const updateBody = z
  .object({
    name: z.string().min(1).max(200),
    conditions: z
      .record(z.string(), z.array(z.string()).min(1))
      .refine((v) => Object.keys(v).length > 0, 'Conditions must not be empty'),
    solution: z.string().min(1),
    priority: z.number().int(),
  })
  .partial();

export = new adminAPIRouter.Path('/')
  .http('PATCH', '/', (http) =>
    http
      .document(operation('Update a support matcher', { body: updateBody, errors: [400, 404] }))
      .onRequest(async (ctr) => {
        const id = parseInt(ctr.params.get('matcher', '0'));
        if (isNaN(id))
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Matcher not found'] });

        const [data, error] = await ctr.bindBody(updateBody);

        if (error)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: [error.message] });
        if (!Object.keys(data).length)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: ['Nothing to update'] });

        if (data.conditions) {
          const invalid = await findInvalidConditions(data.conditions);
          if (invalid.length)
            return ctr.status(ctr.$status.BAD_REQUEST).print({
              success: false,
              errors: invalid.map((condition) => `Unknown condition ${condition}`),
            });
        }

        const [matcher] = await ctr['@'].database
          .update(ctr['@'].database.schema.supportMatchers)
          .set(data)
          .where(eq(ctr['@'].database.schema.supportMatchers.id, id))
          .returning();

        if (!matcher)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Matcher not found'] });

        await fill();

        return ctr.print({
          success: true,
          matcher,
        });
      }),
  )
  .http('DELETE', '/', (http) =>
    http
      .document(operation('Delete a support matcher', { errors: [404] }))
      .onRequest(async (ctr) => {
        const id = parseInt(ctr.params.get('matcher', '0'));
        if (isNaN(id))
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Matcher not found'] });

        const [matcher] = await ctr['@'].database
          .delete(ctr['@'].database.schema.supportMatchers)
          .where(eq(ctr['@'].database.schema.supportMatchers.id, id))
          .returning({ id: ctr['@'].database.schema.supportMatchers.id });

        if (!matcher)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Matcher not found'] });

        await fill();

        return ctr.print({ success: true });
      }),
  );
