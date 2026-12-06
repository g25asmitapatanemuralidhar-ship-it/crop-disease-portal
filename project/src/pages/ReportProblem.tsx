import { useCallback, useEffect, useRef, useState, type DragEvent, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CloudUpload, Image as ImageIcon, Trash2, ArrowLeft, ArrowRight,
  CheckCircle2, Info, X,
} from 'lucide-react';
import { PageHeader, ConfirmDialog, SuccessNote, SampleDataNote } from '@/components/ui';
import ReportTracker from '@/components/ReportTracker';
import { useAuth } from '@/context/AuthContext';
import { supabase, isDbConfigured, DB_NOT_CONFIGURED_MESSAGE, STATUS_LABELS, type ReportStatus } from '@/lib/supabase';
import { GROWTH_STAGES, STATES, DISTRICTS, CROPS } from '@/data/knowledge';

interface Draft {
  photo: File | null;
  photoPreview: string | null;
  cropName: string;
  variety: string;
  stage: string;
  sowingDate: string;
  affectedArea: string;
  description: string;
  problemStarted: string;
  treatments: string;
  observations: string;
  village: string;
  district: string;
  state: string;
  gps: string;
}

const initialDraft: Draft = {
  photo: null, photoPreview: null, cropName: '', variety: '', stage: '', sowingDate: '',
  affectedArea: '', description: '', problemStarted: '', treatments: '', observations: '',
  village: '', district: '', state: '', gps: '',
};

const STEPS = ['Upload Photo', 'Crop Details', 'Symptoms', 'Location', 'Review & Submit'];
const MAX_MB = 5;

export default function ReportProblem() {
  const { profile } = useAuth();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [dragOver, setDragOver] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [submitted, setSubmitted] = useState<{ code: string; status: ReportStatus } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const acceptPhoto = (file: File) => {
    setPhotoError(null);
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setPhotoError('Only JPG and PNG images are supported.');
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setPhotoError(`File is too large. Maximum size is ${MAX_MB} MB.`);
      return;
    }
    if (draft.photoPreview) URL.revokeObjectURL(draft.photoPreview);
    setDraft((d) => ({ ...d, photo: file, photoPreview: URL.createObjectURL(file) }));
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) acceptPhoto(file);
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) acceptPhoto(file);
  };

  const removePhoto = () => {
    if (draft.photoPreview) URL.revokeObjectURL(draft.photoPreview);
    setDraft((d) => ({ ...d, photo: null, photoPreview: null }));
    setPhotoError(null);
    if (fileInput.current) fileInput.current.value = '';
  };

  const validateStep = (): string | null => {
    if (step === 1 && !draft.cropName.trim()) return 'Please enter the crop name.';
    if (step === 3 && (!draft.state.trim() || !draft.district.trim())) return 'Please provide at least your district and state.';
    if (step === 4 && draft.description.trim().length < 10) return 'Please describe the problem in at least a few words.';
    return null;
  };

  const next = () => {
    const v = validateStep();
    if (v) return setError(v);
    setError(null);
    setStep((s) => Math.min(s + 1, 4));
  };

  const back = () => {
    setError(null);
    setStep((s) => Math.max(s - 1, 0));
  };

  const submit = async (asDraft: boolean) => {
    const v = validateStep();
    if (v) return setError(v);
    setBusy(true);
    setError(null);
    try {
      if (!isDbConfigured) {
        throw new Error(DB_NOT_CONFIGURED_MESSAGE);
      }
      if (!profile) {
        throw new Error('You need to log in as a farmer to submit a report.');
      }
      let photoUrl: string | null = null;
      if (draft.photo) {
        const ext = draft.photo.type === 'image/png' ? 'png' : 'jpg';
        const path = `${profile.id}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from('crop-photos').upload(path, draft.photo, {
          contentType: draft.photo.type,
        });
        if (upErr) throw new Error('Photo upload failed: ' + upErr.message);
        photoUrl = path;
      }

      const payload = {
        farmer_name: profile.full_name,
        title: draft.description.trim().split(/[.!?]/)[0].slice(0, 80) || `Problem in ${draft.cropName}`,
        crop_name: draft.cropName,
        crop_variety: draft.variety,
        growth_stage: draft.stage,
        sowing_date: draft.sowingDate,
        affected_area: draft.affectedArea,
        description: draft.description,
        problem_started: draft.problemStarted,
        previous_treatments: draft.treatments,
        observations: draft.observations,
        village: draft.village,
        district: draft.district,
        state: draft.state,
        gps_location: draft.gps,
        photo_url: photoUrl,
        status: (asDraft ? 'submitted' : 'submitted') as ReportStatus,
      };

      const { data, error: insErr } = await supabase
        .from('crop_reports')
        .insert(payload)
        .select('report_code, status')
        .single();
      if (insErr) throw new Error(insErr.message);

      setSubmitted({ code: (data as { report_code: string }).report_code, status: (data as { status: ReportStatus }).status });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const doCancel = () => {
    removePhoto();
    setDraft(initialDraft);
    setStep(0);
    setError(null);
    setConfirmCancel(false);
  };

  useEffect(() => () => { if (draft.photoPreview) URL.revokeObjectURL(draft.photoPreview); }, [draft.photoPreview]);

  const districts = draft.state ? (DISTRICTS[draft.state] ?? []) : [];

  if (submitted) {
    return (
      <div>
        <PageHeader title="Report a Crop Problem" subtitle="Share your crop problem and receive guidance from agricultural experts." />
        <div className="container-page py-16 max-w-2xl">
          <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="card p-8 text-center">
            <span className="mx-auto w-16 h-16 rounded-full bg-primary-50 flex items-center justify-center mb-5">
              <CheckCircle2 className="w-9 h-9 text-primary-700" />
            </span>
            <h2 className="text-2xl font-bold text-ink">Report Submitted Successfully</h2>
            <SuccessNote message={`Your report has been received and assigned a unique ID. Keep it to track progress.`} />
            <div className="mt-5 rounded-xl bg-cream p-5 text-left">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <div className="text-xs text-muted">Report ID</div>
                  <div className="text-xl font-bold text-primary-900">{submitted.code}</div>
                </div>
                <span className="badge bg-blue-100 text-blue-800">{STATUS_LABELS[submitted.status]}</span>
              </div>
              <div className="mt-5">
                <ReportTracker status={submitted.status} />
              </div>
            </div>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link to="/experts" className="btn-primary">View My Reports</Link>
              <button onClick={() => { setSubmitted(null); setDraft(initialDraft); setStep(0); }} className="btn-outline">
                Submit Another Report
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Report a Crop Problem" subtitle="Share your crop problem and receive guidance from agricultural experts.">
        <div className="flex flex-wrap items-center gap-3 mt-6">
          {profile ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/30 px-4 py-1.5 text-xs text-primary-100">
              <CheckCircle2 className="w-3.5 h-3.5 text-accent-400" /> Logged in as {profile.full_name || 'Farmer'} - reports will be saved to your account
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 border border-amber-300/40 px-4 py-1.5 text-xs text-amber-100">
              <Info className="w-3.5 h-3.5" /> Log in as a farmer to submit and track reports. <Link to="/login" className="underline font-semibold">Login</Link>
            </span>
          )}
        </div>
      </PageHeader>

      <div className="container-page py-12 max-w-3xl">
        {/* Step indicator */}
        <ol className="flex items-center gap-2 mb-8 flex-wrap">
          {STEPS.map((label, i) => (
            <li key={label} className="flex items-center gap-2">
              <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                i < step ? 'bg-primary-700 text-white' : i === step ? 'bg-accent-500 text-ink' : 'bg-white text-muted border border-gray-200'
              }`}>
                {i < step ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
              </span>
              <span className={`text-xs font-medium hidden sm:block ${i === step ? 'text-ink' : 'text-muted'}`}>{label}</span>
              {i < STEPS.length - 1 && <span className="w-4 sm:w-8 h-0.5 bg-gray-200 rounded" aria-hidden />}
            </li>
          ))}
        </ol>

        <div className="card p-6 sm:p-8">
          {error && <div className="mb-5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3" role="alert">{error}</div>}

          {step === 0 && (
            <div>
              <h2 className="text-lg font-semibold text-ink mb-1">Upload Crop Photo</h2>
              <p className="text-sm text-muted mb-5">Upload a clear photo of the affected leaf, fruit, stem, or crop field.</p>
              {draft.photoPreview ? (
                <div className="relative rounded-2xl overflow-hidden border border-gray-200">
                  <img src={draft.photoPreview} alt="Crop preview" className="w-full max-h-80 object-contain bg-cream" />
                  <button onClick={removePhoto} className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 border border-gray-200 flex items-center justify-center text-red-600 hover:bg-red-50" aria-label="Remove image">
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <div className="absolute bottom-0 inset-x-0 bg-ink/70 text-white text-xs px-4 py-2 flex items-center justify-between">
                    <span className="truncate">{draft.photo?.name}</span>
                    <button onClick={removePhoto} className="underline shrink-0 ml-3">Remove</button>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  onClick={() => fileInput.current?.click()}
                  role="button"
                  tabIndex={0}
                  aria-label="Upload crop photo"
                  className={`rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition-colors ${
                    dragOver ? 'border-primary-600 bg-primary-50' : 'border-gray-300 bg-cream/60 hover:border-primary-500 hover:bg-primary-50/50'
                  }`}
                >
                  <span className="mx-auto w-14 h-14 rounded-2xl bg-white shadow-card flex items-center justify-center mb-4">
                    <CloudUpload className="w-7 h-7 text-primary-700" />
                  </span>
                  <p className="font-semibold text-ink">Drag & drop your photo here</p>
                  <p className="text-xs text-muted mt-1">or click to browse - JPG or PNG, up to {MAX_MB} MB</p>
                  <span className="btn-primary mt-5 inline-flex">
                    <ImageIcon className="w-4 h-4" /> Upload Image
                  </span>
                </div>
              )}
              <input ref={fileInput} type="file" accept="image/jpeg,image/png" className="hidden" onChange={onPick} aria-hidden />
              {photoError && <p className="mt-3 text-sm text-red-600" role="alert">{photoError}</p>}
            </div>
          )}

          {step === 1 && (
            <div>
              <h2 className="text-lg font-semibold text-ink mb-5">Crop Details</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cropName" className="input-label">Crop name *</label>
                  <input id="cropName" list="cropNames" className="input-field" placeholder="e.g. Tomato" value={draft.cropName} onChange={(e) => set('cropName', e.target.value)} />
                  <datalist id="cropNames">{CROPS.map((c) => <option key={c.id} value={c.name.replace(/ \(.*\)/, '')} />)}</datalist>
                </div>
                <div>
                  <label htmlFor="variety" className="input-label">Crop variety</label>
                  <input id="variety" className="input-field" placeholder="e.g. Pusa Ruby" value={draft.variety} onChange={(e) => set('variety', e.target.value)} />
                </div>
                <div>
                  <label htmlFor="stage" className="input-label">Crop growth stage</label>
                  <select id="stage" className="input-field" value={draft.stage} onChange={(e) => set('stage', e.target.value)}>
                    <option value="">Select stage</option>
                    {GROWTH_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="sowing" className="input-label">Sowing date</label>
                  <input id="sowing" type="date" className="input-field" value={draft.sowingDate} onChange={(e) => set('sowingDate', e.target.value)} />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="area" className="input-label">Affected area</label>
                  <input id="area" className="input-field" placeholder="e.g. 1 acre, about half of the field" value={draft.affectedArea} onChange={(e) => set('affectedArea', e.target.value)} />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h2 className="text-lg font-semibold text-ink mb-5">Describe Symptoms</h2>
              <div>
                <label htmlFor="desc" className="input-label">What is the problem? *</label>
                <textarea
                  id="desc"
                  rows={5}
                  className="input-field resize-y"
                  placeholder="Example: Leaves are turning yellow and brown spots are appearing."
                  value={draft.description}
                  onChange={(e) => set('description', e.target.value)}
                />
              </div>
              <div className="mt-4 grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="started" className="input-label">When did the problem start? <span className="text-muted font-normal">(optional)</span></label>
                  <input id="started" className="input-field" placeholder="e.g. about a week ago" value={draft.problemStarted} onChange={(e) => set('problemStarted', e.target.value)} />
                </div>
                <div>
                  <label htmlFor="treat" className="input-label">Previous treatments <span className="text-muted font-normal">(optional)</span></label>
                  <input id="treat" className="input-field" placeholder="e.g. sprayed neem oil 5 days ago" value={draft.treatments} onChange={(e) => set('treatments', e.target.value)} />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="obs" className="input-label">Additional observations <span className="text-muted font-normal">(optional)</span></label>
                  <textarea id="obs" rows={3} className="input-field resize-y" placeholder="Anything else you noticed - weather, irrigation changes, pattern of spread..." value={draft.observations} onChange={(e) => set('observations', e.target.value)} />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2 className="text-lg font-semibold text-ink mb-5">Location</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="village" className="input-label">Village</label>
                  <input id="village" className="input-field" placeholder="e.g. Khandala" value={draft.village} onChange={(e) => set('village', e.target.value)} />
                </div>
                <div>
                  <label htmlFor="rState" className="input-label">State *</label>
                  <select id="rState" className="input-field" value={draft.state} onChange={(e) => { set('state', e.target.value); set('district', ''); }}>
                    <option value="">Select state</option>
                    {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="rDistrict" className="input-label">District *</label>
                  <select id="rDistrict" className="input-field" value={draft.district} onChange={(e) => set('district', e.target.value)} disabled={!draft.state}>
                    <option value="">{draft.state ? 'Select district' : 'Select state first'}</option>
                    {districts.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="gps" className="input-label">GPS location <span className="text-muted font-normal">(optional)</span></label>
                  <div className="flex gap-2">
                    <input id="gps" className="input-field" placeholder="lat, lng" value={draft.gps} onChange={(e) => set('gps', e.target.value)} />
                    <button
                      type="button"
                      className="btn-outline !px-4 shrink-0 text-xs"
                      onClick={() => {
                        if ('geolocation' in navigator) {
                          navigator.geolocation.getCurrentPosition(
                            (pos) => set('gps', `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`),
                            () => setError('Could not read your location. Please type it manually.')
                          );
                        } else {
                          setError('GPS is not supported on this device. Please type the location.');
                        }
                      }}
                    >
                      Detect
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <h2 className="text-lg font-semibold text-ink mb-1">Review & Submit</h2>
              <p className="text-sm text-muted mb-5">Please confirm the details below before submitting.</p>
              <div className="rounded-2xl border border-gray-200 overflow-hidden">
                {draft.photoPreview && (
                  <img src={draft.photoPreview} alt="Crop" className="w-full h-44 object-cover border-b border-gray-200" />
                )}
                <dl className="divide-y divide-gray-100 text-sm">
                  {[
                    ['Crop', [draft.cropName, draft.variety].filter(Boolean).join(' - ') || '-'],
                    ['Growth stage', draft.stage || '-'],
                    ['Sowing date', draft.sowingDate || '-'],
                    ['Affected area', draft.affectedArea || '-'],
                    ['Problem', draft.description || '-'],
                    ['Started', draft.problemStarted || '-'],
                    ['Previous treatments', draft.treatments || '-'],
                    ['Observations', draft.observations || '-'],
                    ['Location', [draft.village, draft.district, draft.state].filter(Boolean).join(', ') || '-'],
                    ['GPS', draft.gps || '-'],
                  ].map(([k, v]) => (
                    <div key={k} className="grid grid-cols-3 sm:grid-cols-4 gap-2 px-4 py-3">
                      <dt className="text-muted col-span-1">{k}</dt>
                      <dd className="text-ink col-span-2 sm:col-span-3 break-words">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="mt-5 flex items-start gap-2 text-xs text-muted">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                Submitted reports go to agricultural experts. You will find expert answers under Expert Solutions, linked to your report ID.
              </div>
            </div>
          )}

          {/* Navigation buttons */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-6">
            {step > 0 ? (
              <button onClick={back} className="btn-outline"><ArrowLeft className="w-4 h-4" /> Back</button>
            ) : <span />}
            <div className="flex flex-wrap gap-3">
              <button onClick={() => setConfirmCancel(true)} className="btn !bg-transparent !text-muted hover:!text-red-600 hover:!bg-red-50 text-sm">Cancel</button>
              {step < 4 ? (
                <button onClick={next} className="btn-primary">Next <ArrowRight className="w-4 h-4" /></button>
              ) : (
                <>
                  <button onClick={() => submit(true)} disabled={busy} className="btn-outline">
                    Save as Draft
                  </button>
                  <button onClick={() => submit(false)} disabled={busy} className="btn-primary">
                    {busy ? <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    {busy ? 'Submitting...' : 'Submit Report'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <ConfirmDialog
          open={confirmCancel}
          title="Cancel this report?"
          message="All entered details and the uploaded photo will be cleared. This cannot be undone."
          confirmLabel="Yes, cancel report"
          danger
          onConfirm={doCancel}
          onCancel={() => setConfirmCancel(false)}
        />

        <p className="mt-6 text-center"><SampleDataNote label="Prototype: reports are stored securely and reviewed by registered experts" /></p>
      </div>
    </div>
  );
}
