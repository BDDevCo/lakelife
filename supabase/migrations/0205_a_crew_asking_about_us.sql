-- 0205 — A CREW ASKING ABOUT US
--
-- The third audience with no public page gets one (/for-crews), and this is
-- the half that makes it more than a poster.
--
-- A CREW CANNOT SIGN ITSELF UP, and that is deliberate and decided. Crews are
-- onboarded by hand: ops types what the crew said on the phone into
-- `crew_setup_proposals` (0181) and nothing counts until the crew taps confirm
-- on it themselves. There is no self-serve INSERT on `vendors` anywhere in
-- `src`. So the honest shape of a public crew door is a conversation — the
-- same conclusion 0164 reached for park owners, for the same reason.
--
-- ---------------------------------------- why not park_enquiries ----------
--
-- Wrong shape, and the shape is the whole value. "42 lots in Wolcottville"
-- and "two trucks, docks and lifts, Big Long and Pretty" are different
-- questions, and `lots integer` cannot hold the second. 0164 rejected
-- `marketing_contacts` on exactly this argument; reusing the park table here
-- would be the same mistake with the roles swapped.
--
-- ---------------------------------------- the reader ships with it --------
--
-- 0164 says it out loud and it is worth repeating, because it is the rule
-- being followed rather than a precedent being cited: a lead that lands in a
-- table nobody opens is worse than no form at all, because the person who
-- filled it in believes they have been heard. So the ops card that reads this
-- is in the same commit, on the Crews tab, above the roster — and
-- `handled_at` is what stops the list growing until somebody quietly gives up
-- on reading it.
--
-- NOTE ON THE NUMBER: 0204 was applied to production on 6 December 2026
-- (`the_office_can_link_it_for_her`) with no file in this tree, so 0204 is
-- taken and this is 0205. The gap is real and is somebody's to close.

create table if not exists public.crew_enquiries (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),

  -- WHO. A name and one way to reach them is the entire requirement. The
  -- asymmetry below is the design, same as 0164: a form that interrogates
  -- somebody who is only curious is a form they close.
  name        text not null check (length(btrim(name)) between 1 and 120),
  email       text not null check (length(btrim(email)) between 3 and 200 and position('@' in email) > 1),
  phone       text check (phone is null or length(btrim(phone)) <= 40),

  -- THE BUSINESS, not the person. A crew's certificate of insurance has to be
  -- named to the business (0152), so the business name is the thing that will
  -- have to match something later — worth capturing at the first contact even
  -- though nothing checks it here.
  company     text check (company is null or length(btrim(company)) <= 160),
  town        text check (town is null or length(btrim(town)) <= 160),

  -- WHAT THEY DO AND WHERE, in their own words and NOT as foreign keys.
  -- `service_types` and `service_lakes` on `vendors` are the real, enforced
  -- answers and they are set during onboarding, where somebody can ask a
  -- follow-up question. A picker here would make a stranger guess at our
  -- vocabulary before we have even spoken, and would quietly drop anybody who
  -- works water we have not listed — which is precisely who we want to hear
  -- from.
  works       text check (works is null or length(works) <= 400),
  waters      text check (waters is null or length(waters) <= 400),

  -- HOW BIG. The crew equivalent of 0164's lot count: a one-truck operator
  -- and a six-crew company are different conversations, and it is the one
  -- optional number most worth having asked for.
  crew_size   integer check (crew_size is null or (crew_size >= 0 and crew_size <= 1000)),

  note        text check (note is null or length(note) <= 2000),

  -- WHETHER ANYBODY HAS ANSWERED. Nullable = still waiting.
  handled_at  timestamptz,
  handled_by  uuid references public.users(id)
);

comment on table public.crew_enquiries is
  'A service business asking about LakeLife from /for-crews. Not a signup — '
  'crews are onboarded by hand (ops proposes, the crew confirms, 0181) — so '
  'this is the start of a conversation. Read by the ops console on the Crews '
  'tab; handled_at is what stops the list growing forever.';
comment on column public.crew_enquiries.works is
  'What they say they do, in their words. The enforced answer is '
  'vendors.service_types, set during onboarding — never derived from this.';
comment on column public.crew_enquiries.waters is
  'Which water they say they cover, in their words. The enforced answer is '
  'vendors.service_lakes — and a lake we do not serve yet is a reason to read '
  'this, not a reason to drop it.';
comment on column public.crew_enquiries.handled_at is
  'NULL means nobody has replied yet. The ops card counts these.';

create index if not exists crew_enquiries_waiting_idx
  on public.crew_enquiries (created_at desc)
  where handled_at is null;

-- WHO MAY TOUCH IT. The form writes through a server action on the service
-- client, so no client role needs INSERT — and `anon` holding INSERT on a
-- table fed by a public form is exactly how it fills with rubbish. RLS on, no
-- policy: ops reads it service-role and nobody else reads it at all. These
-- rows carry a stranger's name, email and phone.
alter table public.crew_enquiries enable row level security;
revoke all on public.crew_enquiries from anon, authenticated;

do $$
declare n int; ok boolean;
begin
  if (select count(*) from information_schema.role_table_grants
       where table_schema='public' and table_name='crew_enquiries'
         and grantee in ('anon','authenticated')) <> 0 then
    raise exception '0205: a client role can reach a table of strangers'' contact details';
  end if;
  if not (select relrowsecurity from pg_class
           where relname='crew_enquiries' and relnamespace='public'::regnamespace) then
    raise exception '0205: row level security is off';
  end if;

  -- An enquiry with no way to answer it is not an enquiry.
  ok := false;
  begin
    insert into public.crew_enquiries (name, email) values ('No Address', 'not-an-email');
  exception when others then ok := true;
  end;
  if not ok then
    raise exception '0205: an unreachable enquiry was accepted';
  end if;

  -- A crew of minus four is a typo that would read as a fact on the ops card.
  ok := false;
  begin
    insert into public.crew_enquiries (name, email, crew_size)
      values ('Negative', 'neg@example.com', -4);
  exception when others then ok := true;
  end;
  if not ok then
    raise exception '0205: a negative crew size was accepted';
  end if;

  -- And a real one is, with only the two required fields.
  insert into public.crew_enquiries (name, email) values ('0205 Proof', 'proof@example.com');
  select count(*) into n from public.crew_enquiries where handled_at is null;
  if n < 1 then
    raise exception '0205: a new enquiry did not read as waiting';
  end if;

  raise exception 'ROLLBACK_0205_PROOF';
exception when others then
  if sqlerrm <> 'ROLLBACK_0205_PROOF' then raise; end if;
end $$;
