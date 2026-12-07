import { adminAPIRouter, operation } from '@/api';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

const createBody = z.object({
  slug: z
    .string()
    .max(51)
    .regex(/^[a-z0-9][a-z0-9-]*$/),
  title: z.string().min(1).max(255),
  content: z.string().min(1),
  position: z.number().int().min(-32768).max(32767).optional(),
});

export = new adminAPIRouter.Path('/').http('POST', '/', (http) =>
  http
    .document(
      operation('Create a documentation page', {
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

      const id = parseInt(ctr.params.get('category', '0'));
      if (isNaN(id))
        return ctr
          .status(ctr.$status.NOT_FOUND)
          .print({ success: false, errors: ['Category not found'] });

      const [category] = await ctr['@'].database
        .select({ id: ctr['@'].database.schema.productDocCategories.id })
        .from(ctr['@'].database.schema.productDocCategories)
        .where(
          and(
            eq(ctr['@'].database.schema.productDocCategories.id, id),
            eq(ctr['@'].database.schema.productDocCategories.productId, product.id),
          ),
        );

      if (!category)
        return ctr
          .status(ctr.$status.NOT_FOUND)
          .print({ success: false, errors: ['Category not found'] });

      const [data, error] = await ctr.bindBody(createBody);

      if (error)
        return ctr
          .status(ctr.$status.BAD_REQUEST)
          .print({ success: false, errors: [error.message] });

      try {
        const [page] = await ctr['@'].database
          .insert(ctr['@'].database.schema.productDocPages)
          .values({ ...data, categoryId: category.id })
          .returning();

        await ctr['@'].invalidateProduct(product.id, product.identifier);

        return ctr.status(ctr.$status.CREATED).print({
          success: true,
          page,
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
