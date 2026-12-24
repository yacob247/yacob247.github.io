# Envizion Instruments

A static, playable instrument catalogue at https://envizion.work/instruments/.

- index.html is the searchable homepage.
- Each distinct instrument, voice and percussion entry from the supplied document has its own HTML page.
- catalog.json contains the names, families, groups, band-lineup references and sound mappings.
- player.js provides the browser keyboard, computer-key input, demo, chords, audio controls, optional MIDI input and sound generation.
- styles.css styles the homepage and player.

Audio sources:
- smplr is MIT licensed and loads recorded FluidR3 General MIDI samples on demand.
- FluidR3 General MIDI samples are CC BY 3.0.
- The player tries VCSL recordings for matching instruments; VCSL is CC0.
- Related sample patches are described as reference timbres, not exact recordings of other instruments.
- Where a suitable recording is unavailable, an original Web Audio synthesis approximation is used and labelled.

Audio files are not copied into this repository. Samples load from their public source libraries when a player is opened.
