import { adminAPIRouter, operation } from '@/api';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

const updateBody = z
  .object({
    categoryId: z.number().int(),
    slug: z
      .string()
      .max(51)
      .regex(/^[a-z0-9][a-z0-9-]*$/),
    title: z.string().min(1).max(255),
    content: z.string().min(1),
    position: z.number().int().min(-32768).max(32767),
  })
  .partial();

export = new adminAPIRouter.Path('/')
  .http('GET', '/', (http) =>
    http
      .document(operation('Get a documentation page', { errors: [404] }))
      .onRequest(async (ctr) => {
        const product = await ctr['@'].getProduct(ctr.params.get('product', '0'));
        if (!product)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Product not found'] });

        const categoryId = parseInt(ctr.params.get('category', '0')),
          id = parseInt(ctr.params.get('page', '0'));
        if (isNaN(categoryId) || isNaN(id))
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Page not found'] });

        const [page] = await ctr['@'].database
          .select({
            id: ctr['@'].database.schema.productDocPages.id,
            categoryId: ctr['@'].database.schema.productDocPages.categoryId,
            slug: ctr['@'].database.schema.productDocPages.slug,
            title: ctr['@'].database.schema.productDocPages.title,
            content: ctr['@'].database.schema.productDocPages.content,
            position: ctr['@'].database.schema.productDocPages.position,
            created: ctr['@'].database.schema.productDocPages.created,
            updated: ctr['@'].database.schema.productDocPages.updated,
          })
          .from(ctr['@'].database.schema.productDocPages)
          .innerJoin(
            ctr['@'].database.schema.productDocCategories,
            eq(
              ctr['@'].database.schema.productDocPages.categoryId,
              ctr['@'].database.schema.productDocCategories.id,
            ),
          )
          .where(
            and(
              eq(ctr['@'].database.schema.productDocPages.id, id),
              eq(ctr['@'].database.schema.productDocPages.categoryId, categoryId),
              eq(ctr['@'].database.schema.productDocCategories.productId, product.id),
            ),
          );

        if (!page)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Page not found'] });

        return ctr.print({
          success: true,
          page,
        });
      }),
  )
  .http('PATCH', '/', (http) =>
    http
      .document(
        operation('Update or move a documentation page', {
          body: updateBody,
          errors: [400, 404, 409],
        }),
      )
      .onRequest(async (ctr) => {
        const product = await ctr['@'].getProduct(ctr.params.get('product', '0'));
        if (!product)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Product not found'] });

        const categoryId = parseInt(ctr.params.get('category', '0')),
          id = parseInt(ctr.params.get('page', '0'));
        if (isNaN(categoryId) || isNaN(id))
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Page not found'] });

        const [data, error] = await ctr.bindBody(updateBody);

        if (error)
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: [error.message] });

        const categories = await ctr['@'].database
          .select({ id: ctr['@'].database.schema.productDocCategories.id })
          .from(ctr['@'].database.schema.productDocCategories)
          .where(eq(ctr['@'].database.schema.productDocCategories.productId, product.id));

        if (!categories.some((category) => category.id === categoryId))
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Page not found'] });
        if (
          data.categoryId !== undefined &&
          !categories.some((category) => category.id === data.categoryId)
        )
          return ctr
            .status(ctr.$status.BAD_REQUEST)
            .print({ success: false, errors: ['Target category not found'] });

        try {
          const [page] = await ctr['@'].database
            .update(ctr['@'].database.schema.productDocPages)
            .set({ ...data, updated: new Date() })
            .where(
              and(
                eq(ctr['@'].database.schema.productDocPages.id, id),
                eq(ctr['@'].database.schema.productDocPages.categoryId, categoryId),
              ),
            )
            .returning();

          if (!page)
            return ctr
              .status(ctr.$status.NOT_FOUND)
              .print({ success: false, errors: ['Page not found'] });

          await ctr['@'].invalidateProduct(product.id, product.identifier);

          return ctr.print({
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
  )
  .http('DELETE', '/', (http) =>
    http
      .document(operation('Delete a documentation page', { errors: [404] }))
      .onRequest(async (ctr) => {
        const product = await ctr['@'].getProduct(ctr.params.get('product', '0'));
        if (!product)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Product not found'] });

        const categoryId = parseInt(ctr.params.get('category', '0')),
          id = parseInt(ctr.params.get('page', '0'));
        if (isNaN(categoryId) || isNaN(id))
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Page not found'] });

        const [category] = await ctr['@'].database
          .select({ id: ctr['@'].database.schema.productDocCategories.id })
          .from(ctr['@'].database.schema.productDocCategories)
          .where(
            and(
              eq(ctr['@'].database.schema.productDocCategories.id, categoryId),
              eq(ctr['@'].database.schema.productDocCategories.productId, product.id),
            ),
          );

        if (!category)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Page not found'] });

        const [page] = await ctr['@'].database
          .delete(ctr['@'].database.schema.productDocPages)
          .where(
            and(
              eq(ctr['@'].database.schema.productDocPages.id, id),
              eq(ctr['@'].database.schema.productDocPages.categoryId, category.id),
            ),
          )
          .returning({ id: ctr['@'].database.schema.productDocPages.id });

        if (!page)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Page not found'] });

        await ctr['@'].invalidateProduct(product.id, product.identifier);

        return ctr.print({ success: true });
      }),
  );
