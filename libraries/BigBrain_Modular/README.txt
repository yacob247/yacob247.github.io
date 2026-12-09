# Big Brain modular JavaScript

Open index_BigBrain_Modular.html, or copy its script tag into your existing index.html. Keep the BigBrain_Modular folder beside the HTML file.

Load bigbrain-loader.js only. It imports the feature files in order. Do not load the files individually or also load the old monolithic script.js.

- 00-greeting.js — Greeting and time-of-day display
- 01-core-chat-canvas.js — Core chat, response rendering, canvases, and code verification
- 02-project-files-context.js — Project files, GitHub sources, history retrieval, and reference libraries
- 03-attachments-media.js — Attachments, document reading, image OCR, PDF, audio, and video handling
- 04-model-runtime.js — Model loading, inference runtime, and related memory management
- 05-python-calculator-web.js — Python execution, calculator, and web search integrations
- 06-request-routing.js — Browser behaviour checks, request understanding, task routing, and conversation execution
- 07-workspace-settings.js — Workspace, preferences, settings, image generation, and tools
- 08-three-scene.js — Three.js animated thinking scene
- 09-firebase-sync.js — Firebase synchronisation and API tool settings
- *.functions.js — function declarations for each feature section; loaded first so cross-file calls work.
- bigbrain-loader.js — loads Three.js, registers functions, then initialises the feature files.
