import { adminAPIRouter, operation } from '@/api';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

const updateBody = z
  .object({
    slug: z
      .string()
      .max(51)
      .regex(/^[a-z0-9][a-z0-9-]*$/),
    name: z.string().min(1).max(51),
    position: z.number().int().min(-32768).max(32767),
  })
  .partial();

export = new adminAPIRouter.Path('/')
  .http('PATCH', '/', (http) =>
    http
      .document(
        operation('Update a documentation category', { body: updateBody, errors: [400, 404, 409] }),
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

        const [data, error] = await ctr.bindBody(updateBody);

        if (error)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: [error.message] });

        try {
          const [category] = await ctr['@'].database
            .update(ctr['@'].database.schema.productDocCategories)
            .set({ ...data, updated: new Date() })
            .where(
              and(
                eq(ctr['@'].database.schema.productDocCategories.id, id),
                eq(ctr['@'].database.schema.productDocCategories.productId, product.id),
              ),
            )
            .returning();

          if (!category)
            return ctr
              .status(ctr.$status.NOT_FOUND)
              .print({ success: false, errors: ['Category not found'] });

          await ctr['@'].invalidateProduct(product.id, product.identifier);

          return ctr.print({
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
  )
  .http('DELETE', '/', (http) =>
    http
      .document(operation('Delete a documentation category and its pages', { errors: [404] }))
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

        const deleted = await ctr['@'].database.transaction(async (tx) => {
          const [category] = await tx
            .select({ id: ctr['@'].database.schema.productDocCategories.id })
            .from(ctr['@'].database.schema.productDocCategories)
            .where(
              and(
                eq(ctr['@'].database.schema.productDocCategories.id, id),
                eq(ctr['@'].database.schema.productDocCategories.productId, product.id),
              ),
            )
            .for('update');

          if (!category) return false;

          await tx
            .delete(ctr['@'].database.schema.productDocPages)
            .where(eq(ctr['@'].database.schema.productDocPages.categoryId, category.id));
          await tx
            .delete(ctr['@'].database.schema.productDocCategories)
            .where(eq(ctr['@'].database.schema.productDocCategories.id, category.id));

          return true;
        });

        if (!deleted)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Category not found'] });

        await ctr['@'].invalidateProduct(product.id, product.identifier);

        return ctr.print({ success: true });
      }),
  );
