# Accessibility Compliance — Rana Aachar (WCAG 2.1 Level AA)

Rana Aachar targets conformance with **W3C WCAG 2.1 Level AA** across both the public storefront (`/`) and transactional flows (`/shop`, `/cart`, `/checkout`, `/account`, `/accessibility`).

## Key Accessibility Features

### Keyboard Navigation & Focus Management
- **Skip Link**: `Skip to main content` anchor jumps directly to `<main id="main-content">` (`src/App.tsx`).
- **Focus Trapping & Return Focus**:
  - `CartDrawer` (`src/components/CartDrawer.tsx`) traps `Tab` / `Shift + Tab` cycling within the drawer, closes on `Escape`, and returns focus to the triggering element.
  - `SearchModal` (`src/components/SearchModal.tsx`) opens on `Cmd/Ctrl + K`, traps keyboard focus inside the dialog, supports `ArrowUp` / `ArrowDown` suggestion stepping, closes on `Escape`, and restores focus to the previous active element.
- **Dedicated Accessibility Statement Page**: Served at `/accessibility` (`src/pages/AccessibilityPage.tsx`), linked from footer Customer Care, footer legal bar, and `/sitemap.xml`.

### Visual Contrast & Reduced Motion
- Primary ink (`#1F1915`) and muted editorial brown (`#5E5248`) on warm cream (`#FAF7F2`) / stone (`#F2ECE1`) backgrounds meet >= 4.5:1 normal-text contrast.
- Dark footer surfaces (`#1F1915` / `#2B221C`) use `#FAF7F2`, `#D8CEC0`, and `#BFB2A0` (replacing lower-contrast `#9E8F7E` input placeholder text).
- Motion primitives, `CartDrawer`, and `SearchModal` honor `useReducedMotion()` (`prefers-reduced-motion: reduce`).

### Semantics, Forms & Screen Readers
- Semantic landmarks (`<header>`, `<nav>`, `<main id="main-content">`, `<footer>`), `aria-modal="true"` dialogs, and `<html lang="en|hi">` synchronization.
- Live region announcements (`aria-live="polite"`) in `CartDrawer` for item removals, quantity changes, and coupon status.
- Form validation messages use `role="alert"` and explicit `<label>` associations across checkout, contact, login, and footer newsletter forms.

## Automated & Manual Testing
- `.lighthouserc.json` enforces `categories:accessibility >= 0.90` on `/`, `/shop`, `/contact`, `/faq`, and `/accessibility`.
- Live browser DOM checks verify zero horizontal overflow at `1440x900` and `390x844`, single `<h1>` landmarks, keyboard modal traversal, and focus visibility.

## Feedback
Users needing order assistance or reporting accessibility barriers can write to **namaste@ranaaachar.in** or use `/contact`.
