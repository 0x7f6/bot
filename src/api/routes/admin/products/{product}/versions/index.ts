import { adminAPIRouter, operation } from '@/api';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';

const createBody = z.object({
  version: z.string().min(1).max(51),
  content: z.string().min(1),
});

export = new adminAPIRouter.Path('/')
  .http('GET', '/', (http) =>
    http.document(operation('List product versions', { errors: [404] })).onRequest(async (ctr) => {
      const product = await ctr['@'].getProduct(ctr.params.get('product', '0'));
      if (!product)
        return ctr
          .status(ctr.$status.NOT_FOUND)
          .print({ success: false, errors: ['Product not found'] });

      const versions = await ctr['@'].database
        .select({
          version: ctr['@'].database.schema.productChangelogs.version,
          content: ctr['@'].database.schema.productChangelogs.content,
          created: ctr['@'].database.schema.productChangelogs.created,
        })
        .from(ctr['@'].database.schema.productChangelogs)
        .where(eq(ctr['@'].database.schema.productChangelogs.productId, product.id))
        .orderBy(desc(ctr['@'].database.schema.productChangelogs.created));

      return ctr.print({
        success: true,
        current: product.version,
        versions,
      });
    }),
  )
  .http('POST', '/', (http) =>
    http
      .document(
        operation('Create a version and make it current', {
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
          const version = await ctr['@'].database.transaction(async (tx) => {
            const [version] = await tx
              .insert(ctr['@'].database.schema.productChangelogs)
              .values({
                productId: product.id,
                version: data.version,
                content: data.content,
              })
              .returning({
                version: ctr['@'].database.schema.productChangelogs.version,
                content: ctr['@'].database.schema.productChangelogs.content,
                created: ctr['@'].database.schema.productChangelogs.created,
              });

            await tx
              .update(ctr['@'].database.schema.products)
              .set({ version: data.version })
              .where(eq(ctr['@'].database.schema.products.id, product.id));

            return version;
          });

          await ctr['@'].invalidateProduct(product.id, product.identifier);

          return ctr.status(ctr.$status.CREATED).print({
            success: true,
            version,
          });
        } catch (err) {
          if (ctr['@'].isUniqueViolation(err))
            return ctr
              .status(ctr.$status.CONFLICT)
              .print({ success: false, errors: ['Version already exists'] });

          throw err;
        }
      }),
  );
