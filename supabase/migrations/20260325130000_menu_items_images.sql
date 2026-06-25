-- Additional gallery images for menu items (URLs as JSON array). Keeps `image` as cover/first for list views.
ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.menu_items
  DROP CONSTRAINT IF EXISTS menu_items_images_is_array;

ALTER TABLE public.menu_items
  ADD CONSTRAINT menu_items_images_is_array
  CHECK (jsonb_typeof(images) = 'array');

UPDATE public.menu_items
SET images = jsonb_build_array(trim(both from image))
WHERE image IS NOT NULL AND btrim(image) <> ''
  AND images = '[]'::jsonb;
