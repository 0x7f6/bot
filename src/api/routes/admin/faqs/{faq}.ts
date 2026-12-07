import { adminAPIRouter, operation } from '@/api';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

const updateBody = z
  .object({
    title: z.string().min(2).max(31),
    content: z.string().min(100),
  })
  .partial();

export = new adminAPIRouter.Path('/')
  .http('PATCH', '/', (http) =>
    http
      .document(operation('Update a FAQ', { body: updateBody, errors: [400, 404, 409] }))
      .onRequest(async (ctr) => {
        const id = parseInt(ctr.params.get('faq', '0'));
        if (isNaN(id))
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['FAQ not found'] });

        const [data, error] = await ctr.bindBody(updateBody);

        if (error)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: [error.message] });

        try {
          const [faq] = await ctr['@'].database
            .update(ctr['@'].database.schema.faqs)
            .set({ ...data, updated: new Date() })
            .where(eq(ctr['@'].database.schema.faqs.id, id))
            .returning();

          if (!faq)
            return ctr
              .status(ctr.$status.NOT_FOUND)
              .print({ success: false, errors: ['FAQ not found'] });

          return ctr.print({
            success: true,
            faq,
          });
        } catch (err) {
          if (ctr['@'].isUniqueViolation(err))
            return ctr
              .status(ctr.$status.CONFLICT)
              .print({ success: false, errors: ['Title is already taken'] });

          throw err;
        }
      }),
  )
  .http('DELETE', '/', (http) =>
    http.document(operation('Delete a FAQ', { errors: [404] })).onRequest(async (ctr) => {
      const id = parseInt(ctr.params.get('faq', '0'));
      if (isNaN(id))
        return ctr
          .status(ctr.$status.NOT_FOUND)
          .print({ success: false, errors: ['FAQ not found'] });

      const [faq] = await ctr['@'].database
        .delete(ctr['@'].database.schema.faqs)
        .where(eq(ctr['@'].database.schema.faqs.id, id))
        .returning({ id: ctr['@'].database.schema.faqs.id });

      if (!faq)
        return ctr
          .status(ctr.$status.NOT_FOUND)
          .print({ success: false, errors: ['FAQ not found'] });

      return ctr.print({ success: true });
    }),
  );
