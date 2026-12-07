import { globalAPIRouter, operation } from '@/api';

export = new globalAPIRouter.Path('/').http('GET', '/', (http) =>
  http.document(operation('Get a documentation page', { errors: [404] })).onRequest(async (ctr) => {
    const product = await ctr['@'].getProduct(ctr.params.get('product', '0'));
    if (!product)
      return ctr
        .status(ctr.$status.NOT_FOUND)
        .print({ success: false, errors: ['Product not found'] });

    const categories = await ctr['@'].getProductDocs(product.id),
      category = categories.find((category) => category.slug === ctr.params.get('category')),
      page = category?.pages.find((page) => page.slug === ctr.params.get('page'));

    if (!category || !page)
      return ctr
        .status(ctr.$status.NOT_FOUND)
        .print({ success: false, errors: ['Page not found'] });

    return ctr.print({
      success: true,
      category: {
        slug: category.slug,
        name: category.name,
      },
      page,
    });
  }),
);
