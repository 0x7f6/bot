import { adminAPIRouter, operation } from '@/api';
import { asc, eq } from 'drizzle-orm';

export = new adminAPIRouter.Path('/').http('GET', '/', (http) =>
  http
    .document(operation('Get the documentation tree of a product', { errors: [404] }))
    .onRequest(async (ctr) => {
      const product = await ctr['@'].getProduct(ctr.params.get('product', '0'));
      if (!product)
        return ctr
          .status(ctr.$status.NOT_FOUND)
          .print({ success: false, errors: ['Product not found'] });

      const [categories, pages] = await Promise.all([
        ctr['@'].database
          .select()
          .from(ctr['@'].database.schema.productDocCategories)
          .where(eq(ctr['@'].database.schema.productDocCategories.productId, product.id))
          .orderBy(
            asc(ctr['@'].database.schema.productDocCategories.position),
            asc(ctr['@'].database.schema.productDocCategories.id),
          ),
        ctr['@'].database
          .select({
            id: ctr['@'].database.schema.productDocPages.id,
            categoryId: ctr['@'].database.schema.productDocPages.categoryId,
            slug: ctr['@'].database.schema.productDocPages.slug,
            title: ctr['@'].database.schema.productDocPages.title,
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
          .where(eq(ctr['@'].database.schema.productDocCategories.productId, product.id))
          .orderBy(
            asc(ctr['@'].database.schema.productDocPages.position),
            asc(ctr['@'].database.schema.productDocPages.id),
          ),
      ]);

      return ctr.print({
        success: true,
        categories: categories.map((category) => ({
          ...category,
          pages: pages.filter((page) => page.categoryId === category.id),
        })),
      });
    }),
);
