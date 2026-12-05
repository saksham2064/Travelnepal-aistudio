import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  MessageSquare,
  Pencil,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import { formatCurrency, NEPAL_IMAGES, type BusinessRecord } from '../data/nepalData';
import { useApp } from '../context/AppContext';

export const BusinessDashboardView: React.FC = () => {
  const {
    user,
    profile,
    destinations,
    businesses,
    reviews,
    signInWithGoogle,
    saveUserProfile,
    createBusiness,
    updateBusiness,
    respondToReview,
  } = useApp();

  const formSectionRef = useRef<HTMLElement | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<BusinessRecord['category']>('Hotel');
  const [destinationSlug, setDestinationSlug] = useState('pokhara-phewa-lake');
  const [description, setDescription] = useState('');
  const [priceRange, setPriceRange] = useState<BusinessRecord['priceRange']>('mid-range');
  const [minPriceNpr, setMinPriceNpr] = useState(4000);
  const [maxPriceNpr, setMaxPriceNpr] = useState(9500);
  const [contactPhone, setContactPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [bookingUrl, setBookingUrl] = useState('');
  const [bookingInstructions, setBookingInstructions] = useState('Direct enquiry via phone or WhatsApp.');
  const [openingHours, setOpeningHours] = useState('07:00 – 22:00 NPT Daily');
  const [facilitiesText, setFacilitiesText] = useState('Wi-Fi, Hot Shower, Mountain View');
  const [servicesText, setServicesText] = useState('Room Stays, Airport Transfer');
  const [availabilityNote, setAvailabilityNote] = useState('Open year-round; enquire ahead in Oct–Nov.');
  const [imageUrl, setImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  const ownListings = useMemo(
    () => (user ? businesses.filter((b) => b.ownerId === user.uid) : []),
    [businesses, user]
  );

  const ownReviews = useMemo(() => {
    const ids = new Set(ownListings.map((b) => b.id));
    return reviews.filter((r) => r.targetType === 'business' && ids.has(r.targetId));
  }, [ownListings, reviews]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory('Hotel');
    setDestinationSlug('pokhara-phewa-lake');
    setDescription('');
    setPriceRange('mid-range');
    setMinPriceNpr(4000);
    setMaxPriceNpr(9500);
    setContactPhone('');
    setWhatsapp('');
    setBookingUrl('');
    setBookingInstructions('Direct enquiry via phone or WhatsApp.');
    setOpeningHours('07:00 – 22:00 NPT Daily');
    setFacilitiesText('Wi-Fi, Hot Shower, Mountain View');
    setServicesText('Room Stays, Airport Transfer');
    setAvailabilityNote('Open year-round; enquire ahead in Oct–Nov.');
    setImageUrl('');
  };

  const startEditingListing = (biz: BusinessRecord) => {
    setEditingId(biz.id);
    setName(biz.name);
    setCategory(biz.category);
    setDestinationSlug(biz.destinationSlug || destinations[0]?.slug || 'pokhara-phewa-lake');
    setDescription(biz.description);
    setPriceRange(biz.priceRange);
    setMinPriceNpr(biz.minPriceNpr);
    setMaxPriceNpr(biz.maxPriceNpr);
    setContactPhone(biz.contactPhone || '');
    setWhatsapp(biz.whatsapp || '');
    setBookingUrl(biz.bookingUrl || '');
    setBookingInstructions(biz.bookingInstructions || '');
    setOpeningHours(biz.openingHours || '');
    setFacilitiesText((biz.facilities || []).join(', '));
    setServicesText((biz.services || []).join(', '));
    setAvailabilityNote(biz.availabilityNote || '');
    setImageUrl(biz.imageUrl || '');
    setFeedback(null);
    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!user) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto">
        <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
        <h1 className="mt-3 text-2xl font-semibold text-slate-900">Business Partner Portal</h1>
        <p className="mt-2 text-sm text-slate-600">
          Sign in with your Google account to register and edit hotels, guesthouses, restaurants, trekking agencies, tour guides, or transport fleets across Nepal. All new listings undergo administrator verification.
        </p>
        <button
          type="button"
          onClick={signInWithGoogle}
          className="mt-6 px-5 py-2.5 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800"
        >
          Sign in as Business Partner
        </button>
      </div>
    );
  }

  const handleSubmitListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || description.trim().length < 10) {
      setFeedback({
        kind: 'error',
        text: 'Enter a business name (at least 2 characters) and a clear description (at least 10 characters).',
      });
      return;
    }
    if (maxPriceNpr < minPriceNpr) {
      setFeedback({
        kind: 'error',
        text: 'Maximum price (NPR) must be greater than or equal to minimum price (NPR).',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const dest = destinations.find((d) => d.slug === destinationSlug) || destinations[0];
      const facilities = facilitiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const services = servicesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const resolvedImageUrl = imageUrl.trim() || dest.imageUrl || NEPAL_IMAGES.pokhara;

      if (editingId) {
        await updateBusiness(editingId, {
          name,
          category,
          region: dest.region,
          destinationSlug: dest.slug,
          description,
          priceRange,
          minPriceNpr,
          maxPriceNpr,
          contactPhone,
          whatsapp,
          bookingUrl,
          bookingInstructions,
          openingHours,
          facilities,
          services,
          lat: dest.lat,
          lng: dest.lng,
          imageUrl: resolvedImageUrl,
          availabilityNote,
        });
        setFeedback({
          kind: 'success',
          text: `Saved updated details for "${name.trim()}". Your listing changes are live immediately.`,
        });
        resetForm();
      } else {
        if (profile?.accountType !== 'business') {
          await saveUserProfile({ accountType: 'business' });
        }
        await createBusiness({
          name,
          category,
          region: dest.region,
          destinationSlug: dest.slug,
          description,
          priceRange,
          minPriceNpr,
          maxPriceNpr,
          contactPhone,
          whatsapp,
          bookingUrl,
          bookingInstructions,
          openingHours,
          facilities,
          services,
          lat: dest.lat,
          lng: dest.lng,
          imageUrl: resolvedImageUrl,
          availabilityNote,
        });
        resetForm();
        setFeedback({
          kind: 'success',
          text: 'Listing submitted! It is marked Pending Verification until reviewed by a platform administrator.',
        });
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to save business listing.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-10">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Business partner dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Add new local listings, edit your existing business details anytime, keep rates transparent, and reply to traveler reviews. Private tourist contact info is never exposed.
          </p>
        </div>
        <div className="text-xs text-slate-500 font-mono-num">
          Your listings: {ownListings.length} · Reviews received: {ownReviews.length}
        </div>
      </section>

      {/* Own Listings Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Your registered listings</h2>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Add new listing instead
            </button>
          )}
        </div>

        {ownListings.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            You have not submitted a business listing yet. Use the form below to register your property or service.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-200">
            {ownListings.map((biz) => {
              const isBeingEdited = editingId === biz.id;
              return (
                <div
                  key={biz.id}
                  className={`py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4 ${
                    isBeingEdited ? 'bg-slate-50 -mx-3 px-3 rounded-lg' : ''
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-medium text-slate-600">{biz.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-500">{biz.region}</span>
                      <span aria-hidden="true">·</span>
                      {biz.verificationStatus === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-teal-800 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      ) : biz.verificationStatus === 'rejected' ? (
                        <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Rejected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                          <Clock className="w-3.5 h-3.5" />
                          Pending Admin Approval
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-900">{biz.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-500 font-mono-num">
                      {formatCurrency(biz.minPriceNpr, 'NPR')} – {formatCurrency(biz.maxPriceNpr, 'NPR')} · Hours: {biz.openingHours || 'Not set'} · Views: {biz.viewCount} · Enquiries: {biz.enquiryCount}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEditingListing(biz)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        isBeingEdited
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      {isBeingEdited ? 'Editing...' : 'Edit details'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Respond to Reviews */}
      {ownReviews.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-slate-700" />
            <h2 className="text-lg font-semibold text-slate-900">Respond to traveler reviews</h2>
          </div>
          {ownReviews.map((rev) => (
            <div key={rev.id} className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5 text-sm">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  {rev.authorName} · Rating {rev.rating}/5
                </span>
                <span>{rev.createdAtIso.slice(0, 10)}</span>
              </div>
              <div className="font-semibold text-slate-900">{rev.title}</div>
              <p className="text-slate-700">{rev.body}</p>
              {rev.businessResponse ? (
                <p className="text-xs text-teal-900 pt-2 border-t border-slate-200">
                  <strong>Your published response:</strong> {rev.businessResponse}
                </p>
              ) : (
                <div className="flex gap-2 pt-2">
                  <input
                    type="text"
                    value={replyMap[rev.id] || ''}
                    onChange={(e) => setReplyMap((m) => ({ ...m, [rev.id]: e.target.value }))}
                    placeholder="Write a helpful public response..."
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!replyMap[rev.id]?.trim()) return;
                      await respondToReview(rev.id, replyMap[rev.id]);
                      setReplyMap((m) => ({ ...m, [rev.id]: '' }));
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md"
                  >
                    Reply
                  </button>
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Create or Edit Business Listing Form */}
      <section ref={formSectionRef} className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            {editingId ? (
              <Pencil className="w-4 h-4 text-red-700" />
            ) : (
              <Plus className="w-4 h-4 text-red-700" />
            )}
            <h2 className="text-lg font-semibold text-slate-900">
              {editingId
                ? `Edit business listing${name ? `: ${name}` : ''}`
                : 'Register a new Nepal business listing'}
            </h2>
          </div>

          {editingId && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg"
            >
              <X className="w-3.5 h-3.5" />
              Cancel edit
            </button>
          )}
        </div>

        {feedback && (
          <div
            className={`mt-4 p-3.5 rounded-lg border text-xs ${
              feedback.kind === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-teal-50 border-teal-200 text-teal-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <form onSubmit={handleSubmitListing} className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Business name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Machapuchare Lakeside Lodge"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as BusinessRecord['category'])}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Hotel">Hotel</option>
              <option value="Guesthouse">Guesthouse</option>
              <option value="Hostel">Hostel</option>
              <option value="Resort">Resort</option>
              <option value="Restaurant">Restaurant</option>
              <option value="Cafe">Cafe</option>
              <option value="Trekking Agency">Trekking Agency</option>
              <option value="Tour Guide">Tour Guide</option>
              <option value="Transport Provider">Transport Provider</option>
              <option value="Adventure Operator">Adventure Operator</option>
              <option value="Local Experience">Local Experience</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Primary destination area</label>
            <select
              value={destinationSlug}
              onChange={(e) => setDestinationSlug(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {destinations.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Price tier</label>
            <select
              value={priceRange}
              onChange={(e) => setPriceRange(e.target.value as BusinessRecord['priceRange'])}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="budget">Budget</option>
              <option value="mid-range">Mid-range</option>
              <option value="premium">Premium</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Min NPR</label>
              <input
                type="number"
                min={0}
                value={minPriceNpr}
                onChange={(e) => setMinPriceNpr(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Max NPR</label>
              <input
                type="number"
                min={0}
                value={maxPriceNpr}
                onChange={(e) => setMaxPriceNpr(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your property, menu, trekking credentials, safety practices, and location..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact phone</label>
            <input
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+977-..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp number</label>
            <input
              type="text"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="+97798..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">External booking website (optional)</label>
            <input
              type="url"
              value={bookingUrl}
              onChange={(e) => setBookingUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Opening hours</label>
            <input
              type="text"
              value={openingHours}
              onChange={(e) => setOpeningHours(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Facilities (comma-separated)</label>
            <input
              type="text"
              value={facilitiesText}
              onChange={(e) => setFacilitiesText(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Services (comma-separated)</label>
            <input
              type="text"
              value={servicesText}
              onChange={(e) => setServicesText(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Booking instructions</label>
            <input
              type="text"
              value={bookingInstructions}
              onChange={(e) => setBookingInstructions(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Availability note</label>
            <input
              type="text"
              value={availabilityNote}
              onChange={(e) => setAvailabilityNote(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Cover photo URL (optional — defaults to destination photo)
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-3 flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-slate-200">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setFeedback(null);
                }}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50"
            >
              {submitting
                ? editingId
                  ? 'Saving changes...'
                  : 'Submitting for review...'
                : editingId
                  ? 'Save listing changes'
                  : 'Submit listing for verification'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
