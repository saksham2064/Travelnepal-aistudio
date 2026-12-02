import React, { useMemo, useState } from 'react';
import { Calculator, Clock, Info } from 'lucide-react';
import {
  calculateTransparentCostEstimate,
  CURRENCY_SYMBOLS,
  type CurrencyCode,
  type DestinationRecord,
} from '../data/nepalData';

interface CostEstimatorCardProps {
  destinationSlugs: string[];
  defaultDays?: number;
  defaultTravelers?: number;
  destinations: DestinationRecord[];
  startLocation?: string;
}

export const CostEstimatorCard: React.FC<CostEstimatorCardProps> = ({
  destinationSlugs,
  defaultDays = 4,
  defaultTravelers = 2,
  destinations,
  startLocation = 'Kathmandu',
}) => {
  const [days, setDays] = useState(defaultDays);
  const [travelers, setTravelers] = useState(defaultTravelers);
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [includeGuide, setIncludeGuide] = useState(false);

  const estimate = useMemo(
    () =>
      calculateTransparentCostEstimate({
        destinationSlugs,
        days,
        travelers,
        currency,
        includeGuide,
        startLocation,
        destinations,
      }),
    [destinationSlugs, days, travelers, currency, includeGuide, startLocation, destinations]
  );

  const sym = CURRENCY_SYMBOLS[currency];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Calculator className="w-4 h-4 text-red-700" />
            <span>Transparent Cost & Travel Time Estimator</span>
            <span aria-hidden="true">·</span>
            <span>{estimate.confidenceLabel}</span>
          </div>
          <h3 className="mt-1 text-lg font-semibold text-slate-900">
            Estimated budget across three travel styles
          </h3>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600 font-mono-num">
          <Clock className="w-4 h-4 text-slate-400" />
          <span>Approx. {estimate.estimatedIntercityHours}h intercity transit from {startLocation}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Days</label>
          <input
            type="number"
            min={1}
            max={30}
            value={days}
            onChange={(e) => setDays(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num bg-white"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Travelers</label>
          <input
            type="number"
            min={1}
            max={20}
            value={travelers}
            onChange={(e) => setTravelers(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num bg-white"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Currency</label>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="USD">USD ($)</option>
            <option value="NPR">NPR (Rs)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
            <option value="AUD">AUD (A$)</option>
            <option value="INR">INR (₹)</option>
          </select>
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 px-3 py-2 w-full border border-slate-300 rounded-lg text-sm text-slate-700 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={includeGuide}
              onChange={(e) => setIncludeGuide(e.target.checked)}
              className="rounded border-slate-300 text-red-700 focus:ring-red-700"
            />
            <span className="truncate">Licensed guide</span>
          </label>
        </div>
      </div>

      {/* Three-tier comparison table */}
      <div className="mt-6 overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500">
              <th className="py-2.5 pr-4 font-semibold">Expense Category</th>
              {estimate.tiers.map((t) => (
                <th key={t.tier} className="py-2.5 px-3 font-semibold text-right">
                  {t.tier}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono-num text-xs sm:text-sm">
            {[
              { label: 'Accommodation', key: 'accommodationNpr' as const },
              { label: 'Food & tea/water', key: 'foodNpr' as const },
              { label: 'Local transport', key: 'localTransportNpr' as const },
              { label: 'Intercity travel', key: 'intercityTransportNpr' as const },
              { label: 'Activities', key: 'activitiesNpr' as const },
              { label: 'Licensed guide', key: 'guideNpr' as const },
              { label: 'Verified permits / entry fees', key: 'entryFeesNpr' as const },
              { label: 'Buffer & misc.', key: 'otherNpr' as const },
            ].map((row) => (
              <tr key={row.key} className="hover:bg-slate-50/70">
                <td className="py-2 pr-4 font-sans text-slate-700">{row.label}</td>
                {estimate.tiers.map((t) => (
                  <td key={t.tier} className="py-2 px-3 text-right text-slate-800">
                    {sym}
                    {Math.round(t[row.key] / estimate.exchangeRateFromNpr).toLocaleString('en-US')}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="bg-slate-50 font-semibold text-slate-900">
              <td className="py-3 pr-4 font-sans">Total estimated ({travelers} traveler{travelers > 1 ? 's' : ''})</td>
              {estimate.tiers.map((t) => (
                <td key={t.tier} className="py-3 px-3 text-right">
                  {sym}
                  {t.totalSelectedCurrency.toLocaleString('en-US')}
                </td>
              ))}
            </tr>
            <tr className="text-slate-600">
              <td className="py-2.5 pr-4 font-sans">Per person ({days} day{days > 1 ? 's' : ''})</td>
              {estimate.tiers.map((t) => (
                <td key={t.tier} className="py-2.5 px-3 text-right">
                  {sym}
                  {t.perPersonSelectedCurrency.toLocaleString('en-US')}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Assumptions & Source Transparency */}
      <div className="mt-5 pt-4 border-t border-slate-200 space-y-2 text-xs text-slate-600">
        <div className="flex items-start gap-2">
          <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <p>{estimate.disclaimer}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-slate-500">
          <span>Source: {estimate.source}</span>
          <span aria-hidden="true">·</span>
          <span>Last updated: {estimate.lastUpdated}</span>
          <span aria-hidden="true">·</span>
          <span>1 {currency} ≈ NPR {estimate.exchangeRateFromNpr}</span>
        </div>
      </div>
    </div>
  );
};
