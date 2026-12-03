import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import { formatCurrency, type BusinessRecord } from '../data/nepalData';
import { useApp } from '../context/AppContext';
import { SafeImage } from '../components/SafeImage';

interface DirectoryViewProps {
  initialBusinessId?: string | null;
  onOpenBusinessDashboard: () => void;
}

function isSafeExternalUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const DirectoryView: React.FC<DirectoryViewProps> = ({
  initialBusinessId,
  onOpenBusinessDashboard,
}) => {
  const { user, businesses, destinations, reviews, signInWithGoogle, submitReview } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [regionFilter, setRegionFilter] = useState('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(initialBusinessId || null);

  // Direct enquiry modal state
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [enqName, setEnqName] = useState('');
  const [enqDates, setEnqDates] = useState('');
  const [enqMessage, setEnqMessage] = useState('');
  const [enqSent, setEnqSent] = useState(false);

  // Review state for business
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revBody, setRevBody] = useState('');
  const [revMsg, setRevMsg] = useState<string | null>(null);

  const categories = useMemo(() => Array.from(new Set(businesses.map((b) => b.category))), [businesses]);
  const regions = useMemo(() => Array.from(new Set(businesses.map((b) => b.region))), [businesses]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return businesses.filter((b) => {
      if (b.verificationStatus === 'rejected') return false;
      if (verifiedOnly && !b.isVerified) return false;
      if (categoryFilter !== 'all' && b.category !== categoryFilter) return false;
      if (regionFilter !== 'all' && b.region !== regionFilter) return false;
      if (q) {
        const hay = `${b.name} ${b.category} ${b.region} ${b.description} ${b.services.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [businesses, searchTerm, categoryFilter, regionFilter, verifiedOnly]);

  const selectedBiz: BusinessRecord | undefined = businesses.find((b) => b.id === selectedId);
  const bizReviews = useMemo(
    () =>
      selectedBiz
        ? reviews.filter(
            (r) =>
              r.targetType === 'business' &&
              r.targetId === selectedBiz.id &&
              r.moderationStatus === 'approved'
          )
        : [],
    [selectedBiz, reviews]
  );

  const handleEnquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enqName.trim() || !enqMessage.trim()) return;
    setEnqSent(true);
    setTimeout(() => {
      setEnqSent(false);
      setEnquiryOpen(false);
      setEnqMessage('');
    }, 2400);
  };

  const handleBusinessReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBiz) return;
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (revTitle.trim().length < 2 || revBody.trim().length < 5) {
      setRevMsg('Enter a review title and at least a short description.');
      return;
    }
    try {
      await submitReview({
        targetType: 'business',
        targetId: selectedBiz.id,
        businessOwnerId: selectedBiz.ownerId,
        rating: revRating,
        title: revTitle,
        body: revBody,
        visitMonth: 'Recent',
      });
      setRevTitle('');
      setRevBody('');
      setRevMsg('Review published.');
    } catch (err) {
      setRevMsg(err instanceof Error ? err.message : 'Unable to post review.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              Hotels, dining, guides & local transport
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Discover verified Nepali hospitality and licensed trekking operators. Bookings happen directly with the business via phone, WhatsApp, or their external site.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBusinessDashboard}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Building2 className="w-4 h-4" />
            Manage or list your business
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search hotels, restaurants, Sherpa guides, 4WD jeeps..."
              className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="md:col-span-3 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="md:col-span-2 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All regions</option>
            {regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <label className="md:col-span-2 flex items-center gap-2 px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="rounded border-slate-300 text-red-700"
            />
            Verified only
          </label>
        </div>
      </section>

      {/* Selected Business Detail Panel */}
      {selectedBiz && (
        <section className="bg-white border border-slate-300 rounded-xl p-6 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-600 font-medium">{selectedBiz.category}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-600">{selectedBiz.region}</span>
                <span aria-hidden="true">·</span>
                {selectedBiz.isVerified ? (
                  <span className="inline-flex items-center gap-1 text-teal-800 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Admin Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Unverified Community Listing — Confirm Directly
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 text-2xl font-semibold text-slate-900">{selectedBiz.name}</h2>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-label="Close business details"
              className="p-2 text-slate-500 hover:text-slate-900"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-4">
              <div className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
                <SafeImage src={selectedBiz.imageUrl} alt={selectedBiz.name} className="w-full h-full object-cover" />
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2">
                <div className="font-semibold text-slate-900">Direct Booking & Contact</div>
                <p className="text-slate-600">{selectedBiz.bookingInstructions}</p>
                <p className="text-slate-500">
                  Disclosure: Nepal AI Travel Companion does not process live reservations or hold payments.
                </p>
                <div className="pt-2 flex flex-wrap gap-2">
                  {selectedBiz.contactPhone && (
                    <a
                      href={`tel:${selectedBiz.contactPhone.replace(/[^+\d]/g, '')}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-md font-medium text-slate-800 hover:bg-slate-100"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      {selectedBiz.contactPhone}
                    </a>
                  )}
                  {selectedBiz.whatsapp && (
                    <a
                      href={`https://wa.me/${selectedBiz.whatsapp.replace(/[^\d]/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 text-white rounded-md font-medium hover:bg-teal-800"
                    >
                      WhatsApp
                    </a>
                  )}
                  {selectedBiz.bookingUrl && isSafeExternalUrl(selectedBiz.bookingUrl) && (
                    <a
                      href={selectedBiz.bookingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-md font-medium hover:bg-slate-800"
                    >
                      External booking site
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setEnquiryOpen((o) => !o)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-700 text-white rounded-md font-medium hover:bg-red-800"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Direct enquiry
                  </button>
                </div>
              </div>

              {enquiryOpen && (
                <form onSubmit={handleEnquirySubmit} className="p-4 rounded-lg border border-slate-300 bg-white space-y-2.5 text-xs">
                  <div className="font-semibold text-slate-900">Send enquiry note to {selectedBiz.name}</div>
                  {enqSent ? (
                    <p className="text-teal-800 font-medium">
                      Enquiry note formatted! Please also follow up directly via {selectedBiz.contactPhone || 'WhatsApp'} for fastest confirmation.
                    </p>
                  ) : (
                    <>
                      <input
                        type="text"
                        required
                        value={enqName}
                        onChange={(e) => setEnqName(e.target.value)}
                        placeholder="Your name & email/WhatsApp"
                        className="w-full px-3 py-2 border border-slate-300 rounded-md"
                      />
                      <input
                        type="text"
                        value={enqDates}
                        onChange={(e) => setEnqDates(e.target.value)}
                        placeholder="Approximate dates & party size"
                        className="w-full px-3 py-2 border border-slate-300 rounded-md"
                      />
                      <textarea
                        rows={2}
                        required
                        value={enqMessage}
                        onChange={(e) => setEnqMessage(e.target.value)}
                        placeholder="Questions about availability, rates, or services..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-md"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
                      >
                        Submit enquiry
                      </button>
                    </>
                  )}
                </form>
              )}
            </div>

            <div className="lg:col-span-7 space-y-5">
              <p className="text-sm text-slate-700 leading-relaxed">{selectedBiz.description}</p>

              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-slate-200 text-xs">
                <div>
                  <dt className="text-slate-500">Typical price band</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 font-mono-num">
                    {formatCurrency(selectedBiz.minPriceNpr, 'USD')} – {formatCurrency(selectedBiz.maxPriceNpr, 'USD')}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Opening hours</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{selectedBiz.openingHours || 'Confirm directly'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Near destination</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {destinations.find((d) => d.slug === selectedBiz.destinationSlug)?.name || selectedBiz.region}
                  </dd>
                </div>
              </dl>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <h3 className="font-semibold text-slate-900">Facilities</h3>
                  <ul className="mt-1.5 space-y-1 text-slate-600 list-disc list-inside">
                    {selectedBiz.facilities.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">Services</h3>
                  <ul className="mt-1.5 space-y-1 text-slate-600 list-disc list-inside">
                    {selectedBiz.services.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {selectedBiz.availabilityNote && (
                <p className="text-xs text-slate-600">
                  <strong className="text-slate-800">Availability note:</strong> {selectedBiz.availabilityNote} (Updated {selectedBiz.lastUpdatedLabel})
                </p>
              )}

              {/* Business Reviews */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">Traveler reviews ({bizReviews.length})</h3>
                {bizReviews.map((rev) => (
                  <div key={rev.id} className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                    <div className="font-semibold text-slate-900">
                      {rev.title} · {rev.rating}/5 by {rev.authorName}
                    </div>
                    <p className="text-slate-700">{rev.body}</p>
                    {rev.businessResponse && (
                      <div className="mt-2 pt-2 border-t border-slate-200 text-teal-900">
                        <strong>Response from {selectedBiz.name}:</strong> {rev.businessResponse}
                      </div>
                    )}
                  </div>
                ))}

                <form onSubmit={handleBusinessReview} className="space-y-2 pt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">Leave a review</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button key={s} type="button" onClick={() => setRevRating(s)}>
                          <Star className={`w-3.5 h-3.5 ${s <= revRating ? 'text-amber-500' : 'text-slate-300'}`} fill={s <= revRating ? 'currentColor' : 'none'} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={revTitle}
                    onChange={(e) => setRevTitle(e.target.value)}
                    placeholder="Headline"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                  />
                  <textarea
                    rows={2}
                    value={revBody}
                    onChange={(e) => setRevBody(e.target.value)}
                    placeholder="Share honest feedback on hospitality, safety, or pricing..."
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500">{revMsg || ''}</span>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md"
                    >
                      {user ? 'Post review' : 'Sign in to review'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Listings Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((biz) => (
          <article
            key={biz.id}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
          >
            <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
              <SafeImage src={biz.imageUrl} alt={biz.name} className="w-full h-full object-cover" />
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500 truncate">{biz.category} · {biz.region}</span>
                  <span className={`shrink-0 font-semibold ${biz.isVerified ? 'text-teal-800' : 'text-amber-700'}`}>
                    {biz.isVerified ? 'Verified' : 'Unverified'}
                  </span>
                </div>
                <h3 className="mt-1.5 text-base font-semibold text-slate-900">{biz.name}</h3>
                <p className="mt-1.5 text-sm text-slate-600 line-clamp-2">{biz.description}</p>
                <div className="mt-3 text-xs text-slate-500 font-mono-num flex items-center justify-between">
                  <span>{formatCurrency(biz.minPriceNpr, 'USD')} – {formatCurrency(biz.maxPriceNpr, 'USD')}</span>
                  <span className="inline-flex items-center gap-1 text-slate-700">
                    <Star className="w-3.5 h-3.5 text-amber-500" fill="currentColor" />
                    {biz.rating.toFixed(1)}
                  </span>
                </div>
              </div>
              <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <MapPin className="w-3.5 h-3.5" />
                  {destinations.find((d) => d.slug === biz.destinationSlug)?.name.split(' ')[0] || 'Nepal'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedId(biz.id)}
                  className="text-xs font-semibold text-red-700 hover:text-red-800"
                >
                  View profile & contact &rarr;
                </button>
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
};
