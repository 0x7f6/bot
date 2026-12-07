import { adminAPIRouter, operation } from '@/api';
import { z } from 'zod';

const createBody = z.object({
  slug: z
    .string()
    .max(51)
    .regex(/^[a-z0-9][a-z0-9-]*$/),
  name: z.string().min(1).max(51),
  position: z.number().int().min(-32768).max(32767).optional(),
});

export = new adminAPIRouter.Path('/').http('POST', '/', (http) =>
  http
    .document(
      operation('Create a documentation category', {
        body: createBody,
        success: 201,
        errors: [400, 404, 409],
      }),
    )
    .onRequest(async (ctr) => {
      const product = await ctr['@'].getProduct(ctr.params.get('product', '0'));
      if (!product)
        return ctr
          .status(ctr.$status.NOT_FOUND)
          .print({ success: false, errors: ['Product not found'] });

      const [data, error] = await ctr.bindBody(createBody);

      if (error)
        return ctr
          .status(ctr.$status.BAD_REQUEST)
          .print({ success: false, errors: [error.message] });

      try {
        const [category] = await ctr['@'].database
          .insert(ctr['@'].database.schema.productDocCategories)
          .values({ ...data, productId: product.id })
          .returning();

        await ctr['@'].invalidateProduct(product.id, product.identifier);

        return ctr.status(ctr.$status.CREATED).print({
          success: true,
          category,
        });
      } catch (err) {
        if (ctr['@'].isUniqueViolation(err))
          return ctr
            .status(ctr.$status.CONFLICT)
            .print({ success: false, errors: ['Slug is already taken'] });

        throw err;
      }
    }),
);
