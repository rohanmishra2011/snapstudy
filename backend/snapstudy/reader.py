"""Patram 1.5: loading (full precision or mixed 4-bit) and the calls SnapStudy makes.

Message format and decoding follow BharatGen's examples/hf_examples.py exactly. Prompts for reading use
the phrasings Patram was trained on (TEMPLATES in hf_examples.py).
"""
from __future__ import annotations

import re
import time
from dataclasses import dataclass

from PIL import Image

from .guards import detect_loop, strip_fences

MODEL_ID = "bharatgenai/Patram1.5-7B"
PROMPT_TRANSCRIBE = "Parse this document to Markdown."           # TEMPLATES["markdown"][0]
PROMPT_DIAGRAM = "Is there a diagram on this page? If so, describe it and list all of its labels."


@dataclass
class Answer:
    text: str
    seconds: float
    tokens: int
    looped: bool = False
    unread: bool = False   # demo mode: no reading exists for this page


def load_patram(model_dir: str = MODEL_ID, quant: str = "auto", token: str | None = None):
    """Load Patram. quant: 'auto' (4-bit only if total GPU memory < 22 GB), 'none', '4bit' or '8bit'.

    4-bit and 8-bit quantise only the OLMo decoder's attention/MLP layers. The SigLIP vision encoder and the projector
    stay 16-bit: quantising them crashes with "LayerNormKernelImpl not implemented for 'Byte'" (found in run 1).
    """
    import torch
    from transformers import AutoModelForImageTextToText, AutoProcessor, BitsAndBytesConfig

    bf16 = torch.cuda.is_available() and torch.cuda.is_bf16_supported(including_emulation=False)
    dtype = torch.bfloat16 if bf16 else torch.float16
    total_gb = sum(torch.cuda.get_device_properties(i).total_memory for i in range(torch.cuda.device_count())) / 1e9
    if quant == "auto":
        quant = "none" if total_gb >= 22 else "4bit"

    extra = {}
    if quant in ("4bit", "8bit"):
        import torch.nn as nn
        from accelerate import init_empty_weights
        from transformers import AutoConfig

        cfg = AutoConfig.from_pretrained(model_dir, trust_remote_code=True, token=token)
        with init_empty_weights():
            skel = AutoModelForImageTextToText.from_config(cfg, trust_remote_code=True)
        linears = [n for n, m in skel.named_modules() if isinstance(m, nn.Linear)]
        is_decoder = lambda n: (re.search(r"layers\.\d+\.(self_attn|mlp)\.", n)
                                and not re.search(r"vision|visual|siglip|encoder|projector", n))
        skip = [n for n in linears if not is_decoder(n)]
        del skel
        extra["quantization_config"] = (
            BitsAndBytesConfig(load_in_8bit=True, llm_int8_skip_modules=skip) if quant == "8bit" else
            BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=dtype,
                               llm_int8_skip_modules=skip))

    processor = AutoProcessor.from_pretrained(model_dir, trust_remote_code=True, token=token)
    model = AutoModelForImageTextToText.from_pretrained(
        model_dir, trust_remote_code=True, torch_dtype=dtype, device_map="auto", token=token, **extra).eval()
    info = {"gpu": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu",
            "quant": quant, "dtype": str(dtype).replace("torch.", "")}
    return model, processor, info


class PatramReader:
    def __init__(self, model, processor, info: dict | None = None):
        self.model, self.processor, self.info = model, processor, info or {}
        self.parked = False

    def make_room(self, park: bool = False):
        """Give GPU memory back before the writer runs. With park=True, Patram itself waits in ordinary memory,
        so the two models are never on the GPU at the same time (slower; for when both don't fit)."""
        import gc
        import torch

        if park and not self.parked and self.info.get("quant") != "8bit":  # an 8-bit model can't be moved off the GPU
            self.model.to("cpu")
            self.parked = True
        gc.collect()
        torch.cuda.empty_cache()

    def ask(self, prompt: str, image: Image.Image | None = None, max_new_tokens: int = 2048,
            repetition_penalty: float = 1.0) -> Answer:
        import torch

        if self.parked:  # bring Patram back from ordinary memory
            self.model.to("cuda")
            self.parked = False
        content = ([{"type": "image"}] if image is not None else []) + [{"type": "text", "text": prompt}]
        messages = [{"role": "user", "content": content}]
        text = self.processor.tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
        kwargs = {"images": [image]} if image is not None else {}
        inputs = self.processor(text=text, return_tensors="pt", **kwargs).to(self.model.device)
        t = time.time()
        with torch.inference_mode():
            out = self.model.generate(**inputs, max_new_tokens=max_new_tokens, do_sample=False,
                                      repetition_penalty=repetition_penalty)
        new = out[:, inputs["input_ids"].shape[1]:]
        raw = self.processor.post_process_image_text_to_text(new)[0].strip()
        clean, looped = detect_loop(strip_fences(raw))
        return Answer(clean, time.time() - t, int(new.shape[1]), looped)

    def transcribe(self, image: Image.Image) -> Answer:
        return self.ask(PROMPT_TRANSCRIBE, image)

    def describe_diagram(self, image: Image.Image) -> Answer:
        return self.ask(PROMPT_DIAGRAM, image, max_new_tokens=1024)

    def chat(self, prompt: str, max_new_tokens: int = 1536) -> Answer:
        """Text-only call (no image). Used to write notes/flashcards/quizzes from a transcription."""
        return self.ask(prompt, None, max_new_tokens=max_new_tokens, repetition_penalty=1.05)
