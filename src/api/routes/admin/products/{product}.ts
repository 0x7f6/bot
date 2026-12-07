import { adminAPIRouter, operation } from '@/api';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { productSoftware } from '@/schema';

const updateBody = z
  .object({
    name: z.string().min(1).max(51),
    software: z.enum(productSoftware.enumValues),
    icon: z.string().url().max(255),
    banner: z.string().url().max(255),
    summary: z.string().min(1).max(255),
    identifier: z
      .string()
      .max(51)
      .regex(/^[a-z0-9][a-z0-9-]*$/)
      .refine((v) => !/^\d+$/.test(v), 'Identifier must not be numeric'),
    role: z.string().regex(/^\d{17,22}$/),
  })
  .partial();

export = new adminAPIRouter.Path('/')
  .http('GET', '/', (http) =>
    http.document(operation('Get a product', { errors: [404] })).onRequest(async (ctr) => {
      const product = await ctr['@'].getProduct(ctr.params.get('product', '0'));
      if (!product)
        return ctr
          .status(ctr.$status.NOT_FOUND)
          .print({ success: false, errors: ['Product not found'] });

      const [data] = await ctr['@'].database
        .select()
        .from(ctr['@'].database.schema.products)
        .where(eq(ctr['@'].database.schema.products.id, product.id));

      return ctr.print({
        success: true,
        product: data,
      });
    }),
  )
  .http('PATCH', '/', (http) =>
    http
      .document(operation('Update a product', { body: updateBody, errors: [400, 404, 409] }))
      .onRequest(async (ctr) => {
        const product = await ctr['@'].getProduct(ctr.params.get('product', '0'));
        if (!product)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Product not found'] });

        const [data, error] = await ctr.bindBody(updateBody);

        if (error)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: [error.message] });
        if (!Object.keys(data).length)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: ['Nothing to update'] });

        try {
          const [updated] = await ctr['@'].database
            .update(ctr['@'].database.schema.products)
            .set(data)
            .where(eq(ctr['@'].database.schema.products.id, product.id))
            .returning();

          await ctr['@'].invalidateProduct(updated.id, product.identifier, updated.identifier);

          return ctr.print({
            success: true,
            product: updated,
          });
        } catch (err) {
          if (ctr['@'].isUniqueViolation(err))
            return ctr
              .status(ctr.$status.CONFLICT)
              .print({ success: false, errors: ['Name, identifier or role is already taken'] });

          throw err;
        }
      }),
  );
