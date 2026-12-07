import { globalAPIRouter, operation } from '@/api';
import { time } from '@rjweb/utils';

export = new globalAPIRouter.Path('/').http('GET', '/', (http) =>
  http.document(operation('List products')).onRequest(async (ctr) => {
    const products = await ctr['@'].cache.use(
      'products',
      () =>
        ctr['@'].database
          .select({
            id: ctr['@'].database.schema.products.id,
            identifier: ctr['@'].database.schema.products.identifier,
            name: ctr['@'].database.schema.products.name,
            software: ctr['@'].database.schema.products.software,
            version: ctr['@'].database.schema.products.version,
            icon: ctr['@'].database.schema.products.icon,
            banner: ctr['@'].database.schema.products.banner,
            summary: ctr['@'].database.schema.products.summary,
          })
          .from(ctr['@'].database.schema.products)
          .orderBy(ctr['@'].database.schema.products.id),
      time(5).m(),
    );

    return ctr.print({
      success: true,
      products,
    });
  }),
);
