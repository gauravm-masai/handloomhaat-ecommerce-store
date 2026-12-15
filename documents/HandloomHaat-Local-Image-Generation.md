# HandloomHaat | Local product image generation

Windows setup and implementation guide for Claude Code • 15 December 2026

**Goal** — Create six consistent views for each of 500–750 demo products. Start with two products, measure a 20-product pilot, then decide whether to run the full catalog locally. This guide describes a proposed setup. No installation or benchmark has been performed.

## 1. Workstation and prerequisites

The supplied screenshot shows an Intel Core i7-12700, 64 GB RAM, NVIDIA RTX A2000 with 12 GB VRAM, integrated UHD 770 and about 795 GB free at the time of capture. Use the NVIDIA card for generation. System RAM can help with offloading but is slower than VRAM.

Run in PowerShell before downloading models.

~~~powershell
nvidia-smi
Get-PSDrive -PSProvider FileSystem
~~~

Confirm that the A2000 appears and check free space on the actual target drive. If the GPU is missing, install the appropriate [NVIDIA driver](https://www.nvidia.com/en-us/drivers/) and restart. Keep models and generated originals outside Git. The paths below assume a writable D drive.

~~~powershell
$root = 'D:\HandloomHaat-AI'
'workflows','inputs','masters','review','approved','web','logs' | ForEach-Object {
    New-Item -ItemType Directory -Force -Path (Join-Path $root $_) | Out-Null
}
~~~

## 2. Install and test ComfyUI

1. Follow the [Windows Portable instructions](https://docs.comfy.org/installation/comfyui_portable_windows). Download the NVIDIA-compatible portable release and extract the complete archive under the working folder. The portable build includes its own Python environment.
2. Download **sd_xl_base_1.0.safetensors** from [Stability AI's SDXL Base 1.0 repository](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/tree/main). Read the licence and record the source, version and file hash. Start with the base model alone.
3. Put the file in **ComfyUI_windows_portable/ComfyUI/models/checkpoints/** inside the extracted installation. Run **run_nvidia_gpu.bat** from the portable folder. Keep the terminal open. Visit [local ComfyUI](http://127.0.0.1:8188).
4. Open a basic text-to-image workflow. Select the SDXL checkpoint in Load Checkpoint. Connect its MODEL to KSampler, CLIP to both text encoders and VAE to VAE Decode. Feed positive and negative conditioning plus Empty Latent Image to KSampler. Connect samples to VAE Decode, then Save Image.
5. Start at **896 × 1120**, batch size 1, 25 steps, CFG 6, Euler sampler, normal scheduler and fixed seed 42001. Queue one front view using the prompt below. Check the output folder and GPU activity using nvidia-smi. These are trial settings.
6. Save the editable workflow and export its API-format JSON separately under workflows. Record the node IDs for the prompt, seed, dimensions and output filename. Keep ComfyUI accessible only on localhost.

## 3. Two-product smoke test

Use these fictional SKUs. Generate one image per view. Approve a front view before producing other angles.

| SKU | Garment description |
|---|---|
| HH-SAR-001 | Ivory Chanderi silk-cotton saree, sparse round gold butis, narrow crimson border with two fine gold lines, crimson short-sleeved blouse |
| HH-KUR-001 | Indigo Pochampally cotton knee-length kurta, small white diamond motifs in a regular grid, band collar, three wooden buttons, elbow-length sleeves, ivory trousers |

**Positive prompt** — Premium Indian handloom catalog photograph of [garment description]. [View direction]. Soft daylight from camera left, warm limestone studio backdrop, neutral white balance, realistic woven texture, accurate proportions, centred 4:5 portrait composition.

**Negative prompt** — text, watermark, collage, multiple panels, duplicate person, distorted hands, cropped feet in full-length view, plastic fabric, extra buttons, inconsistent borders.

| View ID | Direction |
|---|---|
| front | Adult Indian model facing camera, full garment and feet visible |
| back | Same model from behind, show pallu or back panel |
| side | Side profile, show drape or side slit |
| detail | Close-up of border and motif or collar and weave, no person required |
| flat | Folded garment alone, overhead view on neutral surface |
| lifestyle | Same outfit in a softly lit courtyard |

A fixed seed helps reproduce a run. It cannot guarantee matching garments across poses. Compare colours, scale, border width, button count, sleeves, anatomy and drape against the approved front. Reject mismatches. Prefer a crop of the approved master for details when it contains enough real detail.

## 4. Optional improvements

Add one change at a time and benchmark again.

- **IP-Adapter** for reference conditioning and **ControlNet** for pose guidance. Use SDXL-compatible weights and matching nodes. Review extension sources and licences before installation.
- **[FLUX.2 Klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B)** as an alternative. The [publisher's memory estimate](https://help.bfl.ai/articles/7592221790-how-do-i-generate-quickly-with-flux-2-klein) is around 13 GB. Use a compatible reduced-precision workflow or CPU offload if necessary. Use its own workflow and settings.
- **[Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN)** for optional upscaling. Inspect motifs against the original. Upscaling may invent threads or patterns.
- Evaluate colour editing, virtual try-on and campaign imagery as separate experiments. A working catalog workflow does not establish try-on accuracy.

## 5. Implementation brief for Claude Code

Read the repository's CLAUDE.md, architecture and existing catalog schema first. Reuse existing conventions. Keep generation offline and independent of storefront requests.

1. Build a Python batch runner with dry-run, SKU selection, view selection, maximum jobs and resume. Read a CSV or JSON manifest containing SKU, variant, description, view, reference path, seed and workflow version.
2. Validate unique SKU/variant/view keys and safe paths. Clone the exported API workflow for each job. Set the mapped node inputs. Queue one job at a time using POST /prompt with a JSON body containing the workflow under the prompt key.
3. Store the returned prompt_id immediately. Poll GET /history/{prompt_id} with a timeout. Retrieve Save Image outputs via GET /view using filename, subfolder and type. See [ComfyUI routes](https://docs.comfy.org/development/comfyui-server/comms_routes). Check existing jobs before retrying timeouts.
4. Store each PNG under masters/SKU/variant/view/seed.png. Persist state, timings, model hash, workflow version, prompt, seed, output path and errors in SQLite. Retry transient failures twice at most. Route quality failures to review.
5. Produce a review sheet per SKU. Only export approved assets. Preserve originals and skip completed jobs on reruns. Never overwrite approved files silently.
6. Use [Sharp](https://sharp.pixelplumbing.com/) in a separate Node utility to create WebP derivatives. Start at quality 85. Preserve aspect ratio and avoid enlarging small masters by default. Export a manifest with SKU, variant, view, dimensions, URL and descriptive alt text.
7. Map the manifest to the storefront gallery. Use responsive srcset and sizes. Verify mobile, desktop, cart, gallery order and zoom. Keep raw prompts and local paths outside public assets.

| Use | Target pixels |
|---|---|
| Cart | 160 × 200 |
| Mobile listing | 320 × 400 |
| Desktop listing | 600 × 750 |
| Product detail | 1200 × 1500 |
| Zoom | 2000 × 2500 |

The trial master supports the first three sizes. Generate or approve a larger master for the last two. At full scale, six views and five sizes yield 15,000–22,500 derivatives per format. Reuse images for sizes that look identical. Review each colour variant separately.

## 6. Benchmark and budget

After the two-product test, expand to 20 products across categories, including complex borders and dark fabrics. Run one warm-up, then time all 120 accepted views including retries. Record peak VRAM, failures, review time and disk usage. Test interruption and resume. Check that every approved SKU has six distinct views.

| Products | Accepted images | At 30–90 seconds per image |
|---|---:|---:|
| 20 | 120 | 1–3 hours |
| 100 | 600 | 5–15 hours |
| 250 | 1,500 | 12.5–37.5 hours |
| 500 | 3,000 | 25–75 hours |
| 750 | 4,500 | 37.5–112.5 hours |

These scenarios exclude retries, upscaling and review. Replace them with measured hours per accepted image multiplied by the remaining image count. Estimate storage the same way using pilot bytes per approved SKU.

**Electricity** = average whole-PC watts ÷ 1,000 × runtime hours × local tariff per kWh. At an assumed 200 W and ₹10/kWh, 25–112.5 hours costs ₹50–₹225. No paid API is needed for the baseline. Hardware, labour and any separately licensed assets are excluded.

## 7. Troubleshooting and release checks

- **Out of memory** — Close competing GPU apps, keep batch size 1, remove optional nodes and try 768 × 960. Try tiled VAE decoding if decoding fails.
- **Very slow generation** — Check the launch terminal for CUDA detection and monitor GPU activity. Compare the base workflow against any offloaded version.
- **Missing checkpoint** — Verify the extracted installation's checkpoint directory, refresh and reselect the model.
- **Inconsistent garment** — Add reference conditioning, simplify the pose or reuse an approved crop. Reject invented design changes.
- **Overnight jobs** — Run a short supervised batch first. Check cooling, free disk space, sleep settings and resumability.
- **Release** — Keep demo imagery clearly identified as illustrative. Verify real products against authorised photographs before commercial use. Never infer artisan identity, provenance or authenticity from generated images.

Scale beyond the pilot only after reviewing accepted images, cost, runtime and consistency. If local generation misses the deadline, compare a rented GPU or paid API on the same two SKUs before committing funds.
