import { adminAPIRouter, operation } from '@/api';
import { z } from 'zod';

const createBody = z.object({
  title: z.string().min(2).max(31),
  content: z.string().min(100),
});

export = new adminAPIRouter.Path('/')
  .http('GET', '/', (http) =>
    http.document(operation('List FAQs')).onRequest(async (ctr) => {
      const faqs = await ctr['@'].database
        .select()
        .from(ctr['@'].database.schema.faqs)
        .orderBy(ctr['@'].database.schema.faqs.id);

      return ctr.print({
        success: true,
        faqs,
      });
    }),
  )
  .http('POST', '/', (http) =>
    http
      .document(operation('Create a FAQ', { body: createBody, success: 201, errors: [400, 409] }))
      .onRequest(async (ctr) => {
        const [data, error] = await ctr.bindBody(createBody);

        if (error)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: [error.message] });

        try {
          const [faq] = await ctr['@'].database
            .insert(ctr['@'].database.schema.faqs)
            .values(data)
            .returning();

          return ctr.status(ctr.$status.CREATED).print({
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
  );
