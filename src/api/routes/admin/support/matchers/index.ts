import { adminAPIRouter, operation } from '@/api';
import { fill, findInvalidConditions } from '@/globals/support';
import { z } from 'zod';

const createBody = z.object({
  name: z.string().min(1).max(200),
  conditions: z
    .record(z.string(), z.array(z.string()).min(1))
    .refine((v) => Object.keys(v).length > 0, 'Conditions must not be empty'),
  solution: z.string().min(1),
  priority: z.number().int().optional(),
});

export = new adminAPIRouter.Path('/')
  .http('GET', '/', (http) =>
    http.document(operation('List support matchers')).onRequest(async (ctr) => {
      const matchers = await ctr['@'].database
        .select()
        .from(ctr['@'].database.schema.supportMatchers)
        .orderBy(ctr['@'].database.schema.supportMatchers.id);

      return ctr.print({
        success: true,
        matchers,
      });
    }),
  )
  .http('POST', '/', (http) =>
    http
      .document(
        operation('Create a support matcher', { body: createBody, success: 201, errors: [400] }),
      )
      .onRequest(async (ctr) => {
        const [data, error] = await ctr.bindBody(createBody);

        if (error)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: [error.message] });

        const invalid = await findInvalidConditions(data.conditions);
        if (invalid.length)
          return ctr.status(ctr.$status.BAD_REQUEST).print({
            success: false,
            errors: invalid.map((condition) => `Unknown condition ${condition}`),
          });

        const [matcher] = await ctr['@'].database
          .insert(ctr['@'].database.schema.supportMatchers)
          .values(data)
          .returning();

        await fill();

        return ctr.status(ctr.$status.CREATED).print({
          success: true,
          matcher,
        });
      }),
  );
