import React, { useState } from 'react';
import {
  BarChart3,
  Check,
  Crown,
  FileText,
  MapPin,
  Shield,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useWallet } from '../context/WalletContext';

export const AdminDashboardView: React.FC = () => {
  const {
    user,
    isAdmin,
    destinations,
    businesses,
    reviews,
    reports,
    trips,
    auditLogs,
    signInWithGoogle,
    adminVerifyBusiness,
    adminModerateReview,
    adminUpdateReport,
    adminUpsertDestination,
  } = useApp();

  const { upgradeRequests, adminReviewUpgradeRequest } = useWallet();

  const [tab, setTab] = useState<'analytics' | 'businesses' | 'pro_requests' | 'reports' | 'reviews' | 'destinations' | 'audit'>('analytics');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [noteByReqId, setNoteByReqId] = useState<Record<string, string>>({});
  const [busyReqId, setBusyReqId] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto">
        <Shield className="w-8 h-8 text-slate-400 mx-auto" />
        <h1 className="mt-3 text-xl font-semibold text-slate-900">Administrator Console</h1>
        <p className="mt-2 text-sm text-slate-600">
          Sign in with an authorized administrator account to verify local businesses, moderate reviews, and validate road condition reports.
        </p>
        <button
          type="button"
          onClick={signInWithGoogle}
          className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto">
        <ShieldAlert className="w-8 h-8 text-red-700 mx-auto" />
        <h1 className="mt-3 text-xl font-semibold text-slate-900">Administrator access required</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your signed-in account ({user.email}) does not hold administrator privileges. Firestore security rules enforce this check server-side.
        </p>
      </div>
    );
  }

  const pendingBusinesses = businesses.filter((b) => b.verificationStatus === 'pending');
  const pendingProRequests = upgradeRequests.filter((r) => r.status === 'pending');
  const openReports = reports.filter((r) => r.status === 'open');
  const categoryBreakdown = Object.entries(
    businesses.reduce<Record<string, number>>((acc, b) => {
      acc[b.category] = (acc[b.category] || 0) + 1;
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-800">Verified Administrator Session · {user.email}</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Platform operations & moderation
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'analytics', label: 'Analytics' },
              { id: 'businesses', label: `Businesses (${pendingBusinesses.length})` },
              { id: 'pro_requests', label: `Pro Requests (${pendingProRequests.length})` },
              { id: 'reports', label: `Reports (${openReports.length})` },
              { id: 'reviews', label: 'Reviews' },
              { id: 'destinations', label: 'Destinations' },
              { id: 'audit', label: 'Audit Logs' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {statusNotice && (
        <div className="p-3.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900">
          {statusNotice}
        </div>
      )}

      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Curated destinations', value: destinations.length },
              { label: 'Pending business approvals', value: pendingBusinesses.length },
              { label: 'Open condition reports', value: openReports.length },
              { label: 'Active saved trips (yours)', value: trips.length },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500">{kpi.label}</div>
                <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono-num">{kpi.value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-4">
                <BarChart3 className="w-4 h-4 text-red-700" />
                <span>Business directory mix by category</span>
              </div>
              <div className="space-y-3">
                {categoryBreakdown.map(([cat, count]) => {
                  const pct = Math.max(10, Math.round((count / Math.max(1, businesses.length)) * 100));
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-700">{cat}</span>
                        <span className="font-mono-num text-slate-500">{count}</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-slate-900 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-4">
                <MapPin className="w-4 h-4 text-red-700" />
                <span>Top destinations by popularity index</span>
              </div>
              <div className="space-y-3">
                {[...destinations]
                  .sort((a, b) => b.popularityScore - a.popularityScore)
                  .slice(0, 6)
                  .map((d) => (
                    <div key={d.slug} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-700">{d.name}</span>
                        <span className="font-mono-num text-slate-500">{d.popularityScore}/100</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-red-700 rounded-full" style={{ width: `${d.popularityScore}%` }} />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'businesses' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Business verification queue</h2>
          <div className="divide-y divide-slate-200">
            {businesses.map((biz) => (
              <div key={biz.id} className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500">
                    {biz.category} · {biz.region} · Status: <strong className="text-slate-800">{biz.verificationStatus}</strong>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">{biz.name}</div>
                  <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">{biz.description}</p>
                </div>
                {!biz.id.startsWith('biz-phewa') && !biz.id.startsWith('biz-bhaktapur') && !biz.id.startsWith('biz-khumbu') && !biz.id.startsWith('biz-rapti') && !biz.id.startsWith('biz-marpha') && !biz.id.startsWith('biz-highland') && !biz.id.startsWith('biz-rara') ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminVerifyBusiness(biz.id, 'verified');
                        setStatusNotice(`Verified "${biz.name}" and logged action.`);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminVerifyBusiness(biz.id, 'rejected');
                        setStatusNotice(`Rejected "${biz.name}" and logged action.`);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">Seed catalogue entry</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'reports' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">User reports & road condition verification</h2>
          <div className="divide-y divide-slate-200">
            {reports.map((rep) => (
              <div key={rep.id} className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 max-w-2xl">
                  <div className="text-xs text-slate-500 font-mono-num">
                    {rep.category.replace('_', ' ')} · Status: {rep.status} · Confidence: {rep.confidence} · {rep.createdAtIso.slice(0, 10)}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">{rep.locationName}</div>
                  <p className="text-xs text-slate-700 mt-1">{rep.description}</p>
                </div>
                {!rep.id.startsWith('rep-prithvi') && !rep.id.startsWith('rep-lukla') && !rep.id.startsWith('rep-mustang') ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const expires = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
                        await adminUpdateReport(rep.id, {
                          status: 'verified',
                          confidence: 'verified_official',
                          adminNotes: 'Verified by platform administrator.',
                          expiresAt: expires,
                        });
                        setStatusNotice(`Verified report "${rep.locationName}" until ${expires}.`);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800"
                    >
                      Verify (14d)
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminUpdateReport(rep.id, {
                          status: 'resolved',
                          confidence: rep.confidence,
                          adminNotes: 'Marked resolved by administrator.',
                          expiresAt: rep.expiresAt,
                        });
                        setStatusNotice(`Marked report "${rep.locationName}" resolved.`);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                    >
                      Resolve
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">Baseline advisory</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'reviews' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Review moderation</h2>
          <div className="divide-y divide-slate-200">
            {reviews.map((rev) => (
              <div key={rev.id} className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-2xl">
                  <div className="text-xs text-slate-500">
                    {rev.authorName} · {rev.targetType}:{rev.targetId} · <Star className="inline w-3 h-3 text-amber-500" /> {rev.rating}/5 · Status: <strong>{rev.moderationStatus}</strong>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">{rev.title}</div>
                  <p className="text-xs text-slate-700 mt-0.5">{rev.body}</p>
                </div>
                {!rev.id.startsWith('rev-1') && !rev.id.startsWith('rev-2') && !rev.id.startsWith('rev-3') && !rev.id.startsWith('rev-4') ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminModerateReview(rev.id, 'approved');
                        setStatusNotice('Review approved.');
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium text-teal-800 border border-teal-200 rounded-md hover:bg-teal-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminModerateReview(rev.id, 'removed');
                        setStatusNotice('Review removed from public display.');
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">Seed review</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'destinations' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Manage featured destinations & verification timestamps</h2>
          <div className="divide-y divide-slate-200">
            {destinations.map((d) => (
              <div key={d.slug} className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{d.name}</div>
                  <div className="text-xs text-slate-500 font-mono-num">
                    {d.region} · Verified: {d.lastVerifiedAt} · {d.featured ? 'Featured on homepage' : 'Standard catalogue'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await adminUpsertDestination({
                        ...d,
                        featured: !d.featured,
                        lastVerifiedAt: new Date().toISOString().slice(0, 10),
                      });
                      setStatusNotice(`Updated featured status & verification date for ${d.name}.`);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                  >
                    {d.featured ? 'Unfeature' : 'Mark featured'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminUpsertDestination({
                        ...d,
                        lastVerifiedAt: new Date().toISOString().slice(0, 10),
                      });
                      setStatusNotice(`Refreshed verification date for ${d.name} to today.`);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
                  >
                    Stamp verified today
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'pro_requests' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-red-700" />
              <h2 className="text-lg font-semibold text-slate-900">
                Pro Subscription Payment Requests ({upgradeRequests.length})
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Approving grants +2,500 paid credits and activates Pro for 30 days.
            </p>
          </div>

          {upgradeRequests.length === 0 ? (
            <p className="text-sm text-slate-500">
              No Pro upgrade payment references submitted yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {upgradeRequests.map((req) => (
                <div key={req.id} className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {req.display_name}
                      </span>
                      <span className="text-slate-500">{req.user_email}</span>
                      <span
                        className={`uppercase font-semibold text-[10px] px-2 py-0.5 rounded ${
                          req.status === 'approved'
                            ? 'bg-teal-50 text-teal-800 border border-teal-200'
                            : req.status === 'rejected'
                              ? 'bg-red-50 text-red-800 border border-red-200'
                              : 'bg-amber-50 text-amber-900 border border-amber-200'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <div className="text-slate-700 font-mono tabular-nums">
                      {req.region_currency === 'NPR' ? 'NPR 449' : '$19.99 USD'} · {req.payment_method} · Ref:{' '}
                      <strong>{req.reference_code}</strong>
                    </div>
                    <div className="text-slate-400 font-mono-num">
                      Submitted {req.createdAtIso.slice(0, 19).replace('T', ' ')}
                    </div>
                    {req.admin_note && (
                      <div className="text-slate-600">Note: {req.admin_note}</div>
                    )}
                  </div>

                  {req.status === 'pending' && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        placeholder="Optional note..."
                        value={noteByReqId[req.id] || ''}
                        onChange={(e) =>
                          setNoteByReqId((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      />
                      <button
                        type="button"
                        disabled={busyReqId === req.id}
                        onClick={async () => {
                          setBusyReqId(req.id);
                          try {
                            await adminReviewUpgradeRequest(
                              req.id,
                              'approved',
                              noteByReqId[req.id] || 'Verified by admin'
                            );
                            setStatusNotice(
                              `Approved Pro plan (+2,500 credits / 30 days) for ${req.user_email}.`
                            );
                          } catch (err) {
                            setStatusNotice(
                              err instanceof Error ? err.message : 'Unable to approve request.'
                            );
                          } finally {
                            setBusyReqId(null);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50 whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve Pro
                      </button>
                      <button
                        type="button"
                        disabled={busyReqId === req.id}
                        onClick={async () => {
                          setBusyReqId(req.id);
                          try {
                            await adminReviewUpgradeRequest(
                              req.id,
                              'rejected',
                              noteByReqId[req.id] || 'Reference could not be verified'
                            );
                            setStatusNotice(`Rejected Pro request from ${req.user_email}.`);
                          } catch (err) {
                            setStatusNotice(
                              err instanceof Error ? err.message : 'Unable to reject request.'
                            );
                          } finally {
                            setBusyReqId(null);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md disabled:opacity-50 whitespace-nowrap"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'audit' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-600" />
            <h2 className="text-lg font-semibold text-slate-900">Immutable admin audit trail</h2>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-slate-500">
              No administrative mutations recorded yet. Approvals, review moderations, and destination updates appear here automatically.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-3 flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900">{log.action}</span>
                    <span className="text-slate-500"> on {log.targetCollection}/{log.targetId}</span>
                    <p className="text-slate-700 mt-0.5">{log.summary}</p>
                  </div>
                  <span className="font-mono-num text-slate-400">{log.createdAtIso.slice(0, 19).replace('T', ' ')}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
