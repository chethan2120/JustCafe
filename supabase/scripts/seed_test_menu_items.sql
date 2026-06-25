-- Seed test menu items with free image URLs.
--
-- Run this in Supabase SQL Editor (once) to quickly verify:
-- - Admin add/edit/delete flow
-- - Customer menu listing
-- - Multi-image detail modal
--
-- Safe re-run behavior:
-- This script deletes only the exact test dish names below, then inserts fresh rows.

DELETE FROM public.menu_items
WHERE name IN (
  'Test Margherita Pizza',
  'Test Paneer Tikka Wrap',
  'Test Choco Cold Coffee',
  'Test Veg Hakka Noodles',
  'Test Chicken Biryani'
);

INSERT INTO public.menu_items (name, price, image, images, category, item_type, is_available)
VALUES
  (
    'Test Margherita Pizza',
    249,
    'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1200&q=80',
    jsonb_build_array(
      'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1548365328-9f547fb0953b?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1593560708920-61dd98c46a4e?auto=format&fit=crop&w=1200&q=80'
    ),
    'Pizza Party',
    'veg',
    true
  ),
  (
    'Test Paneer Tikka Wrap',
    189,
    'https://images.unsplash.com/photo-1562967916-eb82221dfb92?auto=format&fit=crop&w=1200&q=80',
    jsonb_build_array(
      'https://images.unsplash.com/photo-1562967916-eb82221dfb92?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1526318896980-cf78c088247c?auto=format&fit=crop&w=1200&q=80'
    ),
    'Street Burgers & Wraps',
    'veg',
    true
  ),
  (
    'Test Choco Cold Coffee',
    149,
    'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=1200&q=80',
    jsonb_build_array(
      'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=1200&q=80'
    ),
    'Sips & Chills',
    'veg',
    true
  ),
  (
    'Test Veg Hakka Noodles',
    199,
    'https://images.unsplash.com/photo-1617622141573-33f9f7f1d7f9?auto=format&fit=crop&w=1200&q=80',
    jsonb_build_array(
      'https://images.unsplash.com/photo-1617622141573-33f9f7f1d7f9?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=1200&q=80'
    ),
    'Indo-Chinese Bowls',
    'veg',
    true
  ),
  (
    'Test Chicken Biryani',
    289,
    'https://images.unsplash.com/photo-1631515243349-e0cb75fb8d3a?auto=format&fit=crop&w=1200&q=80',
    jsonb_build_array(
      'https://images.unsplash.com/photo-1631515243349-e0cb75fb8d3a?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1563379091339-03246963d29a?auto=format&fit=crop&w=1200&q=80'
    ),
    'Biryani Nation',
    'non-veg',
    true
  );

-- Optional quick check:
-- SELECT name, category, item_type, image, images
-- FROM public.menu_items
-- WHERE name LIKE 'Test %'
-- ORDER BY name;
