# Envizion Instrument Studio

A searchable, playable browser collection of 441 instrument entries at https://envizion.work/instruments/.

## Experience

- `index.html` and `home.js` provide the responsive catalogue, search, family/group filters and direct instrument links.
- Every instrument page loads the shared `player.js` against its own entry in `catalog.json`.
- Instrument pages use family-appropriate playing surfaces: string/fingerboard courses, piano keys only for keyboard instruments, pitched bars, percussion hit zones, vocal pads and chromatic wind/brass controls.
- The player draws an original, responsive 2D instrument study, with different shapes for major instrument types (for example guitars, banjos, bowed strings, harps, winds, brass, drums and tuned percussion).
- When a matching openly licensed reference photograph is available, the page offers a separate photo view with source and licence attribution from Wikimedia Commons. The illustration remains available when no suitable photo is found.

## Audio

- smplr is MIT licensed and loads FluidR3 General MIDI samples on demand.
- FluidR3 General MIDI samples are CC BY 3.0.
- The player tries matching VCSL recordings (CC0) and mallet recordings where available.
- A related General MIDI patch is labelled as a reference timbre, not as an authentic recording of a different instrument.
- When no appropriate sample is available, an original Web Audio synthesis model is used and labelled. Non-keyboard instruments are not silently routed to a piano patch.

Audio files are not copied into this repository. Samples load from their public source libraries when a player is opened.

## Accuracy note

The 2D artwork is a stylised instrument study, not a photogrammetric model or a guarantee of exact dimensions. Not every rare or historical instrument has an authentic recording or a suitable Commons photograph. The player identifies sample/reference/synthesis modes rather than presenting an approximation as an authentic recording.
