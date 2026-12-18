# Lotus Sanctuary — Master Design System

- **Category**: Luxury / Wellness / Spa / Hotel
- **Color Mode**: `dark`
- **Style**: Soft Editorial Luxury (`soft-editorial-luxury`)
- **Layout Pattern**: Atmosphere Story + Direct Booking
- **Section Order**: Full-Bleed Atmospheric Hero > Philosophy & Place Story > Curated Services / Rooms Gallery > Guest Testimonials > Direct Booking / Inquiry Section > Location & Hours Footer
- **CTA Strategy**: Reserve / Book button in header and closing band
- **Conversion Note**: Lead with calm photography and clear availability/hours; avoid noisy popups.

## Color Tokens (WCAG >= 4.5:1 Verified)

| Token | Hex | Role |
| :--- | :--- | :--- |
| `--color-primary` | `#10B981` (on: `#03150E`) | Primary brand & key actions |
| `--color-accent` | `#38BDF8` (on: `#082032`) | Highlight / secondary CTA |
| `--color-background` | `#090C10` | Page canvas |
| `--color-foreground` | `#F1F5F9` | Primary ink |
| `--color-card` | `#11161D` | Elevated surface |
| `--color-muted` | `#161C24` (ink: `#94A3B8`) | Subtle surface / captions |
| `--color-border` | `#26303D` | Structural dividers |
| `--color-destructive` | `#F87171` | Error / destructive state |

> Palette Note: Anti-slop dark palette avoiding generic purple-pink gradients; high-legibility slate text on obsidian.

## Typography

- **Heading**: `Cormorant Garamond`
- **Body**: `Montserrat` (base ≥ 16px, line-height 1.5)
- **Mono**: `IBM Plex Mono`
- **Mood**: Elegant, serene, luxury hospitality & wellness
- **Google Fonts**: https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Montserrat:wght@400;500;600&display=swap

## Spacing Scale

`--space-1: 0.5rem`, `--space-2: 1rem`, `--space-3: 1.5rem`, `--space-4: 2.5rem`, `--space-5: 4rem`, `--space-6: 6rem`

## Key Effects & Motion

- **Style Effects**: Generous negative space, slow calm crossfades (350-500ms), full-bleed photography, understated borders
- **Motion Tier**: Standard — Runs once on viewport entry via matchMedia; clean rhythm for marketing & bento grids.

```js
gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
  gsap.from('[data-stagger-item]', {
    y: 20, opacity: 0, duration: 0.55, stagger: 0.08, ease: 'power3.out',
    scrollTrigger: { trigger: '[data-stagger-group]', start: 'top 82%', once: true }
  });
});
```

## Anti-Patterns (STRICTLY AVOID)

- Harsh neon colors, dark cyberpunk mode, aggressive countdown timers, WebGL gimmicks
- No emojis as structural UI icons (use consistent SVG icons such as Lucide/Heroicons).
- Never hardcode raw hex values in components when a semantic CSS variable exists.

## Pre-Delivery Checklist

- [ ] Contrast >= 4.5:1 for normal text and >= 3:1 for UI borders/icons
- [ ] Visible `:focus-visible` states & full keyboard navigation
- [ ] Responsive verified at `375px`, `768px`, `1024px`, `1440px` (zero horizontal overflow)
- [ ] `prefers-reduced-motion` respected on all animations
- [ ] Images use explicit dimensions/aspect ratios (CLS < 0.1)
