import { globalAPIRouter, operation } from '@/api';

export = new globalAPIRouter.Path('/').http('GET', '/', (http) =>
  http
    .document(operation('Get the documentation tree of a product', { errors: [404] }))
    .onRequest(async (ctr) => {
      const product = await ctr['@'].getProduct(ctr.params.get('product', '0'));
      if (!product)
        return ctr
          .status(ctr.$status.NOT_FOUND)
          .print({ success: false, errors: ['Product not found'] });

      const categories = await ctr['@'].getProductDocs(product.id);

      return ctr.print({
        success: true,
        categories: categories.map((category) => ({
          slug: category.slug,
          name: category.name,
          pages: category.pages.map((page) => ({
            slug: page.slug,
            title: page.title,
          })),
        })),
      });
    }),
);
