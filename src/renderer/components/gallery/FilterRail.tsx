import type { ReactElement } from 'react';
import type { GalleryFilter } from '../../store/gallery-store';

interface FilterRailProps {
  activeFilter: GalleryFilter;
  searchQuery: string;
  onFilterChange: (filter: GalleryFilter) => void;
  onSearchChange: (query: string) => void;
}

const FILTERS: Array<{ id: GalleryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'recent', label: 'Recent' },
  { id: 'has-design-system', label: 'Has design system' },
  { id: 'with-notes', label: 'With speaker notes' },
];

export function FilterRail({
  activeFilter,
  searchQuery,
  onFilterChange,
  onSearchChange,
}: FilterRailProps): ReactElement {
  return (
    <div
      style={{
        marginTop: 36,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        paddingBottom: 18,
        borderBottom: '0.5px solid var(--rule)',
      }}
    >
      {FILTERS.map((filter) => (
        <button
          key={filter.id}
          type="button"
          className={activeFilter === filter.id ? 'btn-primary' : 'btn-ghost'}
          style={{ padding: '6px 12px', fontSize: 12 }}
          onClick={() => onFilterChange(filter.id)}
        >
          {filter.label}
        </button>
      ))}
      <span style={{ flex: 1 }} />
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 12,
          color: 'var(--muted)',
          border: '0.5px solid var(--rule)',
          borderRadius: 999,
          padding: '7px 12px',
          minWidth: 280,
          background: 'rgba(255, 255, 255, 0.72)',
        }}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.3" />
          <line
            x1="9.2"
            y1="9.2"
            x2="12.5"
            y2="12.5"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
        <input
          type="search"
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search by title, slug, design system…"
          aria-label="Search decks"
          style={{
            appearance: 'none',
            border: 0,
            outline: 'none',
            background: 'transparent',
            fontFamily: 'var(--sans-font)',
            fontSize: 12,
            color: 'var(--ink)',
            width: 240,
          }}
        />
      </div>
    </div>
  );
}
