-- 0204 — "RING THEM AND THEY CAN LINK IT FOR YOU." NOBODY COULD.
--
-- A resident's own screen has told her, since the claim path shipped: "No slip
-- — ring them and they can either print one or link it for you." The first
-- half is true. The second never was.
--
-- `park_renters.user_id` has exactly two writers, `claim_park_file` and
-- `claim_park_file_by_invite`, and both take the person from `auth.uid()` and
-- nothing from the wire — correctly, because a file attaching to an account
-- somebody else named is the shape of every abuse this design exists to stop.
-- 0128's guard then refuses even the direct route when the claimer is a park
-- member, and points at an escape hatch:
--
--     coalesce(current_setting('lakelife.ops_claim_override', true), '') <> 'on'
--         -> 'a park manager cannot claim a resident file — ask ops'
--
-- **Nothing in the repository has ever set that setting.** The error names a
-- door that does not exist. Two consequences, both landing on 1 January:
--
--   1. The household on lot 14 who cannot manage a QR code and a six-character
--      slip has no path at all. The office looks for the button; there isn't
--      one, and there is no way to build one from a screen.
--   2. The park's own owner cannot rehearse the resident path on his own park,
--      because he is the park member the guard refuses — so the one person who
--      could find the next defect before nineteen families do cannot walk it.
--
-- ---------------------------------------------------------------------------
-- THIS IS THE FLOW 0130 SAID WOULD EARN THE COLUMN BACK.
--
-- 0130 dropped `assisted_by_user_id` on purpose, and said why: nothing in the
-- claim path could establish it, because "the authenticated session is the
-- RESIDENT'S, so a park member standing in the room is invisible to the
-- database, and any value the browser passed would be a claim the caller made
-- about themselves". It closed with the condition for its return — "the
-- assisted flow that earns it, where the OFFICE is the authenticated caller
-- and the resident is present, which is a different function with a different
-- proof obligation".
--
-- That is this function. The office is `auth.uid()`, so the helper is a fact
-- the database observed rather than a string it was handed, and the column
-- comes back as the thing that distinguishes a file she took herself from one
-- taken for her.
--
-- ---------------------------------------------------------------------------
-- WHAT THIS DOOR DELIBERATELY DOES NOT DO.
--
-- It does not create an account. Minting a login for another person — setting
-- their password, confirming their address — is a different and far heavier
-- act than attaching one that already exists, and `release_park_claim` would
-- not undo it. She signs up (which since today needs no mobile number), or the
-- park emails her an invite; then the office attaches it.
--
-- It does not refuse an ops or a park-member account as the target. That is
-- the case 0128 named when it wrote "a genuine owner-resident — The Haven's
-- Lot 11 is one — goes through ops, deliberately", and it is also what lets
-- the owner rehearse.
--
-- It does not require the account's address to match the email the park has on
-- file for the household, because most households will sign up with whatever
-- address they actually use. The protections are instead: ops only, one
-- account only (an ambiguous address is refused rather than resolved), never
-- onto a file that is already claimed, the matched address returned to the
-- screen so a mistype is visible at once, reversible by
-- `release_park_claim`, and recorded with the assisting account's id.

-- ------------------------------------------------- the column, re-earned --

alter table public.park_renter_claim_events
  add column if not exists assisted_by_user_id uuid;

-- NO FOREIGN KEY, for the reason 0128 gives for `actor_user_id`: an FK with
-- ON DELETE SET NULL would let deleting an account erase the only record of
-- who took a file on somebody's behalf.
comment on column public.park_renter_claim_events.assisted_by_user_id is
  'The OFFICE account that attached this file for the resident, via '
  'ops_claim_park_file_for. Null on every claim a household made itself — '
  'which is what makes a non-null value meaningful. Dropped in 0130 because '
  'nothing could establish it truthfully; restored in 0204 with the flow '
  'where the helper IS the authenticated caller.';

-- ----------------------------------------------------------- the door ----

create or replace function public.ops_claim_park_file_for(
  p_renter_id uuid,
  p_email     text
) returns text
language plpgsql
security definer
set search_path = public, auth, extensions, pg_temp
as $$
declare
  v_actor  uuid := auth.uid();
  v_file   public.park_renters%rowtype;
  v_email  text := lower(trim(coalesce(p_email, '')));
  v_n      integer;
  v_target uuid;
begin
  if v_actor is null then return 'ops_claim_not_signed_in'; end if;
  -- OPS ONLY. A park member reaching this would be the exact abuse 0128's
  -- guard refuses, with the override handed to them.
  if not public.ll_is_ops() then return 'ops_claim_not_ops'; end if;
  if v_email = '' then return 'ops_claim_no_email'; end if;

  select * into v_file from public.park_renters where id = p_renter_id;
  if v_file.id is null then return 'ops_claim_no_file'; end if;
  -- ALREADY HERS, OR SOMEBODY ELSE'S. Either way this is not the door: a file
  -- changing hands between accounts goes release-then-claim, so the log shows
  -- both halves.
  if v_file.user_id is not null then return 'ops_claim_already_set_up'; end if;
  if v_file.claim_declined_at is not null then return 'ops_claim_declined'; end if;

  -- ONE ACCOUNT, OR NONE. An address matching two accounts is returned as
  -- ambiguous rather than resolved to whichever row came back first: picking
  -- one would attach a household's ledger to an arbitrary person.
  select count(*) into v_n from auth.users u where lower(u.email) = v_email;
  if v_n = 0 then return 'ops_claim_no_account'; end if;
  if v_n > 1 then return 'ops_claim_ambiguous_email'; end if;
  select u.id into v_target from auth.users u where lower(u.email) = v_email;

  -- TWO FILES AT ONE PARK ON ONE LOGIN is a state the resident screen cannot
  -- render — it picks one file and offers no switcher — so this door must not
  -- create it. The household with two lots is a real case and needs the
  -- screen built first.
  if exists (
    select 1 from public.park_renters r
     where r.park_id = v_file.park_id and r.user_id = v_target
  ) then return 'ops_claim_account_has_a_file'; end if;

  -- THE OVERRIDE, TRANSACTION-LOCAL AND CLOSED AGAIN IMMEDIATELY. `is_local`
  -- true means it cannot outlive the transaction even if the update raises;
  -- clearing it straight after means it cannot reach a later statement in the
  -- same transaction either, so the guard is open for exactly one write.
  perform set_config('lakelife.ops_claim_override', 'on', true);
  update public.park_renters set user_id = v_target where id = p_renter_id;
  perform set_config('lakelife.ops_claim_override', '', true);

  -- 'claimed' because the file genuinely changed hands, and the actor is the
  -- household whose it now is — that is what every reader of this log means by
  -- actor, and `actor_email` is snapshotted off it by 0130's trigger. The
  -- office is recorded beside it, which is the only thing that says she did
  -- not do this herself.
  insert into public.park_renter_claim_events
    (renter_id, park_id, event, actor_user_id, assisted_by_user_id)
  values (p_renter_id, v_file.park_id, 'claimed', v_target, v_actor);

  return 'claimed';
end $$;

comment on function public.ops_claim_park_file_for(uuid, text) is
  'OPS ONLY. Attaches an existing account to an unclaimed park file for a '
  'household who cannot do it herself — the sentence her own screen has been '
  'promising. Sets 0128''s ops_claim_override for exactly one write. Creates '
  'no account, and refuses an address matching none or several.';

-- ------------------------------------------------------------- the grants --
--
-- A SECURITY DEFINER function is callable by PUBLIC unless told otherwise, and
-- `anon` is the key in every page bundle.
revoke execute on function public.ops_claim_park_file_for(uuid, text) from public, anon;

-- --------------------------------------------------------- post-conditions --
--
-- Proved here rather than trusted, because every claim in the comments above
-- is about a guard, and a guard nobody probed is a comment.
do $$
declare
  v_n integer;
begin
  -- The column is back.
  select count(*) into v_n
    from information_schema.columns
   where table_schema = 'public'
     and table_name = 'park_renter_claim_events'
     and column_name = 'assisted_by_user_id';
  if v_n <> 1 then
    raise exception 'ROLLBACK_POSTCONDITION: assisted_by_user_id did not come back';
  end if;

  -- The door exists, and anon cannot open it.
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'ops_claim_park_file_for'
  ) then
    raise exception 'ROLLBACK_POSTCONDITION: ops_claim_park_file_for is missing';
  end if;
  if has_function_privilege('anon', 'public.ops_claim_park_file_for(uuid, text)', 'execute') then
    raise exception 'ROLLBACK_POSTCONDITION: anon can call ops_claim_park_file_for';
  end if;

  -- THE GUARD IT OPENS IS STILL SHUT BY DEFAULT. If 0128's refusal were ever
  -- removed, this door would stop being the only way in and the comments above
  -- would be describing a protection that is gone.
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'park_renters_claim_guard'
       and pg_get_functiondef(p.oid) like '%a park manager cannot claim a resident file%'
  ) then
    raise exception 'ROLLBACK_POSTCONDITION: 0128''s park-member refusal is gone';
  end if;
end $$;
