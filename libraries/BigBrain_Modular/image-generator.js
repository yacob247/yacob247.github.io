/* ═══════════════════════════════════════════════════════════════════════════
   image-generator.js — WebGPU Stable Diffusion Turbo Integration
   Powers window.__envGenerateImage for both chat and the image editor.
   ═══════════════════════════════════════════════════════════════════════════ */

import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/+esm";

// We use the CDN for the model files
env.allowLocalModels = false;
env.useBrowserCache = true;

let textToImagePipeline = null;

window.__envGenerateImage = async function(prompt, onProgress) {
  const startTime = Date.now();
  try {
    // 1. Initialize the Stable Diffusion Pipeline
    if (!textToImagePipeline) {
      if (onProgress) onProgress("load", "Downloading Stable Diffusion Turbo (first time only)...", 0);
      
      textToImagePipeline = await pipeline(
        "text-to-image",
        "Xenova/sd-turbo", 
        {
          device: "webgpu",
          dtype: "fp16",
          progress_callback: (p) => {
            if (p.status === "progress" && onProgress) {
              onProgress("load", `Downloading ${p.file}...`, p.progress);
            } else if (p.status === "ready" && onProgress) {
              onProgress("load", "Model ready", 100);
            }
          }
        }
      );
    }

    if (onProgress) onProgress("generate", "Generating image with Stable Diffusion...", 50);

    // 2. Generate the Image
    // SD-Turbo only needs 1-4 steps to generate a high-quality image.
    const output = await textToImagePipeline(prompt, {
      num_inference_steps: 4, 
      guidance_scale: 1.0,
    });

    if (onProgress) onProgress("generate", "Processing output...", 90);

    // 3. Convert to ImageData for your app
    const imgUrl = output[0].url;
    const img = new Image();
    img.src = imgUrl;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });

    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);

    // 4. Return exactly what your chat and editor expect
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const elapsedMs = Date.now() - startTime;

    if (onProgress) onProgress("done", "Image generated successfully!", 100);

    return { 
      imageData, 
      elapsedMs 
    };

  } catch (error) {
    console.error("Stable Diffusion Error:", error);
    throw new Error("Image generation failed: " + error.message);
  }
};