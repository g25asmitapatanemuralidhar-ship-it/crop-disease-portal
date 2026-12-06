import { useCallback, useEffect, useState } from 'react';
import { supabase, isDbConfigured, type CropReport, type ExpertResponse } from '@/lib/supabase';

export function useReportsData() {
  const [reports, setReports] = useState<CropReport[]>([]);
  const [responses, setResponses] = useState<ExpertResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isDbConfigured) {
      setReports([]);
      setResponses([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const [reportsRes, responsesRes] = await Promise.all([
      supabase.from('crop_reports').select('*').order('created_at', { ascending: false }),
      supabase.from('expert_responses').select('*').order('created_at', { ascending: false }),
    ]);
    if (reportsRes.error) setError(reportsRes.error.message);
    else setReports((reportsRes.data ?? []) as CropReport[]);
    if (responsesRes.error) {
      // Farmers with no responses yet simply get an empty list
      setResponses([]);
    } else {
      setResponses((responsesRes.data ?? []) as ExpertResponse[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return { reports, responses, loading, error, refetch: load };
}

const urlCache = new Map<string, string>();

export async function getPhotoUrl(path: string): Promise<string | null> {
  if (!isDbConfigured) return null;
  if (urlCache.has(path)) return urlCache.get(path)!;
  const { data, error } = await supabase.storage.from('crop-photos').createSignedUrl(path, 3600);
  if (error || !data) return null;
  urlCache.set(path, data.signedUrl);
  return data.signedUrl;
}

export async function setReportStatus(reportId: string, status: CropReport['status']): Promise<string | null> {
  if (!isDbConfigured) return 'The database connection is not available in this preview yet.';
  const { error } = await supabase.from('crop_reports').update({ status }).eq('id', reportId);
  return error ? error.message : null;
}
