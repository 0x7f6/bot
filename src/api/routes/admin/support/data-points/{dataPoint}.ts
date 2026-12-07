import { adminAPIRouter, operation } from '@/api';
import { fill } from '@/globals/support';
import { count, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

const updateBody = z
  .object({
    question: z.string().min(1),
    priority: z.number().int(),
    possibleValues: z
      .array(z.string().min(1).max(100))
      .min(1)
      .max(25)
      .refine((v) => new Set(v).size === v.length, 'Values must be unique'),
  })
  .partial();

export = new adminAPIRouter.Path('/')
  .http('PATCH', '/', (http) =>
    http
      .document(
        operation('Update a support data point (possibleValues are append-only)', {
          body: updateBody,
          errors: [400, 404],
        }),
      )
      .onRequest(async (ctr) => {
        const id = parseInt(ctr.params.get('dataPoint', '0'));
        if (isNaN(id))
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Data point not found'] });

        const [data, error] = await ctr.bindBody(updateBody);

        if (error)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: [error.message] });
        if (!Object.keys(data).length)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: ['Nothing to update'] });

        const [existing] = await ctr['@'].database
          .select({ possibleValues: ctr['@'].database.schema.supportDataPoints.possibleValues })
          .from(ctr['@'].database.schema.supportDataPoints)
          .where(eq(ctr['@'].database.schema.supportDataPoints.id, id));

        if (!existing)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Data point not found'] });

        if (
          data.possibleValues &&
          existing.possibleValues.some((value, i) => data.possibleValues![i] !== value)
        ) {
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: ['possibleValues can only be appended to'] });
        }

        const [dataPoint] = await ctr['@'].database
          .update(ctr['@'].database.schema.supportDataPoints)
          .set(data)
          .where(eq(ctr['@'].database.schema.supportDataPoints.id, id))
          .returning();

        await fill();

        return ctr.print({
          success: true,
          dataPoint,
        });
      }),
  )
  .http('DELETE', '/', (http) =>
    http
      .document(
        operation('Delete a support data point not used by any matcher', { errors: [404, 409] }),
      )
      .onRequest(async (ctr) => {
        const id = parseInt(ctr.params.get('dataPoint', '0'));
        if (isNaN(id))
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Data point not found'] });

        const [dataPoint] = await ctr['@'].database
          .select({ key: ctr['@'].database.schema.supportDataPoints.key })
          .from(ctr['@'].database.schema.supportDataPoints)
          .where(eq(ctr['@'].database.schema.supportDataPoints.id, id));

        if (!dataPoint)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Data point not found'] });

        const [{ matchers }] = await ctr['@'].database
          .select({ matchers: count() })
          .from(ctr['@'].database.schema.supportMatchers)
          .where(
            sql`jsonb_exists(${ctr['@'].database.schema.supportMatchers.conditions}, ${dataPoint.key})`,
          );

        if (matchers > 0)
          return ctr
            .status(ctr.$status.CONFLICT)
            .print({ success: false, errors: [`Data point is used by ${matchers} matcher(s)`] });

        await ctr['@'].database
          .delete(ctr['@'].database.schema.supportDataPoints)
          .where(eq(ctr['@'].database.schema.supportDataPoints.id, id));

        await fill();

        return ctr.print({ success: true });
      }),
  );
