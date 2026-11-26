-- Enhance student_verifications with live face photo (selfie), NIK (KTP), and USU faculty
-- and require KTM + KTP + Face Photo + Admin approval before borrowing or lending.

alter table public.student_verifications
  add column if not exists face_path text,
  add column if not exists nik text,
  add column if not exists faculty text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'student_verifications_nik_check'
  ) then
    alter table public.student_verifications
      add constraint student_verifications_nik_check
      check (nik is null or nik ~ '^[0-9]{16}$');
  end if;
end $$;

drop policy if exists "Pemohon menghapus dokumen sendiri" on storage.objects;
create policy "Pemohon menghapus dokumen sendiri" on storage.objects for delete to authenticated
  using (
    bucket_id = 'student-verifications'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1 from public.student_verifications v
      where v.ktm_path = name or v.ktp_path = name or v.face_path = name
    )
  );

drop function if exists public.submit_student_verification(text, text, text, text);

create or replace function public.submit_student_verification(
  p_student_number text,
  p_university text,
  p_ktm_path text,
  p_ktp_path text,
  p_face_path text,
  p_nik text,
  p_faculty text
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_student_number text := trim(coalesce(p_student_number, ''));
  v_university text := trim(coalesce(p_university, ''));
  v_nik text := regexp_replace(trim(coalesce(p_nik, '')), '\s+', '', 'g');
  v_faculty text := trim(coalesce(p_faculty, ''));
begin
  if auth.uid() is null
    or coalesce((auth.jwt()->>'is_anonymous')::boolean, false)
    or auth.jwt()->'app_metadata'->>'seru_role' = 'admin' then
    raise exception 'Akun pengguna diperlukan';
  end if;

  if length(v_student_number) not between 4 and 30
    or length(v_university) not between 3 and 100
    or (lower(v_university) not like '%sumatera utara%' and lower(v_university) not like '%usu%')
    or v_nik !~ '^[0-9]{16}$'
    or length(v_faculty) not between 2 and 100
    or p_ktm_path not like auth.uid()::text || '/ktm-%'
    or p_ktp_path not like auth.uid()::text || '/ktp-%'
    or p_face_path not like auth.uid()::text || '/face-%' then
    raise exception 'Data verifikasi KTM, KTP, atau foto wajah tidak valid';
  end if;

  if not exists (select 1 from storage.objects where bucket_id = 'student-verifications' and name = p_ktm_path)
    or not exists (select 1 from storage.objects where bucket_id = 'student-verifications' and name = p_ktp_path)
    or not exists (select 1 from storage.objects where bucket_id = 'student-verifications' and name = p_face_path) then
    raise exception 'Dokumen KTM, KTP, dan foto wajah harus terunggah lengkap';
  end if;

  insert into public.student_verifications (
    user_id, student_number, university, nik, faculty, ktm_path, ktp_path, face_path
  )
  values (
    auth.uid(), v_student_number, v_university, v_nik, v_faculty, p_ktm_path, p_ktp_path, p_face_path
  )
  on conflict (user_id) do update set
    student_number = excluded.student_number,
    university = excluded.university,
    nik = excluded.nik,
    faculty = excluded.faculty,
    ktm_path = excluded.ktm_path,
    ktp_path = excluded.ktp_path,
    face_path = excluded.face_path,
    status = 'Menunggu',
    reviewer_note = null,
    reviewed_at = null,
    updated_at = now()
  where public.student_verifications.status = 'Ditolak'
    or public.student_verifications.face_path is null;

  if not found then
    raise exception 'Pengajuan sebelumnya masih diproses atau sudah disetujui';
  end if;
end;
$$;

revoke all on function public.submit_student_verification(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.submit_student_verification(text, text, text, text, text, text, text) to authenticated;

create or replace function public.is_verified_student(p_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.student_verifications
    where user_id = p_user_id
      and status = 'Disetujui'
      and nullif(trim(ktm_path), '') is not null
      and nullif(trim(ktp_path), '') is not null
      and nullif(trim(face_path), '') is not null
  );
$$;

revoke all on function public.is_verified_student(uuid) from public;
grant execute on function public.is_verified_student(uuid) to anon, authenticated;
