import { adminAPIRouter, operation } from '@/api';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';

const updateBody = z.object({
  content: z.string().min(1),
});

export = new adminAPIRouter.Path('/')
  .http('PATCH', '/', (http) =>
    http
      .document(operation('Update a version changelog', { body: updateBody, errors: [400, 404] }))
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

        const [version] = await ctr['@'].database
          .update(ctr['@'].database.schema.productChangelogs)
          .set({ content: data.content })
          .where(
            and(
              eq(ctr['@'].database.schema.productChangelogs.productId, product.id),
              eq(ctr['@'].database.schema.productChangelogs.version, ctr.params.get('version', '')),
            ),
          )
          .returning({
            version: ctr['@'].database.schema.productChangelogs.version,
            content: ctr['@'].database.schema.productChangelogs.content,
            created: ctr['@'].database.schema.productChangelogs.created,
          });

        if (!version)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Version not found'] });

        await ctr['@'].invalidateProduct(product.id, product.identifier);

        return ctr.print({
          success: true,
          version,
        });
      }),
  )
  .http('DELETE', '/', (http) =>
    http
      .document(
        operation('Delete a version, rolling back the current version if needed', {
          errors: [404],
        }),
      )
      .onRequest(async (ctr) => {
        const product = await ctr['@'].getProduct(ctr.params.get('product', '0'));
        if (!product)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Product not found'] });

        const current = await ctr['@'].database.transaction(async (tx) => {
          const [deleted] = await tx
            .delete(ctr['@'].database.schema.productChangelogs)
            .where(
              and(
                eq(ctr['@'].database.schema.productChangelogs.productId, product.id),
                eq(
                  ctr['@'].database.schema.productChangelogs.version,
                  ctr.params.get('version', ''),
                ),
              ),
            )
            .returning({ version: ctr['@'].database.schema.productChangelogs.version });

          if (!deleted) return null;

          const [latest] = await tx
            .select({ version: ctr['@'].database.schema.productChangelogs.version })
            .from(ctr['@'].database.schema.productChangelogs)
            .where(eq(ctr['@'].database.schema.productChangelogs.productId, product.id))
            .orderBy(desc(ctr['@'].database.schema.productChangelogs.created))
            .limit(1);

          if (!latest) return product.version;

          const [updated] = await tx
            .update(ctr['@'].database.schema.products)
            .set({ version: latest.version })
            .where(
              and(
                eq(ctr['@'].database.schema.products.id, product.id),
                eq(ctr['@'].database.schema.products.version, deleted.version),
              ),
            )
            .returning({ version: ctr['@'].database.schema.products.version });

          return updated?.version ?? product.version;
        });

        if (current === null)
          return ctr
            .status(ctr.$status.NOT_FOUND)
            .print({ success: false, errors: ['Version not found'] });

        await ctr['@'].invalidateProduct(product.id, product.identifier);

        return ctr.print({
          success: true,
          current,
        });
      }),
  );
