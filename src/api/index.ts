import { Server, version as Version, Cors } from 'rjweb-server';
import { sentry } from '@rjweb/sentry';
import getVersion from '@/index';
import logger from '@/globals/logger';
import database from '@/globals/database';
import env from '@/globals/env';
import * as proxmox from '@/globals/proxmox';
import * as pterodactyl from '@/globals/pterodactyl';
import { Runtime } from '@rjweb/runtime-node';
import cache from '@/globals/cache';
import { asc, eq, sql } from 'drizzle-orm';
import { time } from '@rjweb/utils';
import crypto from 'crypto';
import { z } from 'zod';

const startTime = performance.now();

export const server = new Server(
  Runtime,
  {
    port: env.PORT,
    proxy: {
      enabled: true,
      credentials: {
        authenticate: false,
      },
    },
    logging: {
      debug: env.LOG_LEVEL === 'debug',
    },
  },
  [
    Cors.use({ allowAll: true }),
    sentry.use({
      dsn: env.SENTRY_URL,
    }),
  ],
  {
    appVersion: getVersion(),
    database,
    cache,
    logger,
    env,
    proxmox,
    pterodactyl,
    join(...strings: (string | number | undefined | null | boolean)[]): string {
      return strings.filter((str) => str === '' || Boolean(str)).join('\n');
    },
    getProduct(product: string) {
      return cache
        .use(
          `product::${product}`,
          () =>
            database
              .select({
                id: database.schema.products.id,
                identifier: database.schema.products.identifier,
                name: database.schema.products.name,
                software: database.schema.products.software,
                version: database.schema.products.version,
                icon: database.schema.products.icon,
                banner: database.schema.products.banner,
                summary: database.schema.products.summary,
              })
              .from(database.schema.products)
              .where(
                /^\d+$/.test(product)
                  ? eq(database.schema.products.id, parseInt(product))
                  : eq(database.schema.products.identifier, product),
              )
              .limit(1),
          time(5).m(),
        )
        .then((r) => r[0] as (typeof r)[0] | undefined);
    },
    async getProductDocs(productId: number) {
      return cache.use(
        `product::${productId}::docs`,
        async () => {
          const [categories, pages] = await Promise.all([
            database
              .select({
                id: database.schema.productDocCategories.id,
                slug: database.schema.productDocCategories.slug,
                name: database.schema.productDocCategories.name,
              })
              .from(database.schema.productDocCategories)
              .where(eq(database.schema.productDocCategories.productId, productId))
              .orderBy(
                asc(database.schema.productDocCategories.position),
                asc(database.schema.productDocCategories.id),
              ),
            database
              .select({
                categoryId: database.schema.productDocPages.categoryId,
                slug: database.schema.productDocPages.slug,
                title: database.schema.productDocPages.title,
                content: database.schema.productDocPages.content,
                updated: database.schema.productDocPages.updated,
              })
              .from(database.schema.productDocPages)
              .innerJoin(
                database.schema.productDocCategories,
                eq(
                  database.schema.productDocPages.categoryId,
                  database.schema.productDocCategories.id,
                ),
              )
              .where(eq(database.schema.productDocCategories.productId, productId))
              .orderBy(
                asc(database.schema.productDocPages.position),
                asc(database.schema.productDocPages.id),
              ),
          ]);

          return categories.map((category) => ({
            slug: category.slug,
            name: category.name,
            pages: pages
              .filter((page) => page.categoryId === category.id)
              .map((page) => ({
                slug: page.slug,
                title: page.title,
                content: page.content,
                updated: page.updated,
              })),
          }));
        },
        time(5).m(),
      );
    },
    async invalidateProduct(id: number, ...identifiers: string[]) {
      await cache.del(
        'products',
        ...[id.toString(), ...identifiers].flatMap((key) => [
          `product::${key}`,
          `product::${key}::extra`,
        ]),
        `product::${id}::docs`,
      );
    },
    async isValidRegex(regex: string) {
      try {
        await database.execute(sql`SELECT '' ~* ${regex}`);

        return true;
      } catch {
        return false;
      }
    },
    isUniqueViolation(error: unknown) {
      const err = error as { code?: string; cause?: { code?: string } };

      return err?.code === '23505' || err?.cause?.code === '23505';
    },
  },
);

server.schema('Error', {
  type: 'object',
  properties: {
    success: { type: 'boolean', const: false },
    errors: { type: 'array', items: { type: 'string' } },
  },
  required: ['success', 'errors'],
});

const responseDescriptions: Record<number, string> = {
  200: 'Success',
  201: 'Created',
  400: 'Invalid request',
  401: 'Missing or invalid admin token',
  404: 'Not found',
  409: 'Conflicts with an existing resource',
};

export function operation(
  summary: string,
  options: { body?: z.ZodType; success?: 200 | 201; errors?: number[] } = {},
) {
  const { $schema, ...schema } = options.body ? z.toJSONSchema(options.body, { io: 'input' }) : {};

  return {
    summary,
    ...(options.body
      ? {
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: schema as Record<string, any> },
            },
          },
        }
      : {}),
    responses: Object.fromEntries(
      [options.success ?? 200, ...(options.errors ?? [])].map((code) => [
        code,
        code < 400
          ? { description: responseDescriptions[code] }
          : {
              description: responseDescriptions[code],
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
      ]),
    ),
  };
}

const adminValidator = new server.Validator().httpRequest((ctr, end) => {
  if (!env.ADMIN_TOKEN)
    return end(
      ctr.status(ctr.$status.NOT_FOUND).print({ success: false, errors: ['Route not found'] }),
    );

  const authorization = ctr.headers.get('authorization', '');
  if (!authorization.startsWith('Bearer '))
    return end(
      ctr.status(ctr.$status.UNAUTHORIZED).print({ success: false, errors: ['Unauthorized'] }),
    );

  const hash = (value: string) => crypto.createHash('sha256').update(value).digest();
  if (!crypto.timingSafeEqual(hash(authorization.slice(7)), hash(env.ADMIN_TOKEN)))
    return end(
      ctr.status(ctr.$status.UNAUTHORIZED).print({ success: false, errors: ['Unauthorized'] }),
    );
});

export const globalAPIRouter = new server.FileLoader('/')
  .load('api/routes/global', {
    fileBasedRouting: true,
  })
  .export();

export const adminAPIRouter = new server.FileLoader('/admin')
  .document({
    tags: ['Admin'],
    security: [{ bearer: [] }],
    responses: {
      401: {
        description: responseDescriptions[401],
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
      },
    },
  })
  .validate(adminValidator.use({}))
  .load('api/routes/admin', {
    fileBasedRouting: true,
  })
  .export();

server.http((ctr) => {
  logger()
    .text(`${ctr.type.toUpperCase()} ${ctr.url.method}`, (c) => c.green)
    .text(':')
    .text(ctr.url.href, (c) => c.green)
    .text(ctr.client.ip.usual(), (c) => c.cyan)
    .text(ctr.context.ip.isProxied ? '(proxied)' : '(raw)', (c) => c.gray)
    .info();
});

server.rateLimit('httpRequest', (ctr) => {
  return ctr
    .status(ctr.$status.TOO_MANY_REQUESTS)
    .print({ success: false, errors: ['You are making too many requests! Slow down.'] });
});

server.error('httpRequest', (ctr, error) => {
  if (process.env.NODE_ENV === 'development')
    ctr
      .status(ctr.$status.INTERNAL_SERVER_ERROR)
      .print({ success: false, errors: [error.toString()] });
  else
    ctr
      .status(ctr.$status.INTERNAL_SERVER_ERROR)
      .print({ success: false, errors: ['An Unknown Server Error has occured'] });

  logger()
    .text('HTTP Request Error')
    .text('\n')
    .text(error.toString(), (c) => c.red)
    .error();
});

server.notFound(async (ctr) => {
  return ctr.status(ctr.$status.NOT_FOUND).print({ success: false, errors: ['Route not found'] });
});

server
  .start()
  .then((port) => {
    logger()
      .text('HTTP Server', (c) => c.redBright)
      .text(`(${Version}) started on port`)
      .text(port, (c) => c.cyan)
      .text(`(${(performance.now() - startTime).toFixed(1)}ms)`, (c) => c.gray)
      .info();
  })
  .catch((err: Error) => {
    logger()
      .text('HTTP Server', (c) => c.redBright)
      .text('failed starting')
      .text('\n')
      .text(err.stack!, (c) => c.red)
      .error();
  });
