import type { TripRecord } from '../data/nepalData';

function sanitizeFilename(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9\-_\s]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 64) || 'nepal-travel-export'
  );
}

/**
 * Downloads clean Markdown content as a local .md file using a temporary Blob URL.
 */
export function downloadMarkdownFile(filenameBase: string, markdown: string): void {
  const safeBase = sanitizeFilename(filenameBase);
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeBase}.md`;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Triggers the browser's native Save-as-PDF print dialog using a strictly safe,
 * textContent-only print container (no window.open, no innerHTML, no document.write).
 */
export function printDocumentAsPdf(title: string, markdown: string): void {
  const existing = document.getElementById('nepal-ai-print-sheet');
  if (existing) existing.remove();
  const existingStyle = document.getElementById('nepal-ai-print-style');
  if (existingStyle) existingStyle.remove();

  const styleEl = document.createElement('style');
  styleEl.id = 'nepal-ai-print-style';
  styleEl.textContent = `
    #nepal-ai-print-sheet { display: none; }
    @media print {
      body > *:not(#nepal-ai-print-sheet) { display: none !important; }
      #nepal-ai-print-sheet {
        display: block !important;
        padding: 28px 32px;
        color: #0f172a;
        background: #ffffff;
        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
        line-height: 1.55;
        font-size: 11pt;
      }
      #nepal-ai-print-sheet h1 { font-size: 18pt; margin: 0 0 6px 0; color: #0f172a; }
      #nepal-ai-print-sheet .meta { font-size: 9pt; color: #475569; margin-bottom: 18px; border-bottom: 1px solid #cbd5e1; padding-bottom: 10px; }
      #nepal-ai-print-sheet h2 { font-size: 13pt; margin: 16px 0 6px 0; color: #0f172a; }
      #nepal-ai-print-sheet h3 { font-size: 11.5pt; margin: 12px 0 4px 0; color: #1e293b; }
      #nepal-ai-print-sheet p { margin: 4px 0 8px 0; white-space: pre-wrap; }
      #nepal-ai-print-sheet li { margin: 2px 0 4px 18px; }
      #nepal-ai-print-sheet .footer { margin-top: 24px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 8.5pt; color: #64748b; }
    }
  `;

  const container = document.createElement('div');
  container.id = 'nepal-ai-print-sheet';

  const h1 = document.createElement('h1');
  h1.textContent = title;
  container.appendChild(h1);

  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = `Nepal AI Travel Companion · Exported ${new Date().toLocaleDateString()} · Verify live weather, permits, and schedules locally before departure.`;
  container.appendChild(meta);

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const cleanInline = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');

    if (line.startsWith('### ')) {
      const h3 = document.createElement('h3');
      h3.textContent = cleanInline(line.slice(4));
      container.appendChild(h3);
    } else if (line.startsWith('## ')) {
      const h2 = document.createElement('h2');
      h2.textContent = cleanInline(line.slice(3));
      container.appendChild(h2);
    } else if (line.startsWith('# ')) {
      const h2 = document.createElement('h2');
      h2.textContent = cleanInline(line.slice(2));
      container.appendChild(h2);
    } else if (/^[-*•]\s+/.test(line)) {
      const li = document.createElement('li');
      li.textContent = cleanInline(line.replace(/^[-*•]\s+/, ''));
      container.appendChild(li);
    } else if (/^\d+\.\s+/.test(line)) {
      const p = document.createElement('p');
      p.textContent = cleanInline(line);
      container.appendChild(p);
    } else if (line === '---') {
      container.appendChild(document.createElement('hr'));
    } else {
      const p = document.createElement('p');
      p.textContent = cleanInline(line);
      container.appendChild(p);
    }
  }

  const footer = document.createElement('div');
  footer.className = 'footer';
  footer.textContent = 'Planning reference generated inside Nepal AI Travel Companion.';
  container.appendChild(footer);

  document.head.appendChild(styleEl);
  document.body.appendChild(container);

  const cleanup = () => {
    container.remove();
    styleEl.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  // Fallback cleanup if browser doesn't dispatch afterprint inside iframe
  window.setTimeout(cleanup, 60000);
}

/**
 * Formats a structured TripRecord into readable, shareable Markdown.
 */
export function formatTripToMarkdown(trip: TripRecord): string {
  const parts: string[] = [
    `# ${trip.title}`,
    '',
    `- **Dates:** ${trip.startDate} to ${trip.endDate} (${trip.days.length} days)`,
    `- **Start Location:** ${trip.startLocation}`,
    `- **Travelers:** ${trip.travelers}`,
    `- **Budget Tier:** ${trip.budgetTier}`,
    `- **Travel Style:** ${trip.travelStyle}`,
    `- **Transport Preference:** ${trip.transportPref}`,
    `- **Accommodation:** ${trip.accommodationPref}`,
    `- **Estimated Total (NPR):** NPR ${trip.estimatedTotalNpr.toLocaleString()}`,
    trip.interests.length > 0 ? `- **Interests:** ${trip.interests.join(', ')}` : '',
    trip.specialRequirements ? `- **Special Notes:** ${trip.specialRequirements}` : '',
    '',
    '> Planning estimate only — verify live weather, highway conditions, domestic flight timings, and current permit tariffs locally before departure.',
    '',
  ].filter((line) => line !== undefined);

  for (const day of trip.days) {
    parts.push(`## Day ${day.dayNumber}: ${day.title} (${day.date})`);
    parts.push(
      `- **Stay Area:** ${day.accommodationArea} | **Transit:** ${day.transportSuggestion} (${day.estimatedTravelTime}) | **Est. Day Cost:** NPR ${day.estimatedDayCostNpr.toLocaleString()}`
    );
    parts.push('');
    for (const act of day.activities) {
      const costPart = act.estimatedCostNpr > 0 ? ` · ~NPR ${act.estimatedCostNpr.toLocaleString()}` : '';
      parts.push(
        `- **${act.timeOfDay} — ${act.title}** (${act.location}, ${act.durationHours}h${costPart}): ${act.notes}`
      );
    }
    if (day.practicalNotes) {
      parts.push('');
      parts.push(`**Practical tip:** ${day.practicalNotes}`);
    }
    if (day.uncertaintyNote) {
      parts.push(`**Verify locally:** ${day.uncertaintyNote}`);
    }
    parts.push('');
  }

  return parts.join('\n').trim() + '\n';
}
