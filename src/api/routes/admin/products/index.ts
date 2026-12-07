import { adminAPIRouter, operation } from '@/api';
import { z } from 'zod';
import { productSoftware } from '@/schema';

const createBody = z.object({
  name: z.string().min(1).max(51),
  software: z.enum(productSoftware.enumValues).optional(),
  icon: z.string().url().max(255),
  banner: z.string().url().max(255),
  summary: z.string().min(1).max(255),
  version: z.string().min(1).max(51).optional(),
  identifier: z
    .string()
    .max(51)
    .regex(/^[a-z0-9][a-z0-9-]*$/)
    .refine((v) => !/^\d+$/.test(v), 'Identifier must not be numeric')
    .optional(),
  role: z.string().regex(/^\d{17,22}$/),
});

export = new adminAPIRouter.Path('/')
  .http('GET', '/', (http) =>
    http.document(operation('List products')).onRequest(async (ctr) => {
      const products = await ctr['@'].database
        .select()
        .from(ctr['@'].database.schema.products)
        .orderBy(ctr['@'].database.schema.products.id);

      return ctr.print({
        success: true,
        products,
      });
    }),
  )
  .http('POST', '/', (http) =>
    http
      .document(
        operation('Create a product', { body: createBody, success: 201, errors: [400, 409] }),
      )
      .onRequest(async (ctr) => {
        const [data, error] = await ctr.bindBody(createBody);

        if (error)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: [error.message] });

        try {
          const [product] = await ctr['@'].database
            .insert(ctr['@'].database.schema.products)
            .values(data)
            .returning();

          await ctr['@'].invalidateProduct(product.id, product.identifier);

          return ctr.status(ctr.$status.CREATED).print({
            success: true,
            product,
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
