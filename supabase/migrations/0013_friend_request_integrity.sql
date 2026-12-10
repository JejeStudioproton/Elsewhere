-- Prevent a recipient from rewriting the identity of a friend request while responding.
-- This closes a gap where RLS checked the recipient and final status but did not
-- guarantee sender_id/recipient_id remained unchanged.
CREATE OR REPLACE FUNCTION public.prevent_friend_request_identity_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.sender_id IS DISTINCT FROM OLD.sender_id
     OR NEW.recipient_id IS DISTINCT FROM OLD.recipient_id THEN
    RAISE EXCEPTION 'Friend request participants cannot be changed'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.status IS DISTINCT FROM 'pending'
     OR NEW.status NOT IN ('accepted', 'declined') THEN
    RAISE EXCEPTION 'Only pending friend requests can be accepted or declined'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS friend_request_identity_guard ON public.friend_requests;
CREATE TRIGGER friend_request_identity_guard
BEFORE UPDATE ON public.friend_requests
FOR EACH ROW
EXECUTE FUNCTION public.prevent_friend_request_identity_change();
