# CLAUDE.md - TMRW Risk Register Interactive Dashboard

## Project Overview

This is the **TMRW Risk Register Interactive Dashboard** — a three-tab risk register visualization built for management and board members of TMRW, a healthcare/tech organization. The dashboard provides executive-level risk oversight with interactive exploration and detailed drill-down capabilities.

**Purpose:** Enable governance-ready risk management visualization that is visually engaging, elegant, and crystal clear for board presentations and management decision-making.

---

## Technology Stack

| Technology | Purpose |
|---|---|
| **React 18+** | UI framework |
| **TypeScript** | Type safety (strict mode) |
| **Vite** | Build tool and dev server |
| **Tailwind CSS** | Utility-first styling with TMRW brand colors |
| **Framer Motion** | Animations and transitions |
| **Recharts** | Charts and data visualizations |
| **Lucide React** | Icon library |
| **React Hooks** | State management (no external state library) |

---

## Project Structure

```
TMRW---STAR/
├── CLAUDE.md                    # This file — project guide for AI assistants
├── README.md                    # User-facing project documentation
├── package.json                 # Dependencies and scripts
├── tsconfig.json                # TypeScript configuration (strict mode)
├── vite.config.ts               # Vite build configuration
├── tailwind.config.ts           # Tailwind CSS configuration with TMRW brand colors
├── postcss.config.js            # PostCSS configuration for Tailwind
├── eslint.config.js             # ESLint configuration
├── index.html                   # HTML entry point
├── public/                      # Static assets
│   └── favicon.svg
└── src/
    ├── main.tsx                 # React entry point
    ├── App.tsx                  # Root component with tab navigation
    ├── index.css                # Global styles and Tailwind directives
    │
    ├── data/
    │   └── riskData.ts          # All 27 risks structured as Risk[] array
    │
    ├── types/
    │   └── risk.ts              # TypeScript interfaces (Risk, RiskCategory, etc.)
    │
    ├── constants/
    │   ├── colors.ts            # TMRW brand color palette
    │   └── categories.ts        # Risk category definitions
    │
    ├── utils/
    │   ├── riskHelpers.ts       # Risk scoring, filtering, sorting utilities
    │   └── export.ts            # PDF and CSV export functions
    │
    ├── components/
    │   ├── common/
    │   │   ├── RiskBadge.tsx           # Color-coded risk level badge
    │   │   ├── LevelIndicator.tsx      # Probability/Impact dot indicator
    │   │   ├── OwnerTags.tsx           # Owner name tags
    │   │   ├── TrendIcon.tsx           # Risk trend direction indicator
    │   │   ├── TabButton.tsx           # Navigation tab button
    │   │   ├── ExportButton.tsx        # PDF/CSV export buttons
    │   │   └── RiskDistributionMini.tsx # Mini risk distribution chart
    │   │
    │   ├── executive/
    │   │   ├── ExecutiveSummaryTab.tsx  # Tab 1 container
    │   │   └── ExecutiveSummaryCard.tsx # Individual top-5 risk card
    │   │
    │   ├── landscape/
    │   │   ├── RiskLandscapeTab.tsx     # Tab 2 container
    │   │   ├── RiskMatrix.tsx           # SVG probability-impact matrix
    │   │   ├── RiskBubble.tsx           # Individual risk bubble on matrix
    │   │   ├── RiskZones.tsx            # Background risk zone coloring
    │   │   ├── RiskDetailPanel.tsx      # Slide-out detail panel
    │   │   ├── FiltersPanel.tsx         # Left-side filter controls
    │   │   └── CategoryLegend.tsx       # Bottom category color legend
    │   │
    │   └── detailed/
    │       ├── DetailedRegisterTab.tsx  # Tab 3 container
    │       ├── DetailedTableHeader.tsx  # Header with search and export
    │       ├── CategorySection.tsx      # Collapsible category group
    │       ├── RiskTableRow.tsx         # Individual table row (expandable)
    │       └── RiskExpandedDetails.tsx  # Expanded row detail content
    │
    └── hooks/
        └── useRiskFilters.ts    # Custom hook for filter/sort state
```

---

## Brand Color Palette

All colors are defined in `src/constants/colors.ts`. Use these consistently:

### Primary Brand Colors
- **Teal** (`#14b8a6` / `teal-500`): Primary brand color, used for active states, CTAs, positive indicators
- **Burgundy** (`#be123c` / `burgundy-500`): Secondary brand color, used for Operational/Medical category

### Risk Level Colors
| Level | Color | Hex |
|---|---|---|
| CRITICAL | Red | `#dc2626` |
| HIGH | Orange | `#ea580c` |
| MEDIUM-HIGH | Amber | `#f59e0b` |
| MEDIUM | Yellow | `#eab308` |
| LOW-MEDIUM / LOW | Lime | `#84cc16` |

### Category Colors
| Category | Color |
|---|---|
| Operational / Medical | `#be123c` (burgundy) |
| Technical | `#0d9488` (teal) |
| Financial | `#059669` (green) |
| Strategic | `#7c3aed` (purple) |
| Compliance & Legal | `#0284c7` (blue) |
| Reputational | `#db2777` (pink) |

---

## Key Data Types

Defined in `src/types/risk.ts`:

```typescript
interface Risk {
  id: string;
  code: string;              // e.g., "OM-1", "CL-1"
  category: RiskCategoryId;
  title: string;
  statement: string;
  probability: RiskLevel;
  impact: RiskLevel;
  overallRisk: OverallRiskLevel;
  currentControls: string[];
  mitigationActions: MitigationAction[];
  residualRisk: { probability: string; impact: string };
  earlyWarningIndicators: string[];
  isPrimaryConcern?: boolean;  // True for CL-1
}

type RiskLevel = 'High' | 'Medium' | 'Low' | 'Low-Medium' | 'Medium-High';
type OverallRiskLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM-HIGH' | 'MEDIUM' | 'LOW-MEDIUM' | 'LOW';
type RiskCategoryId = 'OPERATIONAL_MEDICAL' | 'TECHNICAL' | 'FINANCIAL' | 'STRATEGIC' | 'COMPLIANCE_LEGAL' | 'REPUTATIONAL';
```

---

## Three-Tab Architecture

### Tab 1: Executive Summary (Top 5 Risks)
- Shows the 5 highest-priority risks as large, prominent cards
- Cards appear with staggered fade-in animation
- Each card includes: rank number, risk code/title, risk level badge, "So What?" executive summary, trend indicator, probability/impact mini-visualization
- Expandable cards reveal mitigation actions and early warnings
- Filter controls: sort by (risk score, impact, probability), time horizon, owner

### Tab 2: Risk Landscape Dashboard
- Interactive SVG risk matrix (Probability vs Impact) as centerpiece
- Risk bubbles positioned by probability/impact, sized by criticality, colored by category
- Click bubble to open slide-out detail panel
- Hover for tooltip with risk title
- Left panel: filters (current vs residual view, category checkboxes, owner dropdown, summary stats)
- Bottom: category color legend
- Toggle between "Current" and "Residual" (post-mitigation) views

### Tab 3: Detailed Risk Table
- Full-width table grouped by category (collapsible sections)
- Within each category, sorted by criticality
- Sortable columns: Risk ID, Title, Risk Level, Probability, Impact, Owner
- Expandable rows show full details: controls, mitigations, residual risk, early warnings
- Search functionality and PDF/CSV export

---

## Animation Guidelines

### Micro-interactions
- **Hover**: Subtle scale (1.02) and shadow increase
- **Click**: Brief scale down (0.98) then bounce back
- **Loading**: Skeleton screens with shimmer
- **Spring physics**: Use `type: "spring"` for natural feel

### Page Transitions
```typescript
{ initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -20 }, transition: { duration: 0.3, ease: 'easeOut' } }
```

### Stagger Lists
```typescript
const containerVariants = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.1 } } };
const itemVariants = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } };
```

---

## Development Commands

```bash
npm install          # Install dependencies
npm run dev          # Start dev server (Vite)
npm run build        # Production build
npm run preview      # Preview production build
npm run lint         # Run ESLint
npm run type-check   # Run TypeScript type checking
```

---

## Design Principles

1. **Board-Ready**: Sophisticated enough for governance, clear enough for quick decisions
2. **Visual Hierarchy**: Information hierarchy that guides the eye; dense data made digestible
3. **Purposeful Animation**: Smooth animations that enhance understanding, not gratuitous
4. **Progressive Detail**: Executive summary → interactive landscape → detailed table
5. **WCAG 2.1 AA**: Keyboard navigation, ARIA labels, focus indicators, color contrast compliance
6. **Performance**: Lazy-load detail content, memoize calculations, debounce search/filter inputs

---

## Responsive Breakpoints

| Breakpoint | Width | Adaptations |
|---|---|---|
| Mobile | < 640px | Stack vertically, simplified views, single-column cards |
| Tablet | 640px–1024px | Adapted layouts |
| Desktop | > 1024px | Full experience with all panels |

### Mobile Adaptations
- **Tab 1**: Single-column cards
- **Tab 2**: Remove side panel, full-width matrix, detail panel as modal
- **Tab 3**: Accordion-style rows, hide non-essential columns

---

## Risk Data

The complete risk register contains **27 risks** across 6 categories, defined in `src/data/riskData.ts`. Risk codes follow the pattern:

| Prefix | Category |
|---|---|
| `OM-` | Operational / Medical |
| `T-` | Technical |
| `F-` | Financial |
| `S-` | Strategic |
| `CL-` | Compliance & Legal |
| `R-` | Reputational |

**Primary concern**: `CL-1` (marked with `isPrimaryConcern: true`, rendered with a star indicator).

---

## Coding Conventions

1. **TypeScript strict mode** — no `any` types, all props typed
2. **Functional components only** — use hooks for state and effects
3. **Component-driven architecture** — small, focused components in feature directories
4. **Tailwind for styling** — use utility classes; avoid inline styles except for dynamic colors
5. **Framer Motion for animations** — use `motion` components and `AnimatePresence`
6. **Lucide for icons** — import individual icons, not the full library
7. **No external state management** — React hooks (`useState`, `useCallback`, `useMemo`) suffice
8. **Named exports** — prefer named exports over default exports
9. **Semantic HTML** — proper heading hierarchy, landmark elements, ARIA attributes
10. **File naming** — PascalCase for components (`.tsx`), camelCase for utilities (`.ts`)

---

## Export Functionality

- **PDF Export**: Capture dashboard views for board papers (use `html2canvas` or similar)
- **CSV Export**: Convert risk data to CSV format for spreadsheet analysis
- Both accessible via `ExportButton` component in the detailed register tab

---

## Deployment

- Static export compatible with **Vercel** or **Netlify**
- No server-side requirements — fully client-side application
- `npm run build` produces optimized static files in `dist/`

---

## Key Implementation Notes for AI Assistants

1. **Always use the TMRW color palette** — never introduce arbitrary colors
2. **Risk level colors are fixed** — do not change the color-to-level mapping
3. **All 27 risks must be present** in `riskData.ts` with complete data for every field
4. **CL-1 gets special treatment** — star indicator on matrix, primary concern flag
5. **Current vs Residual toggle** in landscape tab must animate bubble positions
6. **Spring physics** preferred for all motion animations
7. **Keep bundle size reasonable** — only import what's needed from each library
8. **Test color contrast** — all risk level colors against white/dark backgrounds must meet WCAG AA
9. **Debounce** search and filter inputs (300ms recommended)
10. **Memoize** risk filtering/sorting calculations with `useMemo`
