import { adminAPIRouter, operation } from '@/api';
import { fill } from '@/globals/support';
import { z } from 'zod';

const createBody = z.object({
  key: z
    .string()
    .max(100)
    .regex(/^[a-z0-9_-]+$/)
    .refine((v) => v !== 'addon', 'Key is reserved'),
  question: z.string().min(1),
  priority: z.number().int(),
  possibleValues: z
    .array(z.string().min(1).max(100))
    .min(1)
    .max(25)
    .refine((v) => new Set(v).size === v.length, 'Values must be unique'),
});

export = new adminAPIRouter.Path('/')
  .http('GET', '/', (http) =>
    http.document(operation('List support data points')).onRequest(async (ctr) => {
      const dataPoints = await ctr['@'].database
        .select()
        .from(ctr['@'].database.schema.supportDataPoints)
        .orderBy(ctr['@'].database.schema.supportDataPoints.id);

      return ctr.print({
        success: true,
        dataPoints,
      });
    }),
  )
  .http('POST', '/', (http) =>
    http
      .document(
        operation('Create a support data point', {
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

        try {
          const [dataPoint] = await ctr['@'].database
            .insert(ctr['@'].database.schema.supportDataPoints)
            .values(data)
            .returning();

          await fill();

          return ctr.status(ctr.$status.CREATED).print({
            success: true,
            dataPoint,
          });
        } catch (err) {
          if (ctr['@'].isUniqueViolation(err))
            return ctr
              .status(ctr.$status.CONFLICT)
              .print({ success: false, errors: ['Key is already taken'] });

          throw err;
        }
      }),
  );
