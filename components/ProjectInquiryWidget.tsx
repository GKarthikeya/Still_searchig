import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { User, CustomProjectRequest, OWNER_CONTACT_EMAIL } from '../types';
import { dataService } from '../services/dataService';
import { validateIndianMobile } from '../utils/phoneValidation';
import { useButtonThemes } from './ButtonThemesContext';
import {
  SeasonalButtonInner,
  SeasonalButtonOrbit,
  getPresetMeta,
  isThemeActive,
} from './SeasonalButtonDecor';

interface ProjectInquiryWidgetProps {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  user: User | null;
  contactEmail?: string;
  showLauncher?: boolean;
  onNotify: (message: string, type: 'success' | 'error') => void;
}

const TIMELINE_OPTIONS = [
  'Within 1 week',
  '1–2 weeks',
  '2–4 weeks',
  'Flexible',
];

const DESCRIPTION_MAX = 2500;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function buildMailtoHref(
  recipient: string,
  req: CustomProjectRequest
): string {
  const subject = `Custom Project Idea: ${req.title}`;
  const lines = [
    'Hi Still Searching Team,',
    '',
    'I would like to discuss a custom college project.',
    '',
    `Reference ID: ${req.id}`,
    `Project Title: ${req.title}`,
    `Name: ${req.name}`,
    `Email: ${req.email}`,
    `Phone / WhatsApp: ${req.phone}`,
  ];
  if (req.timeline) lines.push(`Preferred Timeline: ${req.timeline}`);
  lines.push('', 'Project Description:', req.description, '', 'Please contact me to discuss details and pricing.');

  const body = lines.join('\n');
  return `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function buildCopyText(req: CustomProjectRequest): string {
  const lines = [
    `Reference ID: ${req.id}`,
    `Project Title: ${req.title}`,
    `Name: ${req.name}`,
    `Email: ${req.email}`,
    `Phone / WhatsApp: ${req.phone}`,
  ];
  if (req.timeline) lines.push(`Timeline: ${req.timeline}`);
  lines.push('', 'Description:', req.description);
  return lines.join('\n');
}

export const ProjectInquiryWidget: React.FC<ProjectInquiryWidgetProps> = ({
  isOpen,
  onOpen,
  onClose,
  user,
  contactEmail,
  showLauncher = true,
  onNotify,
}) => {
  const { themes } = useButtonThemes();
  const customBtnTheme = themes.custom_project;
  const themeActive = isThemeActive(customBtnTheme);
  const presetMeta = getPresetMeta(customBtnTheme?.preset || 'none');
  const recipientEmail = (contactEmail || OWNER_CONTACT_EMAIL).trim() || OWNER_CONTACT_EMAIL;

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || user?.address?.phone || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [timeline, setTimeline] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<CustomProjectRequest | null>(null);
  const [copied, setCopied] = useState(false);

  // Pre-fill blank contact fields when a signed-in user loads
  useEffect(() => {
    if (!user) return;
    setName((prev) => prev || user.name || '');
    setEmail((prev) => prev || user.email || '');
    setPhone((prev) => prev || user.phone || user.address?.phone || '');
  }, [user]);

  const hasDraft = useMemo(
    () => Boolean(title.trim() || description.trim()),
    [title, description]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (!trimmedName) {
      setErrorMsg('Please enter your name.');
      return;
    }
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    const phoneCheck = validateIndianMobile(trimmedPhone);
    if (!phoneCheck.valid) {
      setErrorMsg(phoneCheck.error || 'Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!trimmedTitle) {
      setErrorMsg('Please enter a short project title.');
      return;
    }
    if (!trimmedDescription || trimmedDescription.length < 15) {
      setErrorMsg('Please describe your project idea in at least a few words.');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await dataService.submitCustomProject({
        name: trimmedName,
        email: trimmedEmail,
        phone: phoneCheck.normalized,
        title: trimmedTitle,
        description: trimmedDescription,
        timeline: timeline || undefined,
      });
      setSubmittedRequest(saved);
      setTitle('');
      setDescription('');
      setTimeline('');
      onNotify('Your project details were saved. You can also send a copy by email.', 'success');
    } catch (err) {
      console.error('Failed to submit custom project request:', err);
      setErrorMsg('Could not save your request right now. Please try again or email us directly.');
      onNotify('Failed to submit project request', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (!submittedRequest) return;
    try {
      await navigator.clipboard.writeText(buildCopyText(submittedRequest));
      setCopied(true);
      onNotify('Project details copied to clipboard', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Could not copy automatically. Please open email instead.', 'error');
    }
  };

  const handleStartNew = () => {
    setSubmittedRequest(null);
    setErrorMsg(null);
    setCopied(false);
  };

  const draftPreview = useMemo<CustomProjectRequest>(() => ({
    id: 'DRAFT',
    name: name.trim() || 'Student',
    email: email.trim(),
    phone: phone.trim(),
    title: title.trim() || 'Custom College Project',
    description: description.trim(),
    timeline: timeline || undefined,
    status: 'New',
    date: new Date().toISOString(),
  }), [name, email, phone, title, description, timeline]);

  const mailtoHref = submittedRequest
    ? buildMailtoHref(recipientEmail, submittedRequest)
    : buildMailtoHref(recipientEmail, draftPreview);

  // Floating launcher button when collapsed (only shown on key pages)
  if (!isOpen) {
    if (!showLauncher) return null;
    const customLabel = customBtnTheme?.buttonText?.trim();
    const mobileLabel = customLabel || (hasDraft ? 'Resume Draft' : 'Custom Project');
    const desktopLabel = customLabel || (hasDraft ? 'Resume Project Draft' : 'Custom Project');
    const basePillClass = themeActive
      ? presetMeta.pillClass
      : 'bg-blue-600 hover:bg-blue-700 border border-white/40 text-white shadow-lg hover:shadow-xl';

    return (
      <div className="fixed bottom-4 right-4 md:bottom-6 md:right-6 z-40 pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)] animate-fade-in">
        <div className="relative inline-flex items-center justify-center">
          <button
            type="button"
            onClick={onOpen}
            data-tour="custom-project"
            aria-label={hasDraft ? 'Resume custom project draft' : 'Request a custom project'}
            title={desktopLabel}
            className={`group relative overflow-hidden h-[56px] md:h-[60px] px-7 md:px-8 rounded-full ${basePillClass} text-[13px] md:text-sm font-bold tracking-normal transition-all duration-200 flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 active:scale-[0.96] hover:-translate-y-0.5`}
          >
            <SeasonalButtonInner theme={customBtnTheme} roundedClass="rounded-full" />

            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2.3}
              stroke="currentColor"
              className="relative z-20 w-4 h-4 shrink-0 text-current drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"
              />
            </svg>
            <span className="relative z-20 md:hidden leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
              {mobileLabel}
            </span>
            <span className="relative z-20 hidden md:inline leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
              {desktopLabel}
            </span>
          </button>

          {/* Anti-clockwise orbiting seasonal mascot around the rounded pill perimeter */}
          <SeasonalButtonOrbit theme={customBtnTheme} />
        </div>
      </div>
    );
  }

  return (
    <aside
      role="dialog"
      aria-label="Custom Project Request"
      className="fixed bottom-3 right-3 left-3 sm:left-auto sm:bottom-6 sm:right-6 sm:w-[420px] max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] z-50 bg-white/90 backdrop-blur-xl backdrop-saturate-150 border border-white/70 ring-1 ring-slate-900/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-panel-enter"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200/70 flex items-start justify-between gap-4 bg-white/60 backdrop-blur-md shrink-0">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900 leading-tight">
            Share Your Project Idea
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Tell us what you need built and we will contact you.
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Minimize project window"
            title="Minimize"
            className="w-9 h-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-900/5 active:scale-95 flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12h-15" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubmittedRequest(null);
              setErrorMsg(null);
              onClose();
            }}
            aria-label="Close project window"
            title="Close"
            className="w-9 h-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-900/5 active:scale-95 flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-5 overflow-y-auto flex-1">
        {submittedRequest ? (
          <div className="space-y-5 animate-fade-in">
            <div className="text-center pt-2">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3 border border-emerald-200">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor" className="w-6 h-6">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-slate-900">Project Details Sent</h3>
              <p className="text-sm text-slate-600 mt-1">
                We received your idea and will reach out at{' '}
                <span className="font-semibold text-slate-800">{submittedRequest.phone}</span> or{' '}
                <span className="font-semibold text-slate-800">{submittedRequest.email}</span>.
              </p>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span>Reference</span>
                <span className="font-mono tabular-nums text-slate-700">{submittedRequest.id}</span>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <div className="text-xs text-slate-500">Project</div>
                <div className="font-semibold text-slate-900 mt-0.5">{submittedRequest.title}</div>
              </div>
              {submittedRequest.timeline && (
                <div className="text-xs text-slate-600 pt-1">
                  Timeline: {submittedRequest.timeline}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <a
                href={mailtoHref}
                className="w-full h-11 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
                </svg>
                Send Copy by Email
              </a>

              <button
                type="button"
                onClick={handleCopy}
                className="w-full h-10 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-sm font-semibold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {copied ? 'Details Copied' : 'Copy Project Summary'}
              </button>

              <button
                type="button"
                onClick={handleStartNew}
                className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
              >
                Submit another project idea
              </button>

              {user && (
                <Link
                  to="/orders"
                  onClick={onClose}
                  className="block w-full text-center py-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors"
                >
                  Track or cancel in Orders &amp; Projects
                </Link>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p className="font-medium">{errorMsg}</p>
                {title.trim() && description.trim() && (
                  <a
                    href={mailtoHref}
                    className="inline-flex items-center gap-1.5 font-semibold text-slate-900 underline underline-offset-2 hover:text-blue-700"
                  >
                    Send directly via Email instead
                  </a>
                )}
              </div>
            )}

            <div>
              <label htmlFor="cpr-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                id="cpr-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="input-primary !py-2.5 !px-3.5 !text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cpr-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email Address
                </label>
                <input
                  id="cpr-email"
                  type="email"
                  required
                  maxLength={200}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@college.edu"
                  className="input-primary !py-2.5 !px-3.5 !text-sm"
                />
              </div>

              <div>
                <label htmlFor="cpr-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Indian Mobile / WhatsApp
                </label>
                <input
                  id="cpr-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  maxLength={18}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="input-primary !py-2.5 !px-3.5 !text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cpr-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Project Title
              </label>
              <input
                id="cpr-title"
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Solar Smart Irrigation System"
                className="input-primary !py-2.5 !px-3.5 !text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="cpr-desc" className="text-xs font-semibold text-slate-700">
                  Project Description
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {description.length}/{DESCRIPTION_MAX}
                </span>
              </div>
              <textarea
                id="cpr-desc"
                required
                rows={4}
                maxLength={DESCRIPTION_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe your idea, features, sensors or boards you want, and whether you need a ready-made model with code..."
                className="input-primary !py-2.5 !px-3.5 !text-sm resize-y min-h-[104px]"
              />
            </div>

            <div>
              <label htmlFor="cpr-timeline" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Preferred Timeline <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <select
                id="cpr-timeline"
                value={timeline}
                onChange={(e) => setTimeline(e.target.value)}
                className="input-primary !py-2.5 !px-3.5 !text-sm"
              >
                <option value="">Select timeline</option>
                {TIMELINE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              {submitting ? 'Sending Details...' : 'Send Project Details'}
            </button>

            <p className="text-[11px] text-slate-500 text-center leading-relaxed">
              Received directly by our team · Email:{' '}
              <a
                href={`mailto:${recipientEmail}`}
                className="text-slate-700 underline underline-offset-2 hover:text-blue-600"
              >
                {recipientEmail}
              </a>
            </p>
          </form>
        )}
      </div>
    </aside>
  );
};
