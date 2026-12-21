# Confetti

A one-time burst of confetti from the middle of its box — for a finished onboarding, a confirmed e-mail, a changed password. It covers its positioned parent and takes no clicks.

```html
<div class="done">
  @if (saved()) {
    <tx-confetti [delay]="380" />
  }
</div>
```

```css
.done {
  position: relative;
}
```

The burst plays once when it appears; `play()` plays it again. Ten pieces fly out in the primary, muted and success colours; give your own with `pieces`. The pieces stay for a moment where they land, fade out and are removed. It is decorative (`aria-hidden`); with reduced motion the pieces do not fly — they appear at their places and fade out.

## Inputs
| Name | Description |
|---|---|
| pieces | Pieces (`TxConfettiPiece[]`: `x`, `y` — where it lands from the middle in px, `rotate` in degrees, `tone` `accent` / `neutral` / `success`); ten by default |
| delay | Wait before the burst in ms, e.g. until a check mark is drawn (default 0) |
| dt | Design tokens of this instance (`confetti`) |
| pt | Classes and styles of the parts: `root`, `piece` |
| ptOptions | How `pt` merges with the global pass-through |
| unstyled | Removes the tectra styles |

## Methods
| Name | Description |
|---|---|
| play() | Plays the burst again |

## Accessibility

The burst is decoration: its canvas is `aria-hidden` and takes no focus, so screen readers and the keyboard never meet it. Announce the success itself in text — a toast or a status message.
