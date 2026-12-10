/* Big Brain modular loader. Load this file only from the HTML page. */
globalThis.__bigBrainModules = Object.create(null);
globalThis.__bigBrainModules.THREE = await import('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js');
// Register all functions first, preserving the original script's function hoisting.
await import('./01-core-chat-canvas.functions.js');
await import('./02-project-files-context.functions.js');
await import('./03-attachments-media.functions.js');
await import('./04-model-runtime.functions.js');
await import('./05-python-calculator-web.functions.js');
await import('./06-request-routing.functions.js');
// Run feature initialisers in their original order.
await import('./00-greeting.js');
await import('./01-core-chat-canvas.js');
await import('./02-project-files-context.js');
await import('./03-attachments-media.js');
await import('./04-model-runtime.js');
await import('./05-python-calculator-web.js');
await import('./06-request-routing.js');
await import('./07-workspace-settings.js');
await import('./08-three-scene.js');
await import('./09-firebase-sync.js');
