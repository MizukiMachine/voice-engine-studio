#!/usr/bin/env python3
"""
Qwen3-TTS ONNX Conversion Script

Converts Qwen3-TTS-0.6B model to ONNX format for CPU inference on Cloud Run.

Requirements:
    pip install torch onnx onnxruntime optimal-qwen-onnx

Usage:
    python scripts/convert-qwen-to-onnx.py --output-dir ./qwen-onnx
"""

import argparse
import os
import shutil
from pathlib import Path

try:
    import torch
    from optimum.onnxruntime import ORTModelForSpeechSeq2Seq
    from transformers import AutoTokenizer
except ImportError as e:
    print(f"Error: {e}")
    print("Please install required packages:")
    print("  pip install torch onnx onnxruntime optimal-qwen-onnx transformers")
    exit(1)

# Model configuration
MODEL_ID = "Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice"
DEFAULT_OUTPUT_DIR = "./qwen-onnx"


def convert_to_onnx(model_id: str, output_dir: str, voice: str = "Ono_Anna"):
    """Convert Qwen3-TTS model to ONNX format."""

    print(f"Converting {model_id} to ONNX...")
    print(f"Output directory: {output_dir}")
    print(f"Voice: {voice}")

    # Create output directory
    os.makedirs(output_dir, exist_ok=True)

    # Load model
    print("Loading model...")
    model = ORTModelForSpeechSeq2Seq.from_pretrained(
        model_id,
        export=True,
    )

    # Load tokenizer
    print("Loading tokenizer...")
    tokenizer = AutoTokenizer.from_pretrained(model_id)

    # Save ONNX model and tokenizer
    print("Saving ONNX model...")
    model.save_pretrained(output_dir)
    tokenizer.save_pretrained(output_dir)

    # Create configuration file
    config = {
        "model_id": model_id,
        "voice": voice,
        "sample_rate": 24000,
        "onnx_model": "model.onnx",
        "tokenizer": "tokenizer.json",
    }

    import json
    with open(os.path.join(output_dir, "config.json"), "w") as f:
        json.dump(config, f, indent=2)

    print(f"\n✅ ONNX conversion complete!")
    print(f"Model saved to: {output_dir}")
    print(f"\nNext steps:")
    print(f"1. Copy the ONNX model to your project")
    print(f"2. Update QWEN_ONNX_PATH in .env")
    print(f"3. Deploy to Cloud Run")


def main():
    parser = argparse.ArgumentParser(
        description="Convert Qwen3-TTS to ONNX format"
    )
    parser.add_argument(
        "--model-id",
        default=MODEL_ID,
        help=f"Hugging Face model ID (default: {MODEL_ID})",
    )
    parser.add_argument(
        "--output-dir",
        default=DEFAULT_OUTPUT_DIR,
        help=f"Output directory for ONNX model (default: {DEFAULT_OUTPUT_DIR})",
    )
    parser.add_argument(
        "--voice",
        default="Ono_Anna",
        help="Voice name (default: Ono_Anna)",
    )

    args = parser.parse_args()

    convert_to_onnx(args.model_id, args.output_dir, args.voice)


if __name__ == "__main__":
    main()
