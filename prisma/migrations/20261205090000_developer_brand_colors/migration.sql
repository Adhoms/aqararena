-- A developer's two brand colours: its client offers are drawn with them. Empty means AqarArena's own.
ALTER TABLE "Developer" ADD COLUMN "brandColor" TEXT, ADD COLUMN "accentColor" TEXT;

-- Written as "#rrggbb" (lib/catalog/brand.ts parseHex), lower case.
ALTER TABLE "Developer" ADD CONSTRAINT "Developer_brandColor_check" CHECK ("brandColor" IS NULL OR "brandColor" ~ '^#[0-9a-f]{6}$');
ALTER TABLE "Developer" ADD CONSTRAINT "Developer_accentColor_check" CHECK ("accentColor" IS NULL OR "accentColor" ~ '^#[0-9a-f]{6}$');
