import { globalAPIRouter, server } from '@/api';

let spec: ReturnType<typeof server.openAPI> | null = null;

export = new globalAPIRouter.Path('/').http('GET', '/', (http) =>
  http.onRequest((ctr) => {
    if (!spec) {
      const adminEnabled = Boolean(ctr['@'].env.ADMIN_TOKEN);

      spec = server.openAPI('0x7f6 Bot API', ctr['@'].appVersion, { url: '/' });
      spec.paths = Object.fromEntries(
        Object.entries(spec.paths ?? {})
          .filter(
            ([path]) =>
              !path.startsWith('/__internal') && (adminEnabled || !path.startsWith('/admin')),
          )
          .map(([path, item]) => [
            path,
            {
              ...item,
              parameters: Array.from(path.matchAll(/\{(\w+)\}/g), ([, name]) => ({
                name,
                in: 'path' as const,
                required: true,
                schema: { type: 'string' as const },
              })),
            },
          ]),
      );

      if (adminEnabled)
        spec.components = {
          ...spec.components,
          securitySchemes: {
            bearer: { type: 'http', scheme: 'bearer' },
          },
        };
    }

    return ctr.print(spec);
  }),
);
