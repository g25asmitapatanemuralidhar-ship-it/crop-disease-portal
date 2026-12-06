import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  GraduationCap, FileUp, Clock, CheckCircle2, Eye, XCircle, Send, Info, UserCircle2,
} from 'lucide-react';
import { PageHeader, SectionHeading, SampleDataNote, Modal, Spinner, EmptyState, ErrorNote, ConfirmDialog } from '@/components/ui';
import ReportTracker from '@/components/ReportTracker';
import { useAuth } from '@/context/AuthContext';
import { useReportsData, getPhotoUrl, setReportStatus } from '@/hooks/useReportsData';
import { EXPERTS } from '@/data/knowledge';
import { supabase, STATUS_LABELS, statusColor, type CropReport, type ExpertResponse } from '@/lib/supabase';

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ExpertSolutions() {
  const { profile } = useAuth();
  const { reports, responses, loading, error, refetch } = useReportsData();
  const [selected, setSelected] = useState<CropReport | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [confirmResolve, setConfirmResolve] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const isExpert = profile?.role === 'expert' && profile.expert_status === 'approved';
  const myReports = useMemo(
    () => (profile ? reports.filter((r) => r.user_id === profile.id) : []),
    [reports, profile]
  );
  const visibleReports = profile ? (isExpert ? reports : myReports) : [];
  const responsesByReport = useMemo(() => {
    const map = new Map<string, ExpertResponse>();
    for (const r of responses) map.set(r.report_id, r);
    return map;
  }, [responses]);

  useEffect(() => {
    let cancelled = false;
    setPhotoUrl(null);
    if (selected?.photo_url) {
      getPhotoUrl(selected.photo_url).then((u) => { if (!cancelled) setPhotoUrl(u); });
    }
    return () => { cancelled = true; };
  }, [selected]);

  const markResolved = async () => {
    if (!selected) return;
    const err = await setReportStatus(selected.id, 'resolved');
    setConfirmResolve(false);
    if (err) return setStatusError(err);
    setStatusError(null);
    setSelected({ ...selected, status: 'resolved' });
    refetch();
  };

  return (
    <div>
      <PageHeader title="Expert Solutions" subtitle="Get trusted agricultural guidance and expert recommendations for your crop problems.">
        <div className="flex flex-wrap items-center gap-3 mt-6">
          <SampleDataNote label="Expert profiles below are demonstration data" />
          <Link to="/report" className="btn-accent !py-2 !px-4 text-sm"><FileUp className="w-4 h-4" /> Report a Problem</Link>
        </div>
      </PageHeader>

      <div className="container-page py-12">
        {/* Expert profiles */}
        <SectionHeading title="Meet Our Agricultural Experts" subtitle="Qualified specialists available for consultation on crop diseases, soil health and pest management." />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-14">
          {EXPERTS.map((ex, i) => (
            <motion.div
              key={ex.id}
              initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={{ delay: i * 0.07 }}
              className="card overflow-hidden"
            >
              <div className="h-40 overflow-hidden">
                <img src={ex.photo} alt={ex.name} className="w-full h-full object-cover" />
              </div>
              <div className="p-5">
                <h3 className="font-semibold text-ink">{ex.name}</h3>
                <p className="text-xs text-primary-700 font-semibold mt-0.5">{ex.specialization}</p>
                <p className="text-xs text-muted mt-1">{ex.qualification} • {ex.experience} experience</p>
                <p className="mt-3 text-sm text-muted leading-relaxed">{ex.bio}</p>
                <div className="mt-4 flex items-center justify-between">
                  <span className="badge bg-primary-50 text-primary-900"><Clock className="w-3.5 h-3.5" /> {ex.availability}</span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* My submitted questions */}
        <SectionHeading title={profile ? (isExpert ? 'All Farmer Reports' : 'My Submitted Questions') : 'My Submitted Questions'} subtitle={
          profile
            ? isExpert
              ? 'All reports submitted by farmers, newest first.'
              : 'Every report you submitted, with its current status and expert answer.'
            : 'Log in to see your reports and expert responses.'
        } />

        {statusError && <div className="mb-6"><ErrorNote message={statusError} /></div>}
        {error && <div className="mb-6"><ErrorNote message={error} /></div>}

        {!profile ? (
          <EmptyState
            icon={<UserCircle2 className="w-7 h-7 text-primary-600" />}
            title="Log in to view your reports"
            message="Your submitted reports and expert responses are linked to your account. Login or register to get started."
          />
        ) : loading ? (
          <Spinner label="Loading your reports..." />
        ) : visibleReports.length === 0 ? (
          <EmptyState
            icon={<FileUp className="w-7 h-7 text-primary-600" />}
            title="No reports yet"
            message="You haven't submitted any crop problems yet. Report a problem and track it here until it's resolved."
          />
        ) : (
          <div className="space-y-4">
            {visibleReports.map((r) => {
              const response = responsesByReport.get(r.id);
              return (
                <motion.div key={r.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h3 className="font-semibold text-ink truncate">{r.title || `${r.crop_name} problem`}</h3>
                        <span className={`badge ${statusColor(r.status)}`}>{STATUS_LABELS[r.status]}</span>
                      </div>
                      <p className="text-xs text-muted mt-1">
                        Report ID: <strong className="text-ink">{r.report_code}</strong> • {r.crop_name || 'Unknown crop'} • Submitted {formatDate(r.created_at)}
                        {isExpert && r.farmer_name && <> • Farmer: {r.farmer_name}{r.district ? `, ${r.district}` : ''}</>}
                      </p>
                    </div>
                    <button onClick={() => setSelected(r)} className="btn-outline shrink-0 !px-4 !py-2 text-xs">
                      <Eye className="w-4 h-4" /> View Details
                    </button>
                  </div>
                  {response && (
                    <div className="mt-4 rounded-xl bg-primary-50 border border-primary-100 p-4 flex gap-3">
                      <CheckCircle2 className="w-5 h-5 text-primary-700 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">Expert response from {response.expert_name || 'an expert'}</p>
                        <p className="text-sm text-muted line-clamp-2 mt-0.5">{response.diagnosis}</p>
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Report details modal */}
      <Modal open={!!selected} onClose={() => setSelected(null)} wide>
        {selected && (
          <div className="p-6 sm:p-8">
            <h3 className="text-xl font-bold text-ink pr-10">{selected.title || `${selected.crop_name} problem`}</h3>
            <p className="text-xs text-muted mt-1">
              Report ID: <strong className="text-ink">{selected.report_code}</strong> • Submitted {formatDate(selected.created_at)}
            </p>
            <div className="mt-4"><ReportTracker status={selected.status} /></div>

            <div className="mt-6 grid sm:grid-cols-2 gap-4 text-sm">
              {[
                ['Crop', [selected.crop_name, selected.crop_variety].filter(Boolean).join(' - ') || '-'],
                ['Growth stage', selected.growth_stage || '-'],
                ['Affected area', selected.affected_area || '-'],
                ['Location', [selected.village, selected.district, selected.state].filter(Boolean).join(', ') || '-'],
                ['Sowing date', selected.sowing_date || '-'],
                ['GPS', selected.gps_location || '-'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-cream p-3.5">
                  <div className="text-xs text-muted">{k}</div>
                  <div className="text-ink mt-0.5">{v}</div>
                </div>
              ))}
              <div className="rounded-xl bg-cream p-3.5 sm:col-span-2">
                <div className="text-xs text-muted">Problem description</div>
                <div className="text-ink mt-0.5">{selected.description}</div>
              </div>
              {selected.observations && (
                <div className="rounded-xl bg-cream p-3.5 sm:col-span-2">
                  <div className="text-xs text-muted">Additional observations</div>
                  <div className="text-ink mt-0.5">{selected.observations}</div>
                </div>
              )}
            </div>

            {selected.photo_url && (
              <div className="mt-4 rounded-xl bg-cream p-4">
                <div className="text-xs text-muted mb-2">Uploaded crop photo</div>
                {photoUrl ? (
                  <img src={photoUrl} alt="Uploaded crop" className="rounded-lg max-h-72 object-contain w-full bg-white" />
                ) : (
                  <div className="text-sm text-muted py-6 text-center">Loading photo...</div>
                )}
              </div>
            )}

            {/* Expert response */}
            {responsesByReport.get(selected.id) ? (
              <ExpertResponseCard response={responsesByReport.get(selected.id)!} />
            ) : selected.status === 'resolved' ? (
              <div className="mt-6 rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex gap-2">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" /> This problem has been marked as resolved.
              </div>
            ) : (
              <div className="mt-6 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800 flex gap-2">
                <Clock className="w-5 h-5 shrink-0 mt-0.5" />
                {selected.status === 'submitted'
                  ? 'Your report has been submitted and is waiting for an expert to pick it up.'
                  : 'Your report is currently under review by an expert.'}
              </div>
            )}

            {/* Owner actions */}
            {profile && selected.user_id === profile.id && selected.status === 'answered' && (
              <button onClick={() => setConfirmResolve(true)} className="btn-primary mt-6">
                <CheckCircle2 className="w-4 h-4" /> Mark as Resolved
              </button>
            )}

            {isExpert && <ExpertReplyPanel report={selected} onDone={() => refetch()} />}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmResolve}
        title="Mark as resolved?"
        message="This confirms the expert guidance solved your crop problem. You can still view the response later."
        confirmLabel="Mark Resolved"
        onConfirm={markResolved}
        onCancel={() => setConfirmResolve(false)}
      />
    </div>
  );
}

function ExpertResponseCard({ response }: { response: ExpertResponse }) {
  return (
    <div className="mt-6 rounded-2xl border border-primary-100 bg-primary-50/50 p-5">
      <div className="flex items-center gap-3 mb-4">
        <span className="w-10 h-10 rounded-full bg-primary-900 flex items-center justify-center">
          <GraduationCap className="w-5 h-5 text-accent-400" />
        </span>
        <div>
          <div className="font-semibold text-ink text-sm">{response.expert_name || 'Agricultural Expert'}</div>
          <div className="text-xs text-muted">Verified expert response • {formatDate(response.created_at)}</div>
        </div>
      </div>
      <div className="space-y-3 text-sm">
        {[
          ['Diagnosis', response.diagnosis],
          ['Recommended solution', response.solution],
          ['Treatment guidance', response.treatment_guidance],
          ['Prevention recommendations', response.prevention],
          ['Fertilizer / pesticide guidance', response.fertilizer_guidance],
        ].filter(([, v]) => v).map(([k, v]) => (
          <div key={k as string} className="rounded-xl bg-white p-3.5 border border-primary-100">
            <div className="text-xs font-semibold text-primary-900">{k}</div>
            <p className="text-ink/85 mt-1 leading-relaxed">{v}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ExpertReplyPanel({ report, onDone }: { report: CropReport; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ diagnosis: '', solution: '', treatment: '', prevention: '', fertilizer: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const submit = async () => {
    if (!form.diagnosis.trim() || !form.solution.trim()) {
      return setErr('Diagnosis and recommended solution are required.');
    }
    setBusy(true);
    setErr(null);
    const { data: profileData } = await supabase.from('profiles').select('full_name').eq('id', (await supabase.auth.getUser()).data.user?.id ?? '').maybeSingle();
    const expertName = (profileData as { full_name: string } | null)?.full_name ?? 'Agricultural Expert';

    const [respErr] = await Promise.all([
      supabase.from('expert_responses').insert({
        report_id: report.id,
        expert_name: expertName,
        diagnosis: form.diagnosis,
        solution: form.solution,
        treatment_guidance: form.treatment,
        prevention: form.prevention,
        fertilizer_guidance: form.fertilizer,
      }),
      supabase.from('crop_reports').update({ status: 'answered' }).eq('id', report.id),
    ]);
    setBusy(false);
    if (respErr.error) return setErr(respErr.error.message);
    setDone(true);
    setOpen(false);
    onDone();
  };

  if (done) {
    return (
      <div className="mt-6 rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex gap-2">
        <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" /> Your response has been recorded and the report is now marked as answered.
      </div>
    );
  }

  if (!open) {
    return (
      <div className="mt-6">
        <button onClick={() => setOpen(true)} className="btn-primary w-full sm:w-auto">
          <Send className="w-4 h-4" /> Enter Expert Diagnosis & Response
        </button>
        {report.status === 'answered' && (
          <p className="text-xs text-muted mt-2 flex items-center gap-1.5">
            <XCircle className="w-4 h-4" /> A response already exists - submitting again will add another official response.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-2xl border border-primary-100 p-5">
      <h4 className="font-semibold text-ink text-sm mb-4 flex items-center gap-2">
        <GraduationCap className="w-4 h-4 text-primary-700" /> Official expert response
      </h4>
      {err && <div className="mb-4"><ErrorNote message={err} /></div>}
      <div className="space-y-3">
        {[
          ['diagnosis', 'Diagnosis *', 'What is affecting this crop?'],
          ['solution', 'Recommended solution *', 'What should the farmer do now?'],
          ['treatment', 'Treatment guidance', 'Sprays, doses, schedule...'],
          ['prevention', 'Prevention recommendations', 'How to avoid this next season'],
          ['fertilizer', 'Fertilizer / pesticide guidance', 'Products and doses, where relevant'],
        ].map(([key, label, ph]) =>
          key === 'diagnosis' || key === 'solution' ? (
            <div key={key}>
              <label className="input-label">{label}</label>
              <textarea rows={2} className="input-field resize-y" placeholder={ph} value={form[key as keyof typeof form]} onChange={set(key as keyof typeof form)} />
            </div>
          ) : (
            <div key={key}>
              <label className="input-label">{label} <span className="text-muted font-normal">(optional)</span></label>
              <textarea rows={2} className="input-field resize-y" placeholder={ph} value={form[key as keyof typeof form]} onChange={set(key as keyof typeof form)} />
            </div>
          )
        )}
      </div>
      <div className="mt-4 flex gap-3">
        <button onClick={submit} disabled={busy} className="btn-primary">
          {busy ? <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" /> : <Send className="w-4 h-4" />}
          {busy ? 'Submitting...' : 'Submit Response'}
        </button>
        <button onClick={() => setOpen(false)} className="btn-outline">Close</button>
      </div>
      <p className="mt-3 text-xs text-muted flex items-start gap-1.5">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        Only logged-in approved experts can submit official responses. The farmer will see this under their report.
      </p>
    </div>
  );
}
