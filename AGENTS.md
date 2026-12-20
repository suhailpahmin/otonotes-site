## Learned Pitfalls (Do Not Repeat)

- Phone screenshots cropped when `object-fit: cover` filled an aperture narrower than the source, and reveal translations moved the image into the clipping mask.
- Match the inner aperture to the capture ratio, keep screenshot reveals opacity-only, and verify containment and reading order at phone widths with `tools/check-landing-mobile.cjs`.
