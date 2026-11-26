'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Package,
  PanelLeft,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { supabase } from '@/lib/supabase';
import { formatRupiah, type Item } from '@/lib/items';
import { containsExternalContact, maskExternalContacts } from '@/lib/display-text';

type ChannelId = 'umum' | 'cari-barang' | 'tips-review';

type CommunityMessage = {
  id: number;
  channel: ChannelId;
  sender_id: string;
  sender_name: string;
  sender_badge: 'verified' | 'guest' | 'admin';
  body: string;
  shared_item_id: number | null;
  is_deleted: boolean;
  created_at: string;
};

type SharedItemPreview = Pick<Item, 'id' | 'title' | 'price_per_day' | 'category' | 'location' | 'image_url'>;

const CHANNELS: { id: ChannelId; label: string; description: string }[] = [
  { id: 'umum', label: 'Umum', description: 'Obrolan santai sesama mahasiswa USU.' },
  { id: 'cari-barang', label: 'Cari Barang', description: 'Tanya atau cari barang yang lagi kamu butuhkan untuk tugas & kegiatan kampus.' },
  { id: 'tips-review', label: 'Tips & Review', description: 'Berbagi pengalaman sewa dan rekomendasi alat kampus.' },
];

export default function CommunityPage() {
  const { user, loading: authLoading } = useAuth();
  const [channel, setChannel] = useState<ChannelId>('umum');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [sharedItems, setSharedItems] = useState<Record<number, SharedItemPreview>>({});
  const [myItems, setMyItems] = useState<SharedItemPreview[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isVerified, setIsVerified] = useState<boolean | null>(null);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  const isAdmin = user?.app_metadata.seru_role === 'admin';
  const isPermanent = Boolean(user && !user.is_anonymous);
  const blockedInput = containsExternalContact(body);

  async function hydrateSharedItems(itemIds: number[]) {
    const unique = Array.from(new Set(itemIds.filter(Boolean)));
    if (!unique.length) return;
    const { data } = await supabase
      .from('items')
      .select('id,title,price_per_day,category,location,image_url')
      .in('id', unique);
    if (data?.length) {
      setSharedItems(current => {
        const next = { ...current };
        for (const item of data as SharedItemPreview[]) next[item.id] = item;
        return next;
      });
    }
  }

  useEffect(() => {
    if (!user || user.is_anonymous || isAdmin) return;
    let active = true;
    void Promise.all([
      supabase.rpc('is_verified_student', { p_user_id: user.id }),
      supabase
        .from('items')
        .select('id,title,price_per_day,category,location,image_url')
        .eq('owner_id', user.id)
        .eq('is_available', true)
        .order('created_at', { ascending: false })
        .limit(20),
    ]).then(([verRes, itemRes]) => {
      if (!active) return;
      setIsVerified(verRes.error ? false : verRes.data === true);
      if (!itemRes.error && itemRes.data) setMyItems(itemRes.data as SharedItemPreview[]);
    });
    return () => {
      active = false;
    };
  }, [user, isAdmin]);

  useEffect(() => {
    let active = true;

    async function load() {
      const { data, error: loadError } = await supabase
        .from('community_messages')
        .select('id,channel,sender_id,sender_name,sender_badge,body,shared_item_id,is_deleted,created_at')
        .eq('channel', channel)
        .eq('is_deleted', false)
        .order('created_at', { ascending: true })
        .limit(100);

      if (!active) return;
      if (loadError) {
        setError('Pesan komunitas gagal dimuat. Pastikan migrasi database komunitas sudah dijalankan.');
        setMessages([]);
      } else {
        const rows = (data ?? []) as CommunityMessage[];
        setMessages(rows);
        const ids = rows.map(r => r.shared_item_id).filter((id): id is number => id !== null);
        void hydrateSharedItems(ids);
      }
      setLoading(false);
    }

    void load();

    const realtime = supabase
      .channel(`community:${channel}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'community_messages', filter: `channel=eq.${channel}` },
        payload => {
          const incoming = payload.new as CommunityMessage;
          if (!active || incoming.is_deleted) return;
          setMessages(current => (current.some(m => m.id === incoming.id) ? current : [...current, incoming]));
          if (incoming.shared_item_id) void hydrateSharedItems([incoming.shared_item_id]);
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'community_messages', filter: `channel=eq.${channel}` },
        payload => {
          const updated = payload.new as CommunityMessage;
          if (!active) return;
          if (updated.is_deleted) {
            setMessages(current => current.filter(m => m.id !== updated.id));
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(realtime);
    };
  }, [channel]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading]);

  function selectChannel(id: ChannelId) {
    if (id !== channel) {
      setLoading(true);
      setError('');
      setChannel(id);
    }
    setSidebarOpen(false);
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || sending) return;
    const trimmed = body.trim();
    if (!trimmed) return;
    if (containsExternalContact(trimmed)) {
      setError('Nomor HP atau tautan WhatsApp/Telegram tidak diperbolehkan di Komunitas SERU.');
      return;
    }

    setSending(true);
    setError('');
    const { data, error: insertError } = await supabase
      .from('community_messages')
      .insert({
        channel,
        sender_id: user.id,
        body: trimmed,
        shared_item_id: selectedItemId,
      })
      .select('id,channel,sender_id,sender_name,sender_badge,body,shared_item_id,is_deleted,created_at')
      .single();

    if (insertError) {
      setError(
        insertError.message.includes('Nomor HP')
          ? 'Nomor HP atau tautan WhatsApp/Telegram tidak diperbolehkan di Komunitas SERU.'
          : 'Pesan gagal dikirim. Coba lagi sebentar.',
      );
    } else if (data) {
      const sent = data as CommunityMessage;
      setMessages(current => (current.some(m => m.id === sent.id) ? current : [...current, sent]));
      if (sent.shared_item_id) void hydrateSharedItems([sent.shared_item_id]);
      setBody('');
      setSelectedItemId(null);
      setPickerOpen(false);
    }
    setSending(false);
  }

  async function removeMessage(messageId: number) {
    if (deletingId !== null) return;
    setDeletingId(messageId);
    setError('');
    const { error: delError } = await supabase.rpc('delete_community_message', { p_message_id: messageId });
    if (delError) setError('Pesan gagal dihapus.');
    else setMessages(current => current.filter(m => m.id !== messageId));
    setDeletingId(null);
  }

  const activeChannel = CHANNELS.find(c => c.id === channel) ?? CHANNELS[0];
  const selectedItem = myItems.find(item => item.id === selectedItemId) ?? null;

  return (
    <div className="page-container">
      <div className="mx-auto max-w-5xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
              <Users size={14} /> Komunitas Mahasiswa USU
            </p>
            <h1 className="mt-1 text-2xl font-extrabold">Komunitas SERU</h1>
          </div>
          {!authLoading && user && !isAdmin && isVerified === false && (
            <Link
              href="/verification"
              className="inline-flex items-center gap-2 rounded-full bg-mint/50 px-4 py-2 text-xs font-bold text-primary hover:bg-mint/70"
            >
              <ShieldCheck size={15} /> Status kamu: (guest) · Verifikasi KTM/KTP →
            </Link>
          )}
        </header>

        <section className="relative flex h-[min(640px,76dvh)] overflow-hidden rounded-2xl border border-primary/10 bg-white">
          {sidebarOpen && (
            <div
              onClick={() => setSidebarOpen(false)}
              className="absolute inset-0 z-10 bg-black/20 backdrop-blur-[1px]"
              aria-hidden="true"
            />
          )}

          <aside
            aria-label="Saluran diskusi"
            className={`absolute inset-y-0 left-0 z-20 flex w-60 flex-col border-r border-primary/10 bg-white p-3 shadow-lg transition-transform duration-200 ${
              sidebarOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            <div className="mb-2 flex items-center justify-between px-2 pt-1">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Saluran Diskusi</p>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Tutup sidebar"
                className="rounded-full p-1 text-muted-foreground hover:bg-background hover:text-primary"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-1">
              {CHANNELS.map(item => {
                const active = item.id === channel;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectChannel(item.id)}
                    className={`block w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                      active ? 'bg-mint/45 text-primary' : 'text-muted-foreground hover:bg-background hover:text-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-3 border-b border-primary/10 px-4 py-3.5 sm:px-5">
              <button
                type="button"
                onClick={() => setSidebarOpen(current => !current)}
                aria-expanded={sidebarOpen}
                aria-label="Buka pilihan saluran diskusi"
                className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/15 text-primary transition-colors hover:bg-mint/25"
              >
                <PanelLeft size={18} />
              </button>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-primary">{activeChannel.label}</h2>
                <p className="truncate text-xs text-muted-foreground">{activeChannel.description}</p>
              </div>
            </div>

            <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-background/50 p-4 sm:p-5">
              {loading ? (
                <p role="status" className="text-sm text-muted-foreground">Memuat percakapan...</p>
              ) : messages.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-primary/20 bg-white p-6 text-center text-sm text-muted-foreground">
                  Belum ada pesan di <strong>{activeChannel.label}</strong>. Mulai percakapan pertama sekarang!
                </div>
              ) : (
                messages.map(msg => {
                  const mine = user?.id === msg.sender_id;
                  const canDelete = mine || isAdmin;
                  const attached = msg.shared_item_id ? sharedItems[msg.shared_item_id] : null;
                  const displayName =
                    msg.sender_badge === 'guest' ? `${msg.sender_name}(guest)` : msg.sender_name;

                  return (
                    <article
                      key={msg.id}
                      className={`rounded-2xl border p-3.5 ${
                        mine
                          ? 'ml-auto max-w-[90%] border-primary/20 bg-mint/20 sm:max-w-[82%]'
                          : 'mr-auto max-w-[90%] border-primary/10 bg-white sm:max-w-[82%]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-foreground">{displayName}</span>
                          {msg.sender_badge === 'verified' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                              <ShieldCheck size={11} /> Mahasiswa USU
                            </span>
                          )}
                          {msg.sender_badge === 'admin' && (
                            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-white">
                              Admin SERU
                            </span>
                          )}
                          {msg.sender_badge === 'guest' && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                              Belum verifikasi
                            </span>
                          )}
                          <span className="text-[11px] text-muted-foreground">
                            {new Date(msg.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === msg.id}
                            onClick={() => void removeMessage(msg.id)}
                            aria-label="Hapus pesan"
                            className="rounded-full p-1 text-muted-foreground hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>

                      <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                        {maskExternalContacts(msg.body)}
                      </p>

                      {attached && (
                        <Link
                          href={`/items/${attached.id}`}
                          className="mt-2.5 flex items-center gap-3 rounded-xl border border-primary/15 bg-white p-2.5 transition-colors hover:border-primary/40"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={attached.image_url}
                            alt={attached.title}
                            className="size-12 shrink-0 rounded-lg object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-primary">{attached.title}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatRupiah(attached.price_per_day)} /hari · {attached.location}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-white">
                            Lihat →
                          </span>
                        </Link>
                      )}
                    </article>
                  );
                })
              )}
            </div>

            <div className="border-t border-primary/10 bg-white p-3 sm:p-4">
              {blockedInput && (
                <p role="alert" className="mb-2.5 flex items-start gap-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                  <span>
                    Nomor HP dan tautan WhatsApp/Telegram tidak diperbolehkan. Gunakan tombol <strong>Bagikan Barang</strong> atau chat pesanan.
                  </span>
                </p>
              )}

              {error && (
                <p role="alert" className="mb-2.5 rounded-xl bg-red-50 p-2.5 text-xs text-red-700">
                  {error}
                </p>
              )}

              {selectedItem && (
                <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl bg-mint/25 px-3 py-2 text-xs text-primary">
                  <span className="truncate font-semibold">
                    Lampiran barang: {selectedItem.title} ({formatRupiah(selectedItem.price_per_day)}/hari)
                  </span>
                  <button type="button" onClick={() => setSelectedItemId(null)} aria-label="Hapus lampiran barang">
                    <X size={15} />
                  </button>
                </div>
              )}

              {pickerOpen && myItems.length > 0 && (
                <div className="mb-2.5 max-h-40 space-y-1 overflow-y-auto rounded-xl border border-primary/15 bg-background/60 p-2">
                  <p className="px-2 text-[11px] font-bold text-muted-foreground">Pilih barang milikmu untuk dibagikan:</p>
                  {myItems.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedItemId(item.id);
                        setPickerOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-white"
                    >
                      <span className="truncate font-semibold text-primary">{item.title}</span>
                      <span className="shrink-0 text-muted-foreground">{formatRupiah(item.price_per_day)}/hari</span>
                    </button>
                  ))}
                </div>
              )}

              {authLoading ? (
                <p className="text-xs text-muted-foreground">Memuat sesi...</p>
              ) : !user ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>Masuk untuk ikut mengobrol di Komunitas SERU.</span>
                  <Link href="/login?next=%2Fcommunity" className="rounded-full bg-primary px-4 py-2 font-semibold text-white">
                    Masuk
                  </Link>
                </div>
              ) : (
                <form onSubmit={event => void sendMessage(event)} className="flex items-center gap-2">
                  {isPermanent && myItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPickerOpen(current => !current)}
                      title="Bagikan barang SERU"
                      aria-label="Bagikan barang milikmu"
                      className={`flex size-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        pickerOpen || selectedItemId
                          ? 'border-primary bg-mint/40 text-primary'
                          : 'border-primary/20 text-primary hover:bg-mint/20'
                      }`}
                    >
                      <Package size={18} />
                    </button>
                  )}
                  <input
                    type="text"
                    value={body}
                    onChange={event => setBody(event.target.value)}
                    placeholder={
                      isVerified === false && !isAdmin
                        ? 'Kirim pesan sebagai (guest)...'
                        : `Tulis pesan di ${activeChannel.label}...`
                    }
                    maxLength={800}
                    disabled={sending}
                    aria-label="Tulis pesan komunitas"
                    className="flex-1 rounded-full border border-primary/20 bg-background/40 px-4 py-2.5 text-sm outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    disabled={sending || !body.trim() || blockedInput}
                    aria-label="Kirim pesan"
                    className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white hover:bg-primary/90 disabled:opacity-40"
                  >
                    <Send size={17} />
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
