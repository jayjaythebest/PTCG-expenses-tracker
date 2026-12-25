import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { PRIMARY_OWNER } from '../data/collectionOwners';

// Settings for the public profile page (/u/<username>), stored in
// public.collection_profiles — one row, the account holder's. Writing here only
// changes settings; what a visitor can see is decided server-side by
// api/_lib/publicProfile.ts.

export interface PublicProfileSettings {
  enabled: boolean;
  username: string;
  displayName: string;
  bio: string;
  avatarPath: string | null;
  featuredIds: string[];
  showTotalValue: boolean;
  showCardCost: boolean;
}

export const EMPTY_PUBLIC_PROFILE: PublicProfileSettings = {
  enabled: false,
  username: '',
  displayName: '',
  bio: '',
  avatarPath: null,
  featuredIds: [],
  showTotalValue: false,
  showCardCost: false,
};

// Words that would read as part of the site rather than a person.
const RESERVED = new Set(['admin', 'api', 'app', 'demo', 'jvault', 'login', 'root', 'settings', 'support', 'www']);

export function usernameProblem(u: string): string | null {
  if (!u) return '請設定 username';
  if (u.length < 3 || u.length > 20) return '長度需為 3–20 個字元';
  if (!/^[a-z0-9_]+$/.test(u)) return '只能使用英文小寫、數字和底線';
  if (RESERVED.has(u)) return '這個名稱保留給系統使用';
  return null;
}

export class UsernameTakenError extends Error {
  constructor() { super('這個 username 已被使用'); }
}

export function avatarPublicUrl(path: string | null): string | null {
  return path ? supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl : null;
}

// Square, 256px, JPEG — the bucket caps uploads at 1 MB and nothing larger is
// ever displayed.
async function shrinkToAvatar(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  canvas.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256);
  bmp.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('無法處理這張圖片'))), 'image/jpeg', 0.85),
  );
}

export function usePublicProfile() {
  const [settings, setSettings] = useState<PublicProfileSettings>(EMPTY_PUBLIC_PROFILE);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from('collection_profiles')
        .select('*')
        .eq('owner', PRIMARY_OWNER)
        .maybeSingle();
      if (error) setLoadError(error.message);
      else if (data) {
        setSettings({
          enabled: data.enabled === true,
          username: data.username ?? '',
          displayName: data.display_name ?? '',
          bio: data.bio ?? '',
          avatarPath: data.avatar_path ?? null,
          featuredIds: data.featured_ids ?? [],
          showTotalValue: data.show_total_value === true,
          showCardCost: data.show_card_cost === true,
        });
      }
      setLoading(false);
    })();
  }, []);

  const save = async (s: PublicProfileSettings) => {
    const { error } = await supabase.from('collection_profiles').upsert({
      owner: PRIMARY_OWNER,
      enabled: s.enabled,
      username: s.username || null,
      display_name: s.displayName.trim() || null,
      bio: s.bio.trim() || null,
      avatar_path: s.avatarPath,
      featured_ids: s.featuredIds,
      show_total_value: s.showTotalValue,
      show_card_cost: s.showCardCost,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      if (error.code === '23505') throw new UsernameTakenError();
      throw new Error(error.message);
    }
    setSettings(s);
  };

  // Uploads a new avatar and returns its storage path. The caller saves the path;
  // the previous picture is removed only after that save succeeds.
  const uploadAvatar = async (file: File): Promise<string> => {
    const blob = await shrinkToAvatar(file);
    const path = `${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw new Error(error.message);
    return path;
  };

  const removeAvatar = async (path: string) => {
    await supabase.storage.from('avatars').remove([path]);
  };

  return { settings, loading, loadError, save, uploadAvatar, removeAvatar };
}
