CREATE TABLE "product_doc_categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"productId" integer NOT NULL,
	"slug" varchar(51) NOT NULL,
	"name" varchar(51) NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"created" timestamp DEFAULT now() NOT NULL,
	"updated" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_doc_pages" (
	"id" serial PRIMARY KEY NOT NULL,
	"categoryId" integer NOT NULL,
	"slug" varchar(51) NOT NULL,
	"title" varchar(255) NOT NULL,
	"content" text NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"created" timestamp DEFAULT now() NOT NULL,
	"updated" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "product_doc_categories" ADD CONSTRAINT "product_doc_categories_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_doc_pages" ADD CONSTRAINT "product_doc_pages_categoryId_product_doc_categories_id_fk" FOREIGN KEY ("categoryId") REFERENCES "public"."product_doc_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "productDocCategories_productId_slug_idx" ON "product_doc_categories" USING btree ("productId","slug");--> statement-breakpoint
CREATE INDEX "productDocCategories_productId_idx" ON "product_doc_categories" USING btree ("productId");--> statement-breakpoint
CREATE UNIQUE INDEX "productDocPages_categoryId_slug_idx" ON "product_doc_pages" USING btree ("categoryId","slug");--> statement-breakpoint
CREATE INDEX "productDocPages_categoryId_idx" ON "product_doc_pages" USING btree ("categoryId");