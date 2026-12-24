-- ============================================================================
-- OUTSY Database Schema — Migration 0003: Storage Buckets & Reference Taxonomy
-- NOTE: Contains ONLY app reference taxonomy (activity categories & city names).
-- ZERO mock users, ZERO fake plans, ZERO fake messages, ZERO fake expenses.
-- ============================================================================

-- Storage Buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('plan-media', 'plan-media', true, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('chat-media', 'chat-media', false, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('receipts', 'receipts', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('verification', 'verification', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Storage Policies: avatars (user owns folder <uid>/...)
CREATE POLICY "avatars_read_all" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY "avatars_write_own" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "avatars_update_own" ON storage.objects FOR UPDATE
  USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "avatars_delete_own" ON storage.objects FOR DELETE
  USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Storage Policies: plan-media (authenticated upload inside <uid>/...)
CREATE POLICY "plan_media_read_all" ON storage.objects FOR SELECT USING (bucket_id = 'plan-media');
CREATE POLICY "plan_media_write_own" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'plan-media' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Storage Policies: chat-media (PRIVATE — path: <conversation_id>/<filename>)
CREATE POLICY "chat_media_read_member" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'chat-media'
    AND (is_admin() OR is_conversation_member(((storage.foldername(name))[1])::uuid))
  );
CREATE POLICY "chat_media_insert_member" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'chat-media'
    AND is_conversation_member(((storage.foldername(name))[1])::uuid)
  );

-- Storage Policies: receipts (PRIVATE — path: <plan_id>/<expense_id>/<filename>)
CREATE POLICY "receipts_storage_read_participant" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'receipts'
    AND (is_admin() OR is_plan_participant(((storage.foldername(name))[1])::uuid))
  );
CREATE POLICY "receipts_storage_insert_participant" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'receipts'
    AND is_plan_participant(((storage.foldername(name))[1])::uuid)
  );

-- Storage Policies: verification (PRIVATE — path: <uid>/<filename>)
CREATE POLICY "verification_storage_read" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'verification'
    AND (auth.uid()::text = (storage.foldername(name))[1] OR is_admin())
  );
CREATE POLICY "verification_storage_insert" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'verification'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Reference Activity Categories (specified in product requirements)
INSERT INTO activity_categories (slug, name, icon, color, description, sort_order)
VALUES
  ('movies', 'Movies', 'film', '#5B3DF5', 'Cinema screenings, indie films & premieres', 1),
  ('cafes', 'Cafes', 'cafe', '#D97706', 'Coffee catch-ups, study sessions & bakeries', 2),
  ('dining', 'Dining', 'restaurant', '#FF6B4A', 'Restaurants, street food & dinner clubs', 3),
  ('concerts', 'Concerts', 'musical-notes', '#EC4899', 'Live gigs, festivals & stand-up shows', 4),
  ('music', 'Music', 'headset', '#8B5CF6', 'Jam sessions, vinyl listening & karaoke', 5),
  ('shopping', 'Shopping', 'bag', '#0EA5E9', 'Thrift runs, malls & flea markets', 6),
  ('sports', 'Sports', 'trophy', '#16A34A', 'Matches, screenings & casual play', 7),
  ('badminton', 'Badminton', 'tennisball', '#10B981', 'Court bookings & friendly doubles', 8),
  ('cricket', 'Cricket', 'baseball', '#059669', 'Turf matches, nets & box cricket', 9),
  ('football', 'Football', 'football', '#15803D', '5-a-side, turf games & watch parties', 10),
  ('gym', 'Gym', 'barbell', '#4F46E5', 'Strength workouts & fitness buddies', 11),
  ('running', 'Running', 'walk', '#EA580C', 'Morning jogs, 5Ks & marathon prep', 12),
  ('cycling', 'Cycling', 'bicycle', '#0284C7', 'Sunrise rides & weekend trails', 13),
  ('road-trips', 'Road trips', 'car', '#2563EB', 'Day drives & highway getaways', 14),
  ('travel', 'Travel', 'airplane', '#7C3AED', 'Weekend trips & group explorations', 15),
  ('hiking', 'Hiking', 'trail-sign', '#166534', 'Treks, nature walks & sunrise hills', 16),
  ('gaming', 'Gaming', 'game-controller', '#6D28D9', 'Board games, esports & arcades', 17),
  ('workshops', 'Workshops', 'brush', '#DB2777', 'Pottery, cooking, art & skill sessions', 18),
  ('parties', 'Parties', 'sparkles', '#F97316', 'Social mixers, rooftops & celebrations', 19),
  ('local-events', 'Local events', 'calendar', '#0D9488', 'Pop-ups, book clubs & city happenings', 20),
  ('other', 'Other activities', 'compass', '#64748B', 'Anything fun worth doing together', 21)
ON CONFLICT (slug) DO NOTHING;

-- Reference Supported Cities (admin-manageable geography list)
INSERT INTO supported_cities (name, state, country, currency, latitude, longitude, sort_order)
VALUES
  ('Bengaluru', 'Karnataka', 'India', 'INR', 12.9716, 77.5946, 1),
  ('Mumbai', 'Maharashtra', 'India', 'INR', 19.0760, 72.8777, 2),
  ('Delhi NCR', 'Delhi', 'India', 'INR', 28.6139, 77.2090, 3),
  ('Hyderabad', 'Telangana', 'India', 'INR', 17.3850, 78.4867, 4),
  ('Pune', 'Maharashtra', 'India', 'INR', 18.5204, 73.8567, 5),
  ('Chennai', 'Tamil Nadu', 'India', 'INR', 13.0827, 80.2707, 6)
ON CONFLICT (name) DO NOTHING;
